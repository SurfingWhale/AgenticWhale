// Glue between Vercel's Web Request/Response and the MCP server.
import { createAuth } from "../auth/oauth.mjs";
import { createMcpServer } from "./server.mjs";
import { getStore } from "../store/kv.mjs";

// The public address of this site. AW_BASE_URL wins (a custom domain);
// otherwise the host the request came to, https outside localhost.
export function baseUrlOf(request, env = process.env) {
  const fixed = (env.AW_BASE_URL || "").replace(/\/$/, "");
  if (/^https:\/\/[a-z0-9.-]+$/i.test(fixed)) return fixed;
  const u = new URL(request.url);
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(u.host);
  return `${local ? u.protocol : "https:"}//${u.host}`;
}

export function services(request, { env = process.env, fetchImpl = fetch } = {}) {
  const baseUrl = baseUrlOf(request, env);
  const store = getStore(env, { fetchImpl });
  const auth = createAuth({ store, resource: `${baseUrl}/api/mcp`, env });
  return { baseUrl, store, auth, handle: createMcpServer({ baseUrl, auth, fetchImpl, env }) };
}

export async function readBody(request, max = 64_000) {
  if (Number(request.headers.get("content-length") || 0) > max) return { tooLarge: true };
  const raw = await request.text();
  if (raw.length > max) return { tooLarge: true };
  if (!raw) return { body: null };
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/x-www-form-urlencoded")) return { body: Object.fromEntries(new URLSearchParams(raw)) };
  try { return { body: JSON.parse(raw) }; } catch { return { bad: true }; }
}

export const toResponse = (r) => new Response(r.json === undefined ? null : JSON.stringify(r.json), {
  status: r.status,
  headers: { ...(r.json === undefined ? {} : { "Content-Type": "application/json" }), ...r.headers },
});

export const ipOf = (request) => (request.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 64) || "unknown";
export const lower = (request) => Object.fromEntries([...request.headers].map(([k, v]) => [k.toLowerCase(), v]));
