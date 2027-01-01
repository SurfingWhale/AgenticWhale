// POST /api/mcp — AgenticWhale's MCP endpoint (see docs/03_ARCHITECTURE/NAVIGATOR.md).
// Public path in the middleware; every call is checked here: an OAuth token
// the owner approved, or the owner key AW_MCP_KEY.
import { services, readBody, toResponse, lower } from "../mcp/http.mjs";

async function handle(request) {
  const { handle } = services(request);
  let body = null;
  if (request.method === "POST") {
    const r = await readBody(request);
    if (r.tooLarge) return new Response(JSON.stringify({ error: "too large" }), { status: 413, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    if (r.bad) return toResponse({ status: 400, headers: { "Cache-Control": "no-store" }, json: { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } } });
    body = r.body;
  }
  return toResponse(await handle("mcp", { method: request.method, headers: lower(request), body }));
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
