// Face ID / Touch ID sign-in with a passkey (WebAuthn), owner only, with no
// database. How it stays safe without one:
//
// - A passkey can only be added while already signed in with the password.
// - After Face ID registers it, the server seals the passkey's public key
//   with AW_SESSION_SECRET and keeps it on that device in an HttpOnly cookie
//   (aw_pk, about a year). Nobody can forge that cookie without the secret,
//   and the private key never leaves the phone's secure chip.
// - Signing in: the server sends a one-time challenge (sealed in a 5-minute
//   cookie), Face ID signs it, and the server checks the signature against
//   the sealed public key. Then the normal session cookie is set.
// - Clearing the browser's data, or changing AW_SESSION_SECRET, removes the
//   passkey: sign in with the password and add it again.
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { seal, unseal, readCookie } from "./session.mjs";

export const PK_COOKIE = "aw_pk";
export const CH_COOKIE = "aw_pkc";
const PK_MAX_AGE = 400 * 24 * 60 * 60;
const CH_MAX_AGE = 5 * 60;
const RP_NAME = "AgenticWhale";

const b64u = (bytes) => Buffer.from(bytes).toString("base64url");
const unb64u = (s) => new Uint8Array(Buffer.from(String(s || ""), "base64url"));

export function relyingParty(request, env = process.env) {
  const url = new URL(request.url);
  const rpID = env.AW_RP_ID || url.hostname;
  const origin = env.AW_ORIGIN || `${url.protocol}//${url.host}`;
  return { rpID, origin };
}

const cookie = (name, value, maxAge) => `${name}=${value}; Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const challengeCookie = (v) => cookie(CH_COOKIE, v, CH_MAX_AGE);
export const clearChallenge = () => cookie(CH_COOKIE, "", 0);
export const passkeyCookie = (v) => cookie(PK_COOKIE, v, PK_MAX_AGE);
export const clearPasskey = () => cookie(PK_COOKIE, "", 0);

async function takeChallenge(secret, request, kind, now) {
  const c = await unseal(secret, "pk-challenge", readCookie(request, CH_COOKIE), now);
  return c?.kind === kind ? c.challenge : null;
}

// Signed in with the password: options for Face ID to create a passkey.
export async function registrationOptions(secret, request, { now = Date.now(), existing } = {}) {
  const { rpID } = relyingParty(request);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID,
    userName: "owner", userDisplayName: "Owner AgenticWhale",
    userID: new TextEncoder().encode("agenticwhale-owner"),
    attestationType: "none",
    excludeCredentials: existing ? [{ id: existing.id }] : [],
    // No attachment limit: on an iPhone this is Face ID; a Mac without Touch
    // ID can still use the phone. Face ID/PIN (user verification) is required.
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    supportedAlgorithmIDs: [-7, -257],
  });
  const sealed = await seal(secret, "pk-challenge", { kind: "reg", challenge: options.challenge, exp: Math.floor(now / 1000) + CH_MAX_AGE });
  return { options, setCookie: challengeCookie(sealed) };
}

export async function register(secret, request, response, { now = Date.now() } = {}) {
  const expectedChallenge = await takeChallenge(secret, request, "reg", now);
  if (!expectedChallenge) return { ok: false, error: "challenge expired" };
  const { rpID, origin } = relyingParty(request);
  let v;
  try {
    v = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
  if (!v.verified || !v.registrationInfo) return { ok: false, error: "not verified" };
  const c = v.registrationInfo.credential;
  const ticket = await seal(secret, "pk", { id: c.id, pk: b64u(c.publicKey), tr: c.transports || [], at: Math.floor(now / 1000) });
  return { ok: true, setCookies: [passkeyCookie(ticket), clearChallenge()] };
}

export async function storedPasskey(secret, request) {
  const t = await unseal(secret, "pk", readCookie(request, PK_COOKIE));
  return t?.id && t?.pk ? t : null;
}

// On the login page: is there a passkey on this device, and its challenge.
export async function authenticationOptions(secret, request, { now = Date.now() } = {}) {
  const pk = await storedPasskey(secret, request);
  if (!pk) return null;
  const { rpID } = relyingParty(request);
  const options = await generateAuthenticationOptions({
    rpID, userVerification: "required",
    allowCredentials: [{ id: pk.id, transports: pk.tr }],
  });
  const sealed = await seal(secret, "pk-challenge", { kind: "auth", challenge: options.challenge, exp: Math.floor(now / 1000) + CH_MAX_AGE });
  return { options, setCookie: challengeCookie(sealed) };
}

export async function authenticate(secret, request, response, { now = Date.now() } = {}) {
  const pk = await storedPasskey(secret, request);
  if (!pk) return { ok: false, error: "no passkey on this device" };
  const expectedChallenge = await takeChallenge(secret, request, "auth", now);
  if (!expectedChallenge) return { ok: false, error: "challenge expired" };
  if (response?.id !== pk.id) return { ok: false, error: "unknown passkey" };
  const { rpID, origin } = relyingParty(request);
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      // Passkeys synced by Apple always report counter 0, and there is no
      // database to remember it, so the counter is not checked.
      credential: { id: pk.id, publicKey: unb64u(pk.pk), counter: 0, transports: pk.tr },
    });
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
  return v.verified ? { ok: true } : { ok: false, error: "not verified" };
}
