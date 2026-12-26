// Owner login, the middleware gate, and the private status route.
import test from "node:test";
import assert from "node:assert/strict";
import { createToken, verifyToken, passwordMatches, safeNext, readCookie } from "../auth/session.mjs";
import { decide, isPublic } from "../auth/gate.mjs";
import { reset } from "../gateway/limit.mjs";

const SECRET = "s".repeat(40);
const PASSWORD = "correct horse battery";
process.env.AW_SESSION_SECRET = SECRET;
process.env.AW_ADMIN_PASSWORD = PASSWORD;

const { POST: login } = await import("../api/auth/login.mjs");
const { POST: logout } = await import("../api/auth/logout.mjs");
const { GET: status } = await import("../api/status.mjs");
const { default: middleware } = await import("../middleware.js");

const form = (body, headers = {}) => new Request("https://aw.test/api/auth/login", {
  method: "POST", body: new URLSearchParams(body).toString(),
  headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://aw.test", "x-forwarded-for": "1.2.3.4", ...headers },
});
const cookieFrom = (res) => (res.headers.get("set-cookie") || "").split(";")[0];

test("a token works, then expires, and a changed one is refused", async () => {
  const t = await createToken(SECRET, Date.UTC(2026, 0, 1));
  assert.ok(await verifyToken(SECRET, t, Date.UTC(2026, 0, 2)));
  assert.equal(await verifyToken(SECRET, t, Date.UTC(2026, 0, 9)), null, "expired after 7 days");
  assert.equal(await verifyToken("x".repeat(40), t, Date.UTC(2026, 0, 2)), null, "other secret");
  const [p, s] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "owner", iat: 1, exp: 9e9 })).toString("base64url");
  assert.equal(await verifyToken(SECRET, `${forged}.${s}`), null, "payload swapped");
  assert.equal(await verifyToken(SECRET, `${p}.${s}.x`), null);
  assert.equal(await verifyToken("", t), null, "no secret, no session");
});

test("password compare and next paths", async () => {
  assert.equal(await passwordMatches(PASSWORD, PASSWORD, SECRET), true);
  assert.equal(await passwordMatches("correct horse batter", PASSWORD, SECRET), false);
  assert.equal(await passwordMatches("", PASSWORD, SECRET), false);
  assert.equal(safeNext("/03_ARCHITECTURE/LEAD_ROUTING"), "/03_ARCHITECTURE/LEAD_ROUTING");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "/api/status", "", "javascript:alert(1)"]) assert.equal(safeNext(bad), "/", bad);
  assert.equal(readCookie(new Request("https://x", { headers: { cookie: "a=1; aw_session=abc.def" } })), "abc.def");
});

test("the gate: public list is short, everything else needs the owner", () => {
  for (const p of ["/login", "/api/leads", "/sw.js", "/icons/icon-192.png", "/api/auth/login"]) assert.equal(decide(p, false), null, p);
  assert.deepEqual(decide("/", false), { status: 302, location: "/login?next=%2F" });
  assert.equal(decide("/library", false).status, 302);
  assert.equal(decide("/api/status", false).status, 401);
  assert.equal(decide("/assets/app.js", false).status, 302, "app code is private too");
  assert.equal(decide("/api/status", true), null);
  assert.equal(isPublic("/login/../library"), false);
});

test("login: wrong password, right password, other origin, too many tries", async () => {
  reset();
  let res = await login(form({ password: "nope", next: "/library" }));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/login?e=wrong&next=%2Flibrary");
  assert.equal(res.headers.get("set-cookie"), null);

  res = await login(form({ password: PASSWORD, next: "//evil.com" }));
  assert.equal(res.headers.get("location"), "/", "never leaves the site");
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /^aw_session=[^;]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800$/);

  res = await login(form({ password: PASSWORD }, { origin: "https://evil.com" }));
  assert.equal(res.status, 403, "cross-site login refused");

  reset();
  for (let i = 0; i < 5; i++) await login(form({ password: "nope" }, { "x-forwarded-for": "9.9.9.9" }));
  res = await login(form({ password: PASSWORD }, { "x-forwarded-for": "9.9.9.9" }));
  assert.match(res.headers.get("location"), /e=wait/, "sixth try in 15 min waits, even with the right password");
});

test("login fails closed when the secrets are not set", async () => {
  reset();
  const keep = process.env.AW_SESSION_SECRET;
  process.env.AW_SESSION_SECRET = "short";
  const res = await login(form({ password: PASSWORD }));
  assert.match(res.headers.get("location"), /e=setup/);
  assert.equal(res.headers.get("set-cookie"), null);
  process.env.AW_SESSION_SECRET = keep;
});

test("middleware and /api/status with and without a session", async () => {
  reset();
  const anon = await middleware(new Request("https://aw.test/library?x=1"));
  assert.equal(anon.status, 302);
  assert.equal(anon.headers.get("location"), "/login?next=%2Flibrary%3Fx%3D1");
  assert.equal(await middleware(new Request("https://aw.test/login")), undefined);

  const res = await login(form({ password: PASSWORD }));
  const cookie = cookieFrom(res);
  assert.equal(await middleware(new Request("https://aw.test/library", { headers: { cookie } })), undefined, "owner passes");

  assert.equal((await status(new Request("https://aw.test/api/status"))).status, 401, "status checks the session itself too");
  const fake = async (url) => ({ status: url.includes("craftleadtree") ? 503 : 200 });
  const ok = await status(new Request("https://aw.test/api/status", { headers: { cookie } }), { fetchImpl: fake });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.apps.find((a) => a.id === "salespal").health.state, "up");
  assert.equal(body.apps.find((a) => a.id === "craftleadtree").health.state, "down");
  assert.equal(body.apps.find((a) => a.id === "vibing-director").health.state, "n/a");
  assert.ok(body.gateway.sites.every((s) => typeof s.set === "boolean" && s.env.startsWith("AW_SITE_SECRET_")));
  assert.ok(!JSON.stringify(body).includes(SECRET), "never sends a secret");

  const out = await logout(new Request("https://aw.test/api/auth/logout", { method: "POST", headers: { origin: "https://aw.test", cookie } }));
  assert.match(out.headers.get("set-cookie"), /Max-Age=0/);
});
