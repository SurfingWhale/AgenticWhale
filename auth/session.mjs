// The owner's session: one signed cookie, checked by the middleware on every
// page and by each private API route again (defence in depth).
//
// Token = base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload)).
// Uses Web Crypto only, so the same file runs in the Edge middleware, in
// Node functions and in tests.
//
// Secrets (Vercel env, never in code):
//   AW_ADMIN_PASSWORD   the owner's password, 12+ characters
//   AW_SESSION_SECRET   random, 32+ characters, signs the cookie
// Missing or too short: nobody can log in (fails closed).

export const COOKIE = "aw_session";
export const MAX_AGE_S = 7 * 24 * 60 * 60;

const enc = new TextEncoder();

const b64url = (bytes) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

export const sessionSecret = (env = process.env) => {
  const s = env.AW_SESSION_SECRET || "";
  return s.length >= 32 ? s : "";
};
// Spaces, line breaks or quotes around a pasted value are not part of the
// password (Vercel keeps whatever was pasted). Same cleaning on what is typed.
export const cleanPassword = (v) => {
  let s = typeof v === "string" ? v.normalize("NFC").trim() : "";
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) s = s.slice(1, -1).trim();
  return s;
};
export const adminPassword = (env = process.env) => {
  const p = cleanPassword(env.AW_ADMIN_PASSWORD);
  return p.length >= 12 ? p : "";
};
export const configured = (env = process.env) => Boolean(sessionSecret(env) && adminPassword(env));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

// Constant-time compare of two byte arrays.
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export async function createToken(secret, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const payload = b64url(enc.encode(JSON.stringify({ sub: "owner", iat, exp: iat + MAX_AGE_S })));
  return `${payload}.${b64url(await hmac(secret, payload))}`;
}

export async function verifyToken(secret, token, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 512) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  let got;
  try { got = fromB64url(sig); } catch { return null; }
  if (!same(got, await hmac(secret, payload))) return null;
  let data;
  try { data = JSON.parse(new TextDecoder().decode(fromB64url(payload))); } catch { return null; }
  if (data?.sub !== "owner" || !Number.isInteger(data.exp) || data.exp <= Math.floor(now / 1000)) return null;
  return data;
}

// Password check: compare HMACs of both values, so the time taken does not
// depend on how much of the password is right.
export async function passwordMatches(given, expected, secret) {
  if (typeof given !== "string" || given.length > 256) return false;
  given = cleanPassword(given);
  if (!expected || !secret || !given) return false;
  return same(await hmac(secret, `pw:${given}`), await hmac(secret, `pw:${expected}`));
}

// A small signed envelope for data the server hands to the browser and
// wants back unchanged (passkey challenge, the registered passkey).
// purpose keeps one kind from being used as another.
export async function seal(secret, purpose, data) {
  const payload = b64url(enc.encode(JSON.stringify(data)));
  return `${payload}.${b64url(await hmac(secret, `${purpose}:${payload}`))}`;
}
export async function unseal(secret, purpose, token, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 4096) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  let got;
  try { got = fromB64url(sig); } catch { return null; }
  if (!same(got, await hmac(secret, `${purpose}:${payload}`))) return null;
  let data;
  try { data = JSON.parse(new TextDecoder().decode(fromB64url(payload))); } catch { return null; }
  if (data?.exp && data.exp <= Math.floor(now / 1000)) return null;
  return data;
}

export function readCookie(request, name = COOKIE) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export const sessionCookie = (token) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE_S}`;
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function isOwner(request, env = process.env) {
  return Boolean(await verifyToken(sessionSecret(env), readCookie(request)));
}

// A POST that changes the session must come from this site's own pages.
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}

// Where to go after login: a path on this site only.
export function safeNext(value) {
  const v = typeof value === "string" ? value : "";
  return /^\/(?![\/\\])[^\s]*$/.test(v) && v.length < 2048 && !v.startsWith("/api/") ? v : "/";
}
