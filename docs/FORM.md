# Expansion Round form: answers to paste

Form: https://openserv.typeform.com/to/jPamvEJA (17 questions). Question numbers follow the copy other builders
recorded; check them against the live form. The only upload is a screenshot of your graph from the console
(PNG, under 10 MB). There is no video field, so a video goes in the X post.

| # | Question | Answer |
|---|---|---|
| 1 | Full name | your full name |
| 2 | Email address | the address you want the prize paid to |
| 3 | Track | **Reppo** (the Hackathon 02 entry was on the Reppo track, and Reppo is still the Review graph's evaluator). If the form only allows Open Track for expansions, pick Open Track |
| 4 | Project name in Hackathon 02 | **Scope & Sum** |
| 5 | Email or X handle used for the Hackathon 02 submission | the one on your H02 entry, e.g. **@fawaztechyt_**. Not necessarily the form email: this is how they find you |
| 6 | Project name | **Scope & Sum (Graph Sharding edition)** |
| 7 | How did you use graph sharding? | the long answer below |
| 8 | GitHub repository URL | `https://github.com/fawazfff/scope-and-sum-graph` (make it **public** first) |
| 9 | OpenServ organization ID | from the console (see below) |
| 10 | Project URL | `https://scope-and-sum-graph.vercel.app` |
| 11 | X post URL | the link to your post (draft in `docs/X_POST.md`) |
| 12 | One additional project URL | `https://scope-and-sum-graph.vercel.app/api/demo?sample=injection&review=1` (a live graph run on a prompt-injection brief, node by node), or the Hackathon 02 repo `https://github.com/fawazfff/scope-and-sum` |
| 13 | Screenshot of your graph from the console | PNG of the compiled Draft graph with node types visible |
| 14 | Is data collection enabled? | answer honestly from your console settings |
| 15 | Experience with SERV Graph Sharding | the short answer below |
| 16 | May we quote your feedback? | your call |
| 17 | OpenServ updates? | your call |

## Where the organization ID is

Other builders reported that the console does not show it on Settings → Organization, in the address bar or on
the API keys page. Options, fastest first:

1. Look in the console once more (Settings → Organization, the org switcher, the billing page). It may have been added since.
2. Email support@openserv.ai from your console account: "Please send the organization ID for my account for the Hackathon 02 Expansion Round form."
3. If the deadline is close: put your console account email in Q9 and say in Q15 that the console shows no organization ID.

## Q7: copy-paste answer

> Scope & Sum turns a customer's brief into a priced quotation built only from a service business's catalogue,
> then has Reppo review it. In Hackathon 02 that was one large prompt to one model. I split it into two graphs by
> what each step actually needs.
>
> Draft graph (13 nodes: 10 code, 2 decisions, 1 agent). Code does every exact step: cleaning the brief
> (zero-width and control characters), extracting quantities, deadlines, budget and contact details, flagging
> prompt injection ("ignore your rules", "50% off"), shortlisting catalogue services, catalogue prices, totals and
> tax. It also redacts contacts and budget before any model sees the brief, and it rejects or replaces any copy
> that mentions money. Two decision nodes only pick from lists: service fit (INCLUDE / UNSURE / EXCLUDE per
> catalogue id, with the ids as the schema enum, so a model cannot add a service) and quantity source (a
> reference to a count the brief states, or NONE, so a model cannot invent a number). The quantity node is
> skipped at $0 when the brief states no counts. One small agent (gpt-5.4-nano with serv_prompt_guard) writes
> the only text the customer reads: the title, one sentence per line, assumptions and exclusions.
>
> Review graph (8 nodes): code re-verifies every rate and total and builds the evaluation input, Reppo evaluates
> it, code normalizes the scores, a decision node routes SEND / REVISE / HUMAN_REVIEW, hard-rule code can override
> it (a score under 0.5 can never be SEND), and a fixes agent runs only on REVISE.
>
> No model ever sees a price. Every LLM node has a strict JSON schema, and a failed or off-schema reply falls back to
> rules and is labelled in the trace. Measured on SERV, a quote costs about $0.0008 in model spend against an estimated $0.0018–0.0023
> for the old single prompt, and a brief that matches nothing stops after one cheap decision.

## Q15: copy-paste answer (edit to match what actually happened in the console)

> Splitting the prompt was the useful part. Once each step had to be named as code, a decision or an agent, most
> of my old prompt turned out to be rules I was asking a model to follow: prices, quantities, totals, what not to
> say. Moving those into code made them exact, and the decision nodes got much more reliable once they could only
> pick an id or a reference from an enum. The hardest part was deciding where a step really needs judgement. The
> per-node trace (model, time, cost, fallback) made that easy to see and to explain.
