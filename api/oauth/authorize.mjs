// POST /api/oauth/authorize — owner only (middleware + checked again here).
// The consent page (/oauth/authorize) sends { action: "check" | "approve" |
// "deny", query: <the AI's request>, scope: "read" | "write" } and gets back
// what to show, or where to send the browser next.
import { isOwner, sameOrigin } from "../../auth/session.mjs";
import { OAuthError } from "../../auth/oauth.mjs";
import { services, readBody } from "../../mcp/http.mjs";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function POST(request) {
  if (!sameOrigin(request)) return json(403, { error: "forbidden" });
  if (!(await isOwner(request))) return json(401, { error: "login required" });
  const r = await readBody(request, 8000);
  if (r.tooLarge || r.bad || !r.body || typeof r.body.query !== "object") return json(400, { error: "bad request" });
  const { auth, store } = services(request);
  const q = Object.fromEntries(Object.entries(r.body.query || {}).map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  try {
    if (r.body.action === "check") {
      const c = auth.check(q);
      return json(200, { app: c.label, host: new URL(c.redirect).host, ready: Boolean(store) });
    }
    if (r.body.action === "deny") return json(200, auth.deny(q));
    if (r.body.action === "approve") {
      const out = await auth.approve(q, r.body.scope);
      console.log(JSON.stringify({ at: "agenticwhale.oauth", result: "approved", scope: r.body.scope }));
      return json(200, out);
    }
    return json(400, { error: "unknown action" });
  } catch (e) {
    if (e instanceof OAuthError) return json(e.status === 503 ? 503 : 400, { error: e.code, message: e.message });
    console.error("authorize failed", e?.message);
    return json(500, { error: "server_error", message: "Ada yang error. Coba lagi." });
  }
}
