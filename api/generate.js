// POST /api/generate: runs GRAPH 1 · DRAFT (lib/graphs/draft.js) and returns the quote plus the node trace.
import { runDraft } from "../lib/graphs/draft.js";
import { totalCost, countKinds } from "../lib/graph.js";
import { isOnline } from "../lib/serv.js";
import { MODELS } from "../lib/models.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const { request, profile, catalogue, customer } = req.body || {};
    const out = await runDraft({ request, profile, catalogue, customer });
    const graph = { trace: out.trace, costUSD: totalCost(out.trace), kinds: countKinds(out.trace), online: isOnline() };
    if (!out.ok) return res.status(out.status || 422).json({ error: out.error, graph });
    const label = isOnline() ? `SERV Graph Sharding (decisions: ${MODELS.decision}, scope: ${MODELS.writer})` : "Graph Sharding, offline rules (no SERV key)";
    return res.status(200).json({ quote: out.quote, model: label, graph });
  } catch (error) {
    console.error("Draft graph error:", error);
    return res.status(502).json({ error: error.message || "The draft graph failed." });
  }
}
