// A tiny graph runner. Each node is code (script), a pick-from-a-list model call (decision),
// a writing model call (agent) or a call to another service (external). Every node leaves one trace
// row: kind, model, time, cost, and how it ran, so the UI and the CLI can show the whole graph.

export class GraphStop extends Error {
  constructor(message, status = 422) { super(message); this.name = "GraphStop"; this.status = status; }
}

export function createRun(graph) {
  const trace = [];
  const push = (row) => { trace.push({ graph, ...row }); return row; };
  return {
    trace,
    // Script node: plain code, $0.
    async script(id, label, fn, summarize = () => "") {
      const t0 = Date.now();
      try {
        const out = await fn();
        push({ id, label, kind: "script", model: null, mode: "code", ms: Date.now() - t0, costUSD: 0, summary: summarize(out) });
        return out;
      } catch (error) {
        push({ id, label, kind: "script", model: null, mode: error instanceof GraphStop ? "stopped" : "error", ms: Date.now() - t0, costUSD: 0, summary: error.message });
        throw error;
      }
    },
    // Decision or agent node: fn returns callNode()'s {data, meta}.
    async llm(id, label, kind, fn, summarize = () => "") {
      const t0 = Date.now();
      const { data, meta } = await fn();
      push({ id, label, kind, model: meta.model, mode: meta.mode, ms: Date.now() - t0, costUSD: meta.costUSD || 0, usage: meta.usage || null, estimate: meta.estimate || null, note: meta.note, summary: summarize(data) });
      return data;
    },
    async external(id, label, service, fn, summarize = () => "") {
      const t0 = Date.now();
      const { data, mode = "live", note } = await fn();
      push({ id, label, kind: "external", model: service, mode, ms: Date.now() - t0, costUSD: 0, note, summary: summarize(data) });
      return data;
    },
    // A node the router skipped: it still shows in the trace, at $0.
    skip(id, label, kind, reason) { push({ id, label, kind, model: null, mode: "skipped", ms: 0, costUSD: 0, summary: reason }); },
  };
}

export const totalCost = (trace) => trace.reduce((sum, row) => sum + (row.costUSD || 0), 0);
export const countKinds = (trace) => trace.reduce((acc, row) => { if (row.mode !== "skipped") acc[row.kind] = (acc[row.kind] || 0) + 1; return acc; }, {});
