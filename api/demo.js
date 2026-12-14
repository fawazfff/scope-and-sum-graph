// GET /api/demo?sample=launch[&review=1]: run one of samples/briefs.json through the graphs and return the
// node-by-node trace as JSON. A read-only way to see the live graph without the UI.
import samples from "../samples/briefs.json" with { type: "json" };
import { runDraft } from "../lib/graphs/draft.js";
import { readReview, submitReview } from "../lib/graphs/review.js";
import { totalCost, countKinds } from "../lib/graph.js";
import { isOnline } from "../lib/serv.js";

export default async function handler(req, res) {
  const id = String(req.query?.sample || "launch");
  const sample = samples.briefs.find((b) => b.id === id);
  if (!sample) return res.status(404).json({ error: "Unknown sample", samples: samples.briefs.map((b) => b.id) });
  const { profile, catalogue } = samples.catalogues[sample.catalogue];
  const draft = await runDraft({ request: sample.brief, profile, catalogue, customer: { name: sample.customer } });
  const out = { sample: id, brief: sample.brief, servOnline: isOnline(), draft: { ok: draft.ok, error: draft.error, quote: draft.quote, costUSD: totalCost(draft.trace), kinds: countKinds(draft.trace), trace: draft.trace } };
  // The review step only runs on request and only against the offline Reppo stand-in, so this endpoint never spends Reppo credits.
  if (draft.ok && req.query?.review === "1") {
    const saved = process.env.REPPO_API_KEY;
    delete process.env.REPPO_API_KEY;
    try {
      const sent = await submitReview({ business: { ...profile, catalogue }, request: sample.brief, quote: draft.quote });
      const read = sent.ok ? await readReview({ evalId: sent.evalId, quote: draft.quote, request: sample.brief }) : null;
      out.review = { note: "Reppo replaced by the offline stand-in on this endpoint", route: read?.route, fixes: read?.fixes, trace: [...sent.trace, ...(read?.trace || [])] };
    } finally { if (saved !== undefined) process.env.REPPO_API_KEY = saved; }
  }
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json(out);
}
