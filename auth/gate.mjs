// Which paths anyone may open. Everything else needs the owner's session.
// Keep this list short: each entry is reachable by the whole internet.
const PUBLIC_EXACT = new Set([
  "/login", "/login.html", "/login.css", "/login.js", "/passkey.js",
  "/offline", "/offline.html",
  "/robots.txt", "/favicon.ico", "/site.webmanifest", "/sw.js",
  "/surfingwhale-logo.png", "/safari-pinned-tab.svg",
  "/api/leads",                       // sites' servers; protected by HMAC instead
  "/api/auth/login", "/api/auth/logout",
  "/api/auth/passkey",               // owner-only steps check the session inside
  // MCP for AIs: each call checks its own OAuth token or the owner key.
  "/api/mcp", "/api/oauth/register", "/api/oauth/token", "/api/oauth/meta",
  "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/api/mcp",
  "/.well-known/oauth-authorization-server",
]);
const PUBLIC_PREFIX = ["/icons/"];

export function isPublic(pathname) {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIX.some((p) => pathname.startsWith(p));
}

// -> null (let it through) | { status, location? , json? }
export function decide(pathname, owner, search = "") {
  if (owner || isPublic(pathname)) return null;
  if (pathname.startsWith("/api/")) return { status: 401, json: { error: "login required" } };
  const next = pathname + (search || "");
  return { status: 302, location: `/login?next=${encodeURIComponent(next)}` };
}
