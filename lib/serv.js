// SERV Reasoning client: POST https://inference-api.openserv.ai/v1/chat/completions (OpenAI-compatible).
// - Every LLM node sends a system prompt and a strict JSON schema, and the reply is validated before use.
// - serv_prompt_guard is switched on for nodes that read the customer's brief (untrusted text).
// - No SERV_REASONING_API_KEY: the node returns a rule-based answer labelled "offline".
// - A failed, non-JSON or off-schema reply falls back to the same rule-based answer, labelled "fallback",
//   with SERV's own error in the trace. Set SS_STRICT=1 to throw instead.
import { costUSD, estimateTokens } from "./models.js";

export const SERV_BASE_URL = "https://inference-api.openserv.ai/v1";
const baseUrl = () => (process.env.SERV_BASE_URL || SERV_BASE_URL).replace(/\/+$/, "");
const apiKey = () => process.env.SERV_REASONING_API_KEY || process.env.SERV_API_KEY || "";
const TIMEOUT_MS = () => Number(process.env.SS_TIMEOUT_MS) || 45000;
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isOnline = () => Boolean(apiKey()) && process.env.SS_OFFLINE !== "1";

export function buildRequest({ model, system, input, schema, schemaName, guard = false, maxTokens = 900 }) {
  const request = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: typeof input === "string" ? input : JSON.stringify(input, null, 2) },
    ],
    response_format: { type: "json_schema", json_schema: { name: schemaName, strict: true, schema } },
    max_completion_tokens: maxTokens,
  };
  // No temperature: some catalog models reject it.
  if (guard) request.tools = [{ type: "function", function: { name: "serv_prompt_guard" } }];
  return request;
}

async function postOnce(request) {
  const response = await fetch(`${baseUrl()}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(TIMEOUT_MS()),
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (!response.ok) {
    const message = body?.error?.message || body?.message || (typeof body?.error === "string" ? body.error : "") || text.slice(0, 160);
    const error = new Error(`SERV HTTP ${response.status}: ${message}`);
    error.status = response.status;
    throw error;
  }
  if (!body || typeof body !== "object") throw new Error("SERV returned a body that is not JSON");
  return body;
}

export async function postChat(request, retries = 1) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await postOnce(request);
    } catch (error) {
      const transient = ["TimeoutError", "AbortError", "TypeError"].includes(error.name) || RETRYABLE.has(error.status);
      if (attempt >= retries || !transient) throw error;
      await sleep(700 * (attempt + 1));
    }
  }
}

// Validator for the small strict schemas the nodes use: objects, strings (with enum), integers, numbers,
// and arrays of those. Returns null when valid, else a short reason.
export function validate(schema, value, path = "reply") {
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return `${path} is not an object`;
    for (const key of schema.required || []) if (!(key in value)) return `${path}.${key} is missing`;
    for (const [key, def] of Object.entries(schema.properties || {})) {
      if (key in value) { const problem = validate(def, value[key], `${path}.${key}`); if (problem) return problem; }
    }
    return null;
  }
  if (schema.type === "array") {
    if (!Array.isArray(value)) return `${path} is not an array`;
    for (let i = 0; i < value.length; i++) { const problem = validate(schema.items || {}, value[i], `${path}[${i}]`); if (problem) return problem; }
    return null;
  }
  if (schema.type === "string" && typeof value !== "string") return `${path} is not a string`;
  if (schema.type === "integer" && !Number.isInteger(value)) return `${path} is not an integer`;
  if (schema.type === "number" && (typeof value !== "number" || !Number.isFinite(value))) return `${path} is not a number`;
  if (schema.enum && !schema.enum.includes(value)) return `${path} is not one of ${schema.enum.join(", ")}`;
  return null;
}

const parseJSON = (text) => JSON.parse(String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));

/**
 * Run one LLM node. `rules` is the rule-based answer used offline or on failure.
 * @returns {Promise<{data:any, meta:{model:string, mode:"serv"|"offline"|"fallback", costUSD:number, usage:any, note?:string}}>}
 */
export async function callNode({ model, system, input, schema, schemaName, guard = false, maxTokens = 900, rules }) {
  if (!isOnline()) {
    // Offline: no call is made, but estimate what this node would cost live (4 characters per token, list prices).
    const data = rules();
    const request = buildRequest({ model, system, input, schema, schemaName, guard, maxTokens });
    const estimate = { prompt_tokens: estimateTokens(JSON.stringify(request.messages) + JSON.stringify(schema)), completion_tokens: estimateTokens(JSON.stringify(data)) };
    return { data, meta: { model, mode: "offline", costUSD: 0, usage: null, estimate: { ...estimate, costUSD: costUSD(model, estimate) }, note: "No SERV key: rule-based answer" } };
  }
  const fallback = (note, usage = null, cost = 0) => {
    if (process.env.SS_STRICT === "1") throw new Error(note);
    return { data: rules(), meta: { model, mode: "fallback", costUSD: cost, usage, note } };
  };
  let response;
  try {
    response = await postChat(buildRequest({ model, system, input, schema, schemaName, guard, maxTokens }));
  } catch (error) {
    return fallback(String(error.message || error).slice(0, 240));
  }
  const usage = response.usage || null;
  const cost = costUSD(model, usage);
  const choice = response.choices?.[0];
  const content = typeof choice?.message?.content === "string" ? choice.message.content : "";
  if (choice?.message?.refusal || choice?.finish_reason === "content_filter") {
    return fallback(`Blocked by ${guard ? "serv_prompt_guard" : "a content filter"}: ${String(choice?.message?.refusal || "").slice(0, 160)}`, usage, cost);
  }
  let data;
  try { data = parseJSON(content); } catch { return fallback(`Reply was not JSON (finish_reason=${choice?.finish_reason ?? "none"})`, usage, cost); }
  const problem = validate(schema, data);
  if (problem) return fallback(`Reply did not match the schema: ${problem}`, usage, cost);
  return { data, meta: { model, mode: "serv", costUSD: cost, usage } };
}
