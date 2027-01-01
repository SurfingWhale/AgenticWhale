// Face ID passkeys end to end, with a software authenticator standing in
// for the phone: register while signed in, sign in with it, and the ways it
// must refuse. Also the password cleaning.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as wc, createHash } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { createToken, passwordMatches, cleanPassword, adminPassword } from "../auth/session.mjs";
import { reset } from "../gateway/limit.mjs";

const SECRET = "s".repeat(40);
process.env.AW_SESSION_SECRET = SECRET;
process.env.AW_ADMIN_PASSWORD = "correct horse battery";
const { POST } = await import("../api/auth/passkey/index.mjs");
const { default: middleware } = await import("../middleware.js");

const ORIGIN = "https://aw.test";
const b64u = (b) => Buffer.from(b).toString("base64url");
const sha = (b) => createHash("sha256").update(b).digest();

// A cookie jar that follows Set-Cookie like a browser.
function jar() {
  const c = new Map();
  return {
    take(res) { for (const v of res.headers.getSetCookie()) { const [kv, ...attrs] = v.split(";"); const [k, ...rest] = kv.split("="); const val = rest.join("="); if (attrs.some((a) => a.trim() === "Max-Age=0")) c.delete(k.trim()); else c.set(k.trim(), val); } },
    header() { return [...c].map(([k, v]) => `${k}=${v}`).join("; "); },
    has(k) { return c.has(k); }, set(k, v) { c.set(k, v); }, del(k) { c.delete(k); },
  };
}
const call = (j, step, body, { origin = ORIGIN } = {}) => POST(new Request(`${ORIGIN}/api/auth/passkey?step=${step}`, {
  method: "POST", body: body ? JSON.stringify(body) : "",
  headers: { origin, cookie: j.header(), "content-type": "application/json", "x-forwarded-for": "5.5.5.5" },
}));

// The phone: a P-256 key in software.
async function phone() {
  const keys = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await wc.subtle.exportKey("jwk", keys.publicKey);
  const credId = wc.getRandomValues(new Uint8Array(16));
  const rpHash = sha("aw.test");
  const cose = isoCBOR.encode(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]));
  const der = (raw) => { // WebCrypto gives r||s; WebAuthn wants DER
    const int = (b) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; b = b.subarray(i); return b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b; };
    const r = int(Buffer.from(raw.subarray(0, 32))), s = int(Buffer.from(raw.subarray(32)));
    return Buffer.concat([Buffer.from([0x30, r.length + s.length + 4, 0x02, r.length]), r, Buffer.from([0x02, s.length]), s]);
  };
  return {
    id: b64u(credId),
    async create(o, { origin = ORIGIN } = {}) {
      const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: o.challenge, origin }));
      const authData = Buffer.concat([rpHash, Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), Buffer.from([0, credId.length]), credId, cose]);
      const attestationObject = isoCBOR.encode(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]));
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ["internal"] } };
    },
    async get(o, { uv = true, origin = ORIGIN } = {}) {
      const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: o.challenge, origin }));
      const authData = Buffer.concat([rpHash, Buffer.from([uv ? 0x05 : 0x01]), Buffer.alloc(4)]);
      const sig = new Uint8Array(await wc.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, Buffer.concat([authData, sha(clientDataJSON)])));
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authData), signature: b64u(der(sig)) } };
    },
  };
}

test("password: spaces, line breaks and quotes around it don't count", async () => {
  assert.equal(cleanPassword('  "rahasia-paus-123"\n'), "rahasia-paus-123");
  assert.equal(adminPassword({ AW_ADMIN_PASSWORD: "rahasia-paus-123\n" }), "rahasia-paus-123");
  assert.equal(await passwordMatches("rahasia-paus-123 ", "rahasia-paus-123", SECRET), true, "trailing space from autofill");
  assert.equal(await passwordMatches("Rahasia-paus-123", "rahasia-paus-123", SECRET), false, "case still counts");
  assert.equal(await passwordMatches("rahasia paus 123", "rahasia-paus-123", SECRET), false);
});

test("Face ID: add while signed in, then sign in with it", async () => {
  reset();
  const j = jar(), p = await phone();
  j.set("aw_session", await createToken(SECRET));

  let r = await call(j, "login-options");
  assert.equal(r.status, 404, "no passkey on this device yet");

  r = await call(j, "register-options"); j.take(r);
  assert.equal(r.status, 200);
  const ro = await r.json();
  assert.equal(ro.rp.id, "aw.test");
  assert.equal(ro.authenticatorSelection.userVerification, "required");
  r = await call(j, "register", await p.create(ro)); j.take(r);
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.ok(j.has("aw_pk"), "sealed passkey kept on the device");

  j.del("aw_session"); // signed out
  r = await call(j, "login-options"); j.take(r);
  assert.equal(r.status, 200);
  const ao = await r.json();
  assert.deepEqual(ao.allowCredentials.map((c) => c.id), [p.id]);
  r = await call(j, "login", await p.get(ao)); j.take(r);
  assert.equal(r.status, 200);
  assert.ok(j.has("aw_session"), "session cookie set");
  assert.equal(await middleware(new Request(`${ORIGIN}/library`, { headers: { cookie: j.header() } })), undefined, "owner passes the gate");
});

test("Face ID refuses: not signed in, replayed challenge, no Face ID, forged passkey, other site", async () => {
  reset();
  const j = jar(), p = await phone();
  assert.equal((await call(j, "register-options")).status, 401, "adding needs the password session");

  j.set("aw_session", await createToken(SECRET));
  let r = await call(j, "register-options"); j.take(r);
  r = await call(j, "register", await p.create(await r.json())); j.take(r);
  j.del("aw_session");

  // Face ID skipped (user not verified)
  r = await call(j, "login-options"); j.take(r); let ao = await r.json();
  assert.equal((await call(j, "login", await p.get(ao, { uv: false }))).status, 401);

  // signed by the right key but for another origin
  r = await call(j, "login-options"); j.take(r); ao = await r.json();
  assert.equal((await call(j, "login", await p.get(ao, { origin: "https://evil.test" }))).status, 401);

  // a challenge the server never gave
  r = await call(j, "login-options"); j.take(r);
  assert.equal((await call(j, "login", await p.get({ challenge: b64u(Buffer.from("made-up-challenge-000000")) }))).status, 401);

  // another phone's key with this device's sealed passkey
  const other = await phone();
  r = await call(j, "login-options"); j.take(r); ao = await r.json();
  const fake = await other.get(ao); fake.id = p.id; fake.rawId = p.id;
  assert.equal((await call(j, "login", fake)).status, 401, "signature from another key");

  // tampered sealed passkey cookie
  const j2 = jar(); j2.set("aw_pk", "eyJpZCI6IngifQ.AAAA");
  assert.equal((await call(j2, "login-options")).status, 404);

  // cross-site request
  assert.equal((await call(j, "login-options", null, { origin: "https://evil.test" })).status, 403);
  assert.ok(!j.has("aw_session"));
});
