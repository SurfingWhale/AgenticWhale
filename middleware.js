// Vercel Routing Middleware: runs before every request, static pages too.
// Only the owner (valid aw_session cookie) gets past, except the short public
// list in auth/gate.mjs (login page, the signed lead door, PWA files).
import { isOwner } from "./auth/session.mjs";
import { decide, isPublic } from "./auth/gate.mjs";

export const config = { matcher: "/:path*" };

export default async function middleware(request) {
  const url = new URL(request.url);
  if (isPublic(url.pathname)) return;               // continue
  const owner = await isOwner(request);
  const d = decide(url.pathname, owner, url.search);
  if (!d) return;                                     // continue
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (d.json) return new Response(JSON.stringify(d.json), { status: d.status, headers: { ...headers, "Content-Type": "application/json" } });
  return new Response(null, { status: d.status, headers: { ...headers, Location: d.location } });
}
