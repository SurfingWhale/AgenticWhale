// POST /api/oauth/register — open to every AI client, limited per address.
import { services, readBody, toResponse, lower, ipOf } from "../../mcp/http.mjs";

export async function POST(request) {
  const r = await readBody(request, 8000);
  if (r.tooLarge || r.bad) return toResponse({ status: 400, headers: { "Cache-Control": "no-store" }, json: { error: "invalid_request" } });
  const { handle } = services(request);
  return toResponse(await handle("register", { method: "POST", headers: lower(request), body: r.body || {}, ip: ipOf(request) }));
}
