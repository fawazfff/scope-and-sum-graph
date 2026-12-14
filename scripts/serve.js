#!/usr/bin/env node
// Local server: the built app (dist/) plus the api/ routes with a Vercel-style req/res.
//   npm run build && node scripts/serve.js      → http://localhost:3000
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import generate from "../api/generate.js";
import evaluations from "../api/evaluations.js";
import demo from "../api/demo.js";

const routes = { "/api/generate": generate, "/api/evaluations": evaluations, "/api/demo": demo };
const dist = new URL("../dist/", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const handler = routes[url.pathname];
  if (handler) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    req.body = raw ? JSON.parse(raw) : {};
    req.query = Object.fromEntries(url.searchParams);
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(body)); return res; };
    return handler(req, res);
  }
  const path = normalize(join(dist, url.pathname === "/" ? "index.html" : url.pathname));
  const file = path.startsWith(dist) ? await readFile(path).catch(() => null) : null;
  res.setHeader("Content-Type", TYPES[extname(path)] || "text/html");
  res.end(file ?? (await readFile(join(dist, "index.html"))));
}).listen(Number(process.env.PORT) || 3000, () => console.log(`Scope & Sum Graph on http://localhost:${Number(process.env.PORT) || 3000}`));
