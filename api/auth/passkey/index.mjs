// POST /api/auth/passkey?step=...   Face ID sign-in (auth/passkey.mjs)
//   register-options, register   owner only (signed in with the password)
//   login-options, login         public, need this device's sealed passkey
//   forget                       owner only, removes the passkey from this device
import { sessionSecret, isOwner, sameOrigin, createToken, sessionCookie } from "../../../auth/session.mjs";
import { registrationOptions, register, authenticationOptions, authenticate, storedPasskey, clearPasskey } from "../../../auth/passkey.mjs";
import { take } from "../../../gateway/limit.mjs";

const json = (status, body, cookies = []) => {
  const h = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(JSON.stringify(body), { status, headers: h });
};

export async function POST(request) {
  if (!sameOrigin(request)) return json(403, { error: "forbidden" });
  const secret = sessionSecret();
  if (!secret) return json(503, { error: "not set up" });
  const step = new URL(request.url).searchParams.get("step") || "";
  const raw = await request.text();
  if (raw.length > 20000) return json(413, { error: "too large" });
  let body = {};
  if (raw) { try { body = JSON.parse(raw); } catch { return json(400, { error: "invalid JSON" }); } }

  if (step === "register-options" || step === "register" || step === "forget") {
    if (!(await isOwner(request))) return json(401, { error: "login required" });
    if (step === "forget") return json(200, { ok: true }, [clearPasskey()]);
    if (step === "register-options") {
      const r = await registrationOptions(secret, request, { existing: await storedPasskey(secret, request) });
      return json(200, r.options, [r.setCookie]);
    }
    const r = await register(secret, request, body);
    if (!r.ok) return json(400, { error: r.error });
    console.log(JSON.stringify({ at: "agenticwhale.auth", result: "passkey added" }));
    return json(200, { ok: true }, r.setCookies);
  }

  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 64) || "unknown";
  if (step === "login-options") {
    if (!take(`pk-opt:${ip}`, 30, 15 * 60_000)) return json(429, { error: "too many" });
    const r = await authenticationOptions(secret, request);
    if (!r) return json(404, { error: "no passkey on this device" });
    return json(200, r.options, [r.setCookie]);
  }
  if (step === "login") {
    if (!take(`pk-login:${ip}`, 10, 15 * 60_000)) return json(429, { error: "too many" });
    const r = await authenticate(secret, request, body);
    if (!r.ok) {
      console.log(JSON.stringify({ at: "agenticwhale.auth", result: "passkey refused", why: r.error }));
      return json(401, { error: "Face ID gak cocok. Masuk pakai password." });
    }
    console.log(JSON.stringify({ at: "agenticwhale.auth", result: "login", with: "passkey" }));
    return json(200, { ok: true }, [sessionCookie(await createToken(secret))]);
  }
  return json(404, { error: "unknown step" });
}
