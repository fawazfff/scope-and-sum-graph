#!/usr/bin/env node
// Run the graphs from the command line.
//   node scripts/run.js                 every sample brief through GRAPH 1 · DRAFT
//   node scripts/run.js launch          one sample
//   node scripts/run.js --review        also run GRAPH 2 · REVIEW (Reppo, or its offline stand-in)
// Without SERV_REASONING_API_KEY every model node runs its rule-based answer and says "offline".
import { readFileSync } from "node:fs";
import { runDraft } from "../lib/graphs/draft.js";
import { submitReview, readReview } from "../lib/graphs/review.js";
import { totalCost, countKinds } from "../lib/graph.js";
import { isOnline } from "../lib/serv.js";

const samples = JSON.parse(readFileSync(new URL("../samples/briefs.json", import.meta.url)));
const args = process.argv.slice(2);
const wantReview = args.includes("--review");
const only = args.find((a) => !a.startsWith("--"));
const KIND = { script: "SCRIPT  ", decision: "DECISION", agent: "AGENT   ", external: "EXTERNAL" };
const money = (n) => "$" + Number(n).toFixed(2);

function printTrace(trace) {
  for (const row of trace) {
    const cost = row.costUSD ? ` $${row.costUSD.toFixed(5)}` : "";
    console.log(`  ${KIND[row.kind]} ${row.id.padEnd(24)} ${String(row.model || "code").padEnd(13)} ${row.mode.padEnd(8)} ${String(row.ms).padStart(5)}ms${cost}  ${row.summary || ""}${row.note ? `  [${row.note}]` : ""}`);
  }
}

console.log(`SERV: ${isOnline() ? "live" : "offline (rule-based answers; set SERV_REASONING_API_KEY for live calls)"}\n`);
for (const sample of samples.briefs.filter((b) => !only || b.id === only)) {
  const { profile, catalogue } = samples.catalogues[sample.catalogue];
  console.log(`━━ ${sample.id} ━━ ${sample.brief.slice(0, 110)}${sample.brief.length > 110 ? "…" : ""}`);
  const out = await runDraft({ request: sample.brief, profile, catalogue, customer: { name: sample.customer } });
  printTrace(out.trace);
  if (!out.ok) { console.log(`  → stopped: ${out.error}\n`); continue; }
  for (const i of out.quote.items) console.log(`  → ${i.description} × ${i.quantity} @ ${money(i.price)}  (${i.quantityNote})`);
  console.log(`  → total ${money(out.quote.total)} · ${JSON.stringify(countKinds(out.trace))} · model spend ${money(totalCost(out.trace))}`);
  if (wantReview) {
    const payload = { business: { ...profile, catalogue }, request: sample.brief, quote: out.quote };
    const sent = await submitReview(payload);
    printTrace(sent.trace);
    if (sent.ok) {
      const read = await readReview({ evalId: sent.evalId, quote: out.quote, request: sample.brief });
      printTrace(read.trace);
      if (read.route) console.log(`  → route ${read.route.route}${read.fixes.length ? `: ${read.fixes.map((f) => f.fix).join(" | ")}` : ""}`);
    }
  }
  console.log("");
}
