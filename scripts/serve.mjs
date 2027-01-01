// Local preview that behaves like Vercel: middleware first, then /api/*
// functions, then the built static files with vercel.json's headers and
// clean URLs. Run `npm run build` first, then `npm run preview`.
//   AW_ADMIN_PASSWORD=... AW_SESSION_SECRET=... PORT=4173 npm run preview
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import middleware from "../middleware.js";

const DIST = "docs/.vitepress/dist";
const cfg = JSON.parse(await readFile("vercel.json", "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".woff2": "font/woff2" };
const API = {
  "/api/leads": () => import("../api/leads.mjs"),
  "/api/status": () => import("../api/status.mjs"),
  "/api/auth/login": () => import("../api/auth/login.mjs"),
  "/api/auth/logout": () => import("../api/auth/logout.mjs"),
  "/api/auth/passkey": () => import("../api/auth/passkey/index.mjs"),
  "/api/focus": () => import("../api/focus.mjs"),
  "/api/mcp": () => import("../api/mcp.mjs"),
  "/api/oauth/meta": () => import("../api/oauth/meta.mjs"),
  "/api/oauth/register": () => import("../api/oauth/register.mjs"),
  "/api/oauth/token": () => import("../api/oauth/token.mjs"),
  "/api/oauth/authorize": () => import("../api/oauth/authorize.mjs"),
};

// vercel.json rewrites, applied after the middleware like on Vercel.
function rewrite(url) {
  for (const r of cfg.rewrites || []) {
    if (r.source !== url.pathname) continue;
    const to = new URL(r.destination, url);
    for (const [k, v] of url.searchParams) if (!to.searchParams.has(k)) to.searchParams.set(k, v);
    return to;
  }
  return url;
}

function headersFor(path) {
  const out = {};
  for (const h of cfg.headers) {
    const re = new RegExp("^" + h.source.split("(.*)").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
    if (re.test(path)) for (const { key, value } of h.headers) out[key] = value;
  }
  return out;
}

async function toRequest(req, port) {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
}

async function send(res, response, extra = {}) {
  const h = { ...extra }; response.headers.forEach((v, k) => { h[k] = v; });
  const setCookie = response.headers.getSetCookie?.(); if (setCookie?.length) h["set-cookie"] = setCookie;
  res.writeHead(response.status, h); res.end(Buffer.from(await response.arrayBuffer()));
}

async function file(path) {
  const clean = normalize(path).replace(/^(\.\.[/\\])+/, "");
  for (const p of [clean, `${clean}.html`, join(clean, "index.html")]) {
    const f = join(DIST, p);
    try { if ((await stat(f)).isFile()) return f; } catch { /* next */ }
  }
  return null;
}

const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  try {
    let request = await toRequest(req, port);
    const sec = headersFor(new URL(request.url).pathname);
    const mw = await middleware(request.clone());
    if (mw) return send(res, mw, sec);
    const url = rewrite(new URL(request.url));
    if (url.href !== request.url) request = new Request(url, request);
    if (url.pathname.startsWith("/api/")) {
      const load = API[url.pathname];
      if (!load) return send(res, new Response("not found", { status: 404 }), sec);
      const mod = await load(); const fn = mod[request.method];
      if (!fn) return send(res, new Response("method not allowed", { status: 405 }), sec);
      return send(res, await fn(request), sec);
    }
    if (url.pathname.endsWith(".html") && url.pathname !== "/index.html") {
      return send(res, new Response(null, { status: 308, headers: { Location: url.pathname.slice(0, -5) } }), sec);
    }
    const f = await file(url.pathname === "/" ? "index.html" : url.pathname);
    if (!f) return send(res, new Response(await readFile(join(DIST, "404.html")), { status: 404, headers: { "Content-Type": TYPES[".html"] } }), sec);
    return send(res, new Response(await readFile(f), { headers: { "Content-Type": TYPES[extname(f)] || "application/octet-stream" } }), sec);
  } catch (e) {
    console.error(e); res.writeHead(500); res.end("error");
  }
}).listen(port, () => console.log(`AgenticWhale preview on http://localhost:${port}`));
