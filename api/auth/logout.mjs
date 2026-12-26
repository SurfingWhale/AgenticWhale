// POST /api/auth/logout — clears the session cookie.
import { clearCookie, sameOrigin } from "../../auth/session.mjs";

export function POST(request) {
  if (!sameOrigin(request)) return new Response("forbidden", { status: 403 });
  return new Response(null, { status: 303, headers: { Location: "/login?e=out", "Set-Cookie": clearCookie(), "Cache-Control": "no-store", "Clear-Site-Data": '"cache", "storage"' } });
}
