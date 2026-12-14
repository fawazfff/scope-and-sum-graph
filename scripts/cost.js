#!/usr/bin/env node
// Estimated model spend per quote: the sharded graph vs the Hackathon 02 single prompt.
// Offline estimate: 4 characters per token, SERV catalog list prices (lib/models.js). Run live with a key
// (node scripts/run.js) for real token counts.
import { readFileSync } from "node:fs";
import { runDraft } from "../lib/graphs/draft.js";
import { costUSD, estimateTokens } from "../lib/models.js";

process.env.SS_OFFLINE = "1";
const samples = JSON.parse(readFileSync(new URL("../samples/briefs.json", import.meta.url)));

// The Hackathon 02 build: one prompt to claude-haiku-4.5 with the whole catalogue, prices included (api/generate.js @ scope-and-sum da8f2c2).
const H02_SYSTEM = `You are the quotation specialist for a real business. Return one JSON object only, with this exact shape:
{"title":"Quotation title","notes":"Short scope summary","items":[{"description":"EXACT catalogue service name copied character-for-character","detail":"What this service includes for this customer","quantity":1}],"exclusions":[],"assumptions":[]}
Rules:
1. Select the relevant services from approvedBusinessCatalogue. If the request clearly asks for work covered by a catalogue service, you MUST include that service in items.
2. At least one item is required whenever at least one catalogue service matches the request.
3. Prefer the exact catalogue service name in "description". If you use a catalogue scope description instead, it must be copied exactly from that service's saved description. Do not invent or rename services.
4. Never output prices. The application inserts and validates the approved USD prices.
5. Do not return an empty items array when a relevant catalogue service exists.
6. Work not covered by the catalogue goes in exclusions as "Needs manual scoping".
7. Use quantity 1 unless the customer explicitly specifies a quantity.
8. No markdown fences, commentary, or extra text.`;

const rows = [];
for (const sample of samples.briefs) {
  const { profile, catalogue } = samples.catalogues[sample.catalogue];
  const out = await runDraft({ request: sample.brief, profile, catalogue, customer: { name: sample.customer } });
  const nodes = out.trace.filter((r) => r.estimate);
  const graph = nodes.reduce((s, r) => s + r.estimate.costUSD, 0);
  const user = JSON.stringify({ customer: { name: sample.customer }, request: sample.brief, approvedBusinessCatalogue: catalogue.map((x, i) => ({ catalogueId: i + 1, name: x.name, description: x.description, unitPriceUSD: x.price })), businessRules: { businessName: profile.name, currency: "USD", taxRate: profile.taxRate, paymentTerms: profile.terms }, existingDocument: {} });
  const h02Usage = { prompt_tokens: estimateTokens(H02_SYSTEM + user), completion_tokens: out.ok ? estimateTokens(JSON.stringify({ title: out.quote.title, notes: out.quote.notes, items: out.quote.items.map(({ description, detail, quantity }) => ({ description, detail, quantity })), exclusions: out.quote.exclusions, assumptions: out.quote.assumptions })) : 80 };
  const h02 = costUSD("claude-haiku-4.5", h02Usage);
  const kinds = out.trace.filter((r) => r.mode !== "skipped").reduce((a, r) => ((a[r.kind] = (a[r.kind] || 0) + 1), a), {});
  rows.push({ sample: sample.id, nodes: `${kinds.script || 0} script / ${kinds.decision || 0} decision / ${kinds.agent || 0} agent`, perNode: nodes.map((r) => `${r.id} $${r.estimate.costUSD.toFixed(5)}`).join(", "), graph, h02 });
}
console.log("| Sample | Nodes run | Graph (est.) | H02 single prompt (est.) |\n|---|---|---|---|");
for (const r of rows) console.log(`| ${r.sample} | ${r.nodes} | $${r.graph.toFixed(5)} | $${r.h02.toFixed(5)} |`);
const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
console.log(`| **average** | | **$${avg("graph").toFixed(5)}** | **$${avg("h02").toFixed(5)}** |`);
console.log(`\nPer node (launch): ${rows[0].perNode}`);
