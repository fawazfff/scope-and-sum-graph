# Submit checklist: SERV Hackathon 02 · Expansion Round

Check the deadline and its time zone on https://www.openserv.ai/hackathon-2-expansion-round. Another builder's
notes give **15 December 2026**.

1. **Make this repo public.** GitHub → Settings → General → Danger Zone → Change visibility → Public.
2. **Live run with your keys.** Put `SERV_REASONING_API_KEY` and `REPPO_API_KEY` in `.env` (or export them), then run
   `npm run samples`. The trace should show `serv` (not `offline` or `fallback`) on the decision and agent rows. If a
   model id is rejected, set `SS_DECISION_MODEL` / `SS_WRITER_MODEL` to one the catalog serves.
3. **Deploy.** Import this repo in Vercel (framework: Vite), add the two keys as environment variables, and deploy.
   Run one quote and one Reppo review on the live site.
4. **Console graphs (this is what's judged).** Graph Sharding → new graph → paste `graphs/1-draft.prompt.md` (between
   the lines) → compile. Compare the shards with `graphs/1-draft.mmd`; reword any step that lands on the wrong type.
   Run it on the test input in that file. Then do the same with `graphs/2-review.prompt.md`. Submit the graphs in the console.
5. **Screenshots.** The compiled Draft graph with node types visible (this is the form upload), the Review graph,
   and the app's trace panel from a live run (`docs/screenshots/` has offline versions).
6. **Organization ID.** See `docs/FORM.md`.
7. **Post on X.** Use `docs/X_POST.md`, tag @openservai, add #SERVHackathon, and attach the screenshots or a recording.
8. **Send the form.** Answers are in `docs/FORM.md`.
