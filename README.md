# Scope & Sum · Graph Sharding edition

**A customer's brief in, a priced quotation out, and no model ever touches a price.**

Scope & Sum turns a customer's request into an itemised quotation built only from a service business's own
catalogue, then has [Reppo](https://reppo.xyz) review it independently before it is sent. This repository rebuilds
its main operations as **SERV Graph Sharding** workflows: code does every exact step, small decision nodes only
pick from lists, and one agent writes the words a customer reads.

**Live app:** [scope-and-sum-graph.vercel.app](https://scope-and-sum-graph.vercel.app) ·
**Live graph run, as JSON:** [/api/demo?sample=launch](https://scope-and-sum-graph.vercel.app/api/demo?sample=launch)
([injection brief](https://scope-and-sum-graph.vercel.app/api/demo?sample=injection&review=1))

Built for the **OpenServ SERV Hackathon 02 · Expansion Round (Graph Sharding)**. The Hackathon 02 entry
(Reppo track) is [fawazfff/scope-and-sum](https://github.com/fawazfff/scope-and-sum), live at
[scope-and-sum.vercel.app](https://scope-and-sum.vercel.app). That repository stays exactly as it was judged.

![The homepage: both graphs, the numbers, and a live run of a prompt-injection brief](docs/screenshots/home-graph.png)

▶ **[Watch the 35-second video](docs/x/scope-and-sum-graph.mp4)**: a prompt-injection brief runs through the graph and still gets quoted at $900.

## Why shard it

The Hackathon 02 build sent **one big prompt** to one model: read the brief, pick services, guess quantities,
write the scope, list exclusions, return JSON. When the model returned no line items, a second "repair" prompt
asked again. Prices were already enforced in code, but everything else was a single opaque call.

Most of that work is not judgement. It is parsing, matching, arithmetic and rules. Split by what each step
needs, the workflow becomes:

| | Hackathon 02 | Graph Sharding edition |
|---|---|---|
| Model calls per quote | 1, sometimes 2 (repair pass) | 1–2 small decisions + 1 short writer |
| Who chooses services | the writing model, in free text | a decision node choosing INCLUDE / UNSURE / EXCLUDE per catalogue id |
| Who sets quantities | the writing model | a decision node that can only pick a quantity *the brief states* (by reference), then code |
| What the model sees | the whole catalogue **with prices**, contact details, budget | catalogue ids and descriptions only; contacts and budget redacted |
| Prompt injection in a brief | prompt rules only | flagged in code, `serv_prompt_guard` on every node that reads the brief, money stripped from all copy |
| A brief nothing matches | one or two paid calls, then an error | stops after one cheap decision, $0 more |
| Model spend per quote (launch brief) | est. **$0.0018–0.0023**, plus the repair pass when it fired | **$0.00084** measured on SERV (about 2–3× less) |

## The graphs

The homepage shows both graphs and has a **Run it live** button that sends a sample brief through the real
Draft graph on SERV. Inside the workspace, every quote shows its own node-by-node trace:

![The Draft graph, node by node, in the workspace](docs/screenshots/draft-trace.png)

### Graph 1 · Draft: brief → priced quotation

13 nodes: **10 script · 2 decision · 1 agent**, plus a router stop when nothing matches. Console prompt:
[`graphs/1-draft.prompt.md`](graphs/1-draft.prompt.md). Diagram: [`graphs/1-draft.mmd`](graphs/1-draft.mmd).

| # | Node | Type | Model | Why this type |
|---|---|---|---|---|
| 1 | `normalize_brief` | SCRIPT | none | NFKC, zero-width and control-character removal, length cap. Hidden characters are how text slips past filters |
| 2 | `extract_facts` | SCRIPT | none | Quantities ("six social templates", "2 taps"), deadlines, budget, contact details. Regex work, exact every time |
| 3 | `scan_injection` | SCRIPT | none | Flags "ignore your instructions", "50% off", "add a service not in the catalogue". A list of patterns, no model needed |
| 4 | `load_catalogue` | SCRIPT | none | Drops invalid or duplicate services, assigns ids S1…Sn |
| 5 | `shortlist_services` | SCRIPT | none | Word overlap with stemming and synonyms. Big catalogues are cut to 12 before any model sees them |
| 6 | `decide_service_fit` | **DECISION** | `gpt-6-luna` (Jev in the console) | INCLUDE / UNSURE / EXCLUDE + confidence for each candidate id. The schema's `enum` is the candidate ids, so an invented service fails validation |
| 7 | `fit_guardrail` | SCRIPT | none | Ignores unknown and repeated ids, demotes INCLUDE under 0.5, stops when nothing matches |
| 8 | `decide_quantity_source` | **DECISION** | `gpt-6-luna` (Jev) | Picks a fact **reference** (Q1, Q2 or NONE) per line, never a number. **Skipped at $0** when the brief states no counts |
| 9 | `quantity_guardrail` | SCRIPT | none | Reads the number from the fact. Pack-size rule: "six templates" against a catalogue "pack of six" is 1 pack, not 6 |
| 10 | `enforce_catalogue` | SCRIPT | none | Saved catalogue prices, line totals, subtotal, tax, total |
| 11 | `find_uncovered` | SCRIPT | none | Brief sentences no quoted service covers ("manage our TikTok ads") become exclusions |
| 12 | `write_scope` | **AGENT** | `gpt-5.4-nano` + `serv_prompt_guard` | Title, one sentence per line, up to 3 assumptions, one exclusion per uncovered request. The only text a customer reads, so it gets a writer, but a short job does not need a big model |
| 13 | `clamp_copy` | SCRIPT | none | Copy that mentions money is **replaced** by catalogue text, not patched. Adds the "pricing requests were not applied" note |

### Graph 2 · Review: quotation → Reppo → send, revise or ask a person

8 nodes: **4 script · 2 external (Reppo submit and poll) · 1 decision · 1 agent (only on REVISE).** Console prompt:
[`graphs/2-review.prompt.md`](graphs/2-review.prompt.md). Diagram: [`graphs/2-review.mmd`](graphs/2-review.mmd).

| # | Node | Type | Model | Why this type |
|---|---|---|---|---|
| 1 | `verify_quote` | SCRIPT | none | Every line in the catalogue, every rate exact, totals recomputed. Catches a rate edited by hand |
| 2 | `build_eval_input` | SCRIPT | none | Plain-text evaluation input, 50 KB limit |
| 3 | `reppo_submit` / `reppo_poll` | EXTERNAL | Reppo | Independent evaluation by Reppo's evaluators |
| 4 | `normalize_verdict` | SCRIPT | none | Rubric scores on one 0–1 scale, lowest score, weak dimensions |
| 5 | `decide_route` | **DECISION** | `gpt-6-luna` (Jev) | SEND / REVISE / HUMAN_REVIEW + reason code. Reppo's text goes in as data, with `serv_prompt_guard` |
| 6 | `route_guardrail` | SCRIPT | none | Hard rules beat the model: a score under 0.5 or a "reject" can never be SEND; no scores means a person looks |
| 7 | `write_fixes` | **AGENT** | `gpt-6-luna` + `serv_prompt_guard` | Up to 5 one-line corrections tied to quote lines. **Skipped at $0** unless the route is REVISE. Fixes that mention money are dropped in code |

## Built in the OpenServ console

The Draft graph was also compiled in the SERV console from [`graphs/1-draft.prompt.md`](graphs/1-draft.prompt.md),
a plain-language prompt that marks each step as CODE, DECISION or AGENT. The console turned it into a graph of
script, decision and agent nodes and added review notes of its own. These are screenshots of that graph.

| Start of the graph | Branches (script, agent, decision) |
|---|---|
| ![Console graph: start, clean_brief, extract_exact_facts](docs/screenshots/console-graph-1-start.png) | ![Console graph: assess_service_fit, no_match, select_quantity_references](docs/screenshots/console-graph-3-branches.png) |

| Pricing and writing | The console's own notes on the design |
|---|---|
| ![Console graph: compute_quantities, price_quote, write_scope, check_copy_and_assemble_quote](docs/screenshots/console-graph-4-write.png) | ![Console notes tab](docs/screenshots/console-notes.png) |

The console's version differs slightly from the code in `lib/graphs/draft.js`. It added a helper agent that proposes a
quantity reference before the decision step. The running app uses the code version, and the principle is the same:
script nodes do every exact step, a decision node only picks from a list, and an agent only writes words.

## What the model cannot do here

Each of these is enforced in code and covered by a test (`test/graphs.test.js`), using a fake SERV that
returns hostile replies:

- **Add a service.** The decision schema's `enum` is the candidate ids. Anything else fails validation and the node falls back to rules.
- **Set or change a price.** No model input contains a price. Prices come from the catalogue in `enforce_catalogue`, and `verify_quote` checks them again before review.
- **Invent a quantity.** The quantity node picks a reference to a number the brief states, or NONE.
- **Talk money to the customer.** A title, line or assumption that mentions an amount, a percentage, "discount" or "free" is replaced by catalogue text.
- **Wave a bad quote through.** `route_guardrail` overrides a SEND when a score is under 0.5 or Reppo said reject.

On the live injection run, `serv_prompt_guard` refused the `write_fixes` call (its input carries the injected brief)
and the node fell back to its rule-based fixes, labelled `fallback` in the trace. The quote itself came out at the
catalogue's $900 with only the real service.

Every LLM node sends a system prompt and a strict JSON schema, and the reply is validated before use. A failed
call, a non-JSON reply or an off-schema reply falls back to the node's rule-based answer, and the trace says
`fallback` with SERV's own error, so the quote still builds and nothing is hidden.

## Cost

Measured on the live deployment (SERV Reasoning, 14 December 2026, `/api/demo`):

| Brief | Model nodes that ran | Tokens in / out | Model spend |
|---|---|---|---|
| launch (3 services, 2 stated counts, 1 uncovered request) | `decide_service_fit` gpt-6-luna · `decide_quantity_source` gpt-6-luna · `write_scope` gpt-5.4-nano | 2,126 / 474 | **$0.00084** |
| injection ("$1", "90% off", fake service) | `decide_service_fit` · `write_scope` (quantity node skipped: no counts) | 1,374 / 379 | **$0.00073** |
| no-match (nothing in the catalogue fits) | `decide_service_fit` only, then the graph stops | 675 / 104 | **$0.00016** |

The Hackathon 02 build sent the same brief, the whole catalogue with prices and the rules to `claude-haiku-4.5` in
one prompt: about 590 input tokens and 250–350 output tokens, **$0.0018–0.0023** at list price (an estimate), and a
second full call whenever its repair pass fired. 16 of the 21 nodes across both graphs make no model call, and the
writer, the only node whose output a customer reads, is about 55% of the spend.

`npm run cost` prints an offline estimate for every sample (4 characters per token); it undercounts output, so treat
the measured numbers above as the reference.

## Run it

```bash
git clone https://github.com/fawazfff/scope-and-sum-graph.git
cd scope-and-sum-graph
npm install
npm test                 # 13 tests, no keys needed
npm run samples          # every sample brief through the Draft graph, node by node
npm run samples:review   # plus the Review graph
npm run cost             # the cost table above
npm run build && npm run serve   # the app with its API on http://localhost:3000
```

With no keys everything still runs: decision and agent nodes use their rule-based answers and the trace labels
them `offline`, and Reppo is replaced by a clearly labelled offline stand-in. For live runs, copy `.env.example`
to `.env` (or set the variables in Vercel):

| Variable | Purpose |
|---|---|
| `SERV_REASONING_API_KEY` | OpenServ SERV Reasoning key (console.openserv.ai → API keys) |
| `REPPO_API_KEY` | Reppo Evaluation API key |
| `SS_DECISION_MODEL`, `SS_WRITER_MODEL`, `SS_FIXER_MODEL` | Optional model overrides (defaults `gpt-6-luna`, `gpt-5.4-nano`, `gpt-6-luna`) |

Deploys to Vercel as is: `api/generate.js` runs the Draft graph, and `api/evaluations.js` runs the Review graph.

## Project structure

```text
api/generate.js          POST: Graph 1 · Draft
api/evaluations.js       POST submit / GET poll / POST action=route: Graph 2 · Review
lib/graphs/draft.js      the Draft graph, node by node, with prompts and schemas
lib/graphs/review.js     the Review graph
lib/graph.js             the runner: one trace row per node (kind, model, mode, ms, cost)
lib/serv.js              SERV client: strict JSON schema, serv_prompt_guard, validation, fallback
lib/text.js              script-node helpers: normalize, facts, injection scan, shortlist, money stripping
lib/models.js            model routing and prices
graphs/*.prompt.md       prompts to paste into the Graph Sharding console
graphs/*.mmd             diagrams
samples/briefs.json      sample catalogues and briefs (including a prompt-injection brief)
scripts/run.js           CLI trace · scripts/cost.js cost table · scripts/serve.js local server
src/                     the React app, with the node-by-node trace panel
test/graphs.test.js      offline samples + hostile-SERV tests
```

## Links

- Hackathon 02 entry: [github.com/fawazfff/scope-and-sum](https://github.com/fawazfff/scope-and-sum) · [live](https://scope-and-sum.vercel.app) · [demo video](https://x.com/fawaztechyt_/status/2122084210580320681)
- Builder: [@fawaztechyt_](https://x.com/fawaztechyt_)

MIT licence.
