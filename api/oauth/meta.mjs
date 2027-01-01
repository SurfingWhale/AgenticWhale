// GET /.well-known/oauth-protected-resource[/api/mcp] and
//     /.well-known/oauth-authorization-server (rewritten here by vercel.json).
import { services, toResponse, lower } from "../../mcp/http.mjs";

export async function GET(request) {
  const kind = new URL(request.url).searchParams.get("kind") === "server" ? "server" : "resource";
  const { handle } = services(request);
  return toResponse(await handle(kind, { method: "GET", headers: lower(request) }));
}
