// GRAPH 2 · REVIEW (lib/graphs/review.js)
//   POST {business, request, quote}                 → verify, build input, submit to Reppo
//   GET  ?id=…                                      → poll Reppo (same response shape as the Hackathon 02 build)
//   POST {action:"route", evalId, quote, request}   → poll, then decide SEND / REVISE / HUMAN_REVIEW and write fixes
import { submitReview, readReview } from "../lib/graphs/review.js";
import { totalCost, countKinds } from "../lib/graph.js";

const graphOf = (trace) => ({ trace, costUSD: totalCost(trace), kinds: countKinds(trace) });

function legacyShape(verdict) {
  return {
    status: verdict.status,
    message: verdict.reason,
    verdict: verdict.status === "COMPLETED" ? { score: verdict.score, decision: verdict.decision || "review", confidence: verdict.confidence || "unknown", reason: verdict.reason } : null,
    verdicts: Object.entries(verdict.scores).map(([dimension, score]) => ({ dimension, score, critique: "Independent evaluator score" })),
    peerAssessmentCount: verdict.evaluators,
    creditsCharged: verdict.creditsCharged,
    completedAt: verdict.completedAt,
  };
}

export default async function handler(req, res) {
  try {
    if (req.method === "POST" && req.body?.action === "route") {
      const { evalId, quote, request } = req.body;
      const out = await readReview({ evalId, quote, request });
      if (!out.ok) return res.status(out.status || 502).json({ error: out.error, graph: graphOf(out.trace) });
      return res.status(200).json({ ...legacyShape(out.verdict), action: out.route ? { route: out.route.route } : null, route: out.route, fixes: out.fixes, graph: graphOf(out.trace) });
    }
    if (req.method === "POST") {
      const out = await submitReview(req.body || {});
      if (!out.ok) return res.status(out.status || 502).json({ error: out.error, graph: graphOf(out.trace) });
      return res.status(200).json({ evalId: out.evalId, status: out.status, graph: graphOf(out.trace) });
    }
    if (req.method === "GET") {
      const out = await readReview({ evalId: String(req.query?.id || "").trim() });
      if (!out.ok) return res.status(out.status || 502).json({ error: out.error });
      return res.status(200).json(legacyShape(out.verdict));
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Review graph error:", error);
    return res.status(502).json({ error: error.message || "The review graph failed." });
  }
}
