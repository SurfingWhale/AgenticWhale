// POST /api/auth/login  (form or JSON: { password, next })
// Sets the owner's session cookie. Five wrong tries per address per 15
// minutes, then 429. Answers with a redirect for the HTML form.
import { adminPassword, sessionSecret, passwordMatches, createToken, sessionCookie, sameOrigin, safeNext } from "../../auth/session.mjs";
import { take } from "../../gateway/limit.mjs";

const back = (where, extra = {}) => new Response(null, { status: 303, headers: { Location: where, "Cache-Control": "no-store", ...extra } });

export async function POST(request) {
  if (!sameOrigin(request)) return new Response("forbidden", { status: 403 });
  const raw = await request.text();
  if (raw.length > 2000) return new Response("too large", { status: 413 });

  let password = "", next = "/";
  if ((request.headers.get("content-type") || "").includes("application/json")) {
    try { ({ password = "", next = "/" } = JSON.parse(raw)); } catch { /* empty */ }
  } else {
    const f = new URLSearchParams(raw);
    password = f.get("password") || ""; next = f.get("next") || "/";
  }
  next = safeNext(next);
  const q = (e) => `/login?e=${e}&next=${encodeURIComponent(next)}`;

  const secret = sessionSecret(), expected = adminPassword();
  if (!secret || !expected) return back(q("setup"));

  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 64) || "unknown";
  if (!take(`login:${ip}`, 5, 15 * 60_000)) return back(q("wait"));

  if (!(await passwordMatches(password, expected, secret))) {
    console.log(JSON.stringify({ at: "agenticwhale.auth", result: "wrong password" }));
    return back(q("wrong"));
  }
  console.log(JSON.stringify({ at: "agenticwhale.auth", result: "login" }));
  return back(next, { "Set-Cookie": sessionCookie(await createToken(secret)) });
}

export function GET() { return back("/login"); }
