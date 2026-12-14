// Which model runs each LLM node, and what it costs.
// Prices are USD per 1M tokens (input / output) from the SERV catalog,
// https://docs.openserv.ai/serv-reasoning/models.md. Check them before quoting numbers publicly.
// Every route can be overridden with an environment variable.

export const PRICES = {
  "gpt-6-luna": { in: 0.13, out: 0.65 },
  "gpt-5.4-nano": { in: 0.25, out: 1.6 },
  "gpt-5.4-mini": { in: 1.0, out: 6.0 },
  "gpt-5.4": { in: 3.25, out: 20.0 },
  // The Hackathon 02 build sent everything to this model in one prompt (Anthropic list price).
  "claude-haiku-4.5": { in: 1.0, out: 5.0 },
};

const env = (key, fallback) => (typeof process !== "undefined" && process.env[key] ? String(process.env[key]).trim() : fallback);

export const MODELS = {
  // DECISION nodes: pick from a fixed list with a confidence. In the console Graph Sharding gives these to Jev;
  // through the inference API we use the cheapest capable model with an enum-only JSON schema.
  get decision() { return env("SS_DECISION_MODEL", "gpt-6-luna"); },
  // AGENT that writes the customer-facing scope: the one place tone matters, so a step up from the decision model.
  // One sentence per line does not need gpt-5.4-mini; set SS_WRITER_MODEL=gpt-5.4-mini for richer copy.
  get writer() { return env("SS_WRITER_MODEL", "gpt-5.4-nano"); },
  // AGENT that writes the internal fix list after a review. Short and internal: small model.
  get fixer() { return env("SS_FIXER_MODEL", "gpt-6-luna"); },
};

export function costUSD(model, usage) {
  const price = PRICES[String(model)];
  if (!price || !usage) return 0;
  const input = usage.prompt_tokens ?? usage.input_tokens ?? 0;
  const output = usage.completion_tokens ?? usage.output_tokens ?? 0;
  return (input * price.in + output * price.out) / 1e6;
}

// Rough token estimate (4 characters per token) for the offline cost table.
export const estimateTokens = (text) => Math.ceil(String(text || "").length / 4);
