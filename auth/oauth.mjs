// OAuth 2.1 for AgenticWhale's MCP server, ported from Vibing Director's
// skills/mcp-connector/templates/mcp-auth.mjs onto the key-value store.
// One owner: he approves on /oauth/authorize after logging in (password or
// Face ID), the AI gets a 1-hour token and a rotating refresh token.
//
// Stored (only hashes, never a token): oauth:code:<sha> for 5 minutes, used
// once; oauth:grant:<id> per approved AI, listed in oauth:grants.
//
// For AIs that take a fixed header instead of OAuth (Claude Code, Cursor,
// scripts): AW_MCP_KEY, 32+ random characters, sent as "Authorization:
// Bearer <key>". Leave it unset to allow OAuth only.
import crypto from "node:crypto";

export const ACCESS_MS = 60 * 60 * 1000;
export const REFRESH_MS = 90 * 24 * 60 * 60 * 1000;
export const CODE_MS = 5 * 60 * 1000;
export const MAX_GRANTS = 10;
const REUSE_GRACE_MS = 60 * 1000;

export class OAuthError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

const str = (v) => (typeof v === "string" ? v : "");
const sha = (v) => crypto.createHash("sha256").update(String(v)).digest("hex");
const random = () => crypto.randomBytes(32).toString("base64url");
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const sameUrl = (a, b) => str(a).replace(/\/$/, "") === str(b).replace(/\/$/, "");

// A fixed list, not "whatever the client registers": registration is open to everyone.
export const HOSTED = {
  "https://claude.ai/api/mcp/auth_callback": "Claude",
  "https://claude.com/api/mcp/auth_callback": "Claude",
  "https://chatgpt.com/connector_platform_oauth_redirect": "ChatGPT",
};
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/callback$/;
const anyPort = (uri) => str(uri).replace(/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\//, "http://loopback/");

export const ownerKey = (env = process.env) => {
  const k = str(env.AW_MCP_KEY).trim();
  return k.length >= 32 ? k : "";
};

/** @param {{ store: object|null, resource: string, env?: object, now?: () => number }} o */
export function createAuth({ store, resource, env = process.env, now = Date.now, hosted = HOSTED }) {
  const labelOf = (uri) => (Object.hasOwn(hosted, str(uri)) ? hosted[uri] : LOCAL.test(str(uri)) ? "AI di komputer lo" : "");
  const scopeOf = (v) => (v === "write" ? "write" : "read");
  const scopeText = (v) => (v === "write" ? "read write" : "read");
  const checkResource = (v) => { if (v && !sameUrl(v, resource)) throw new OAuthError("invalid_target", "Request ini buat server lain."); };
  const needStore = () => { if (!store) throw new OAuthError("temporarily_unavailable", "AgenticWhale belum punya tempat nyimpen (Upstash Redis). Pakai AW_MCP_KEY dulu, atau sambungin Redis di Vercel.", 503); };
  const grantKey = (id) => `oauth:grant:${id}`;
  const readGrant = async (id) => { const r = await store.get(grantKey(id)); try { return r ? JSON.parse(r) : null; } catch { return null; } };
  const writeGrant = (id, g) => store.set(grantKey(id), JSON.stringify(g), { ex: Math.ceil(REFRESH_MS / 1000) });

  /** Dynamic client registration. Nothing is stored: the redirect addresses live inside the client id. */
  function register(body = {}) {
    const uris = [...new Set(Array.isArray(body?.redirect_uris) ? body.redirect_uris.map(str) : [])];
    if (!uris.length || uris.length > 5 || !uris.every(labelOf)) throw new OAuthError("invalid_redirect_uri", "redirect_uris not allowed");
    return {
      client_id: `c1.${Buffer.from(JSON.stringify(uris)).toString("base64url")}`, redirect_uris: uris,
      client_name: str(body?.client_name).slice(0, 60) || undefined,
      token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"],
    };
  }
  function urisOf(clientId) {
    const m = /^c1\.([A-Za-z0-9_-]{4,1500})$/.exec(str(clientId));
    if (!m) return [];
    try { const list = JSON.parse(Buffer.from(m[1], "base64url").toString()); return Array.isArray(list) ? list.filter(labelOf) : []; } catch { return []; }
  }

  /** Check the query of the consent page before showing anything. */
  function check(q = {}) {
    const redirect = str(q.redirect_uri);
    if (!labelOf(redirect) || !urisOf(q.client_id).some((u) => anyPort(u) === anyPort(redirect))) throw new OAuthError("invalid_request", "App-nya gak dikenal.");
    if (q.response_type !== "code") throw new OAuthError("unsupported_response_type", "Request-nya gak didukung.");
    if (q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(str(q.code_challenge))) throw new OAuthError("invalid_request", "PKCE-nya gak ada.");
    if (str(q.state).length > 2000) throw new OAuthError("invalid_request", "Request-nya kepanjangan.");
    checkResource(q.resource);
    return { redirect, clientId: q.client_id, challenge: q.code_challenge, state: str(q.state), label: labelOf(redirect) };
  }
  const back = (r, params) => { const url = new URL(r.redirect); for (const [k, v] of Object.entries({ ...params, ...(r.state ? { state: r.state } : {}) })) url.searchParams.set(k, v); return { redirect: url.toString() }; };

  /** He pressed "Izinin". Call only after checking the owner's session. */
  async function approve(q, scope) {
    needStore();
    if (scope !== "read" && scope !== "write") throw new OAuthError("invalid_scope", "Pilih izinnya dulu.");
    const r = check(q);
    if ((await list()).length >= MAX_GRANTS) throw new OAuthError("access_denied", "Kebanyakan AI yang nyambung. Putus salah satu dulu di dashboard.");
    const code = random();
    await store.set(`oauth:code:${sha(code)}`, JSON.stringify({ scope, clientId: r.clientId, redirect: r.redirect, challenge: r.challenge, exp: now() + CODE_MS }), { ex: Math.ceil(CODE_MS / 1000) });
    return back(r, { code });
  }
  const deny = (q) => back(check(q), { error: "access_denied" });

  function mint(id) {
    const access = random(), refresh = random();
    return {
      stored: { access: sha(access), accessExp: now() + ACCESS_MS, refresh: sha(refresh), refreshExp: now() + REFRESH_MS },
      sent: { access_token: `at.${id}.${access}`, token_type: "Bearer", expires_in: ACCESS_MS / 1000, refresh_token: `rt.${id}.${refresh}` },
    };
  }
  const parse = (token, kind) => { const m = new RegExp(`^${kind}\\.([A-Za-z0-9]{16,40})\\.([A-Za-z0-9_-]{43})$`).exec(str(token)); return m ? { id: m[1], secret: m[2] } : null; };

  async function token(body = {}) {
    needStore();
    checkResource(body.resource);
    let out;
    if (body.grant_type === "authorization_code") out = await fromCode(body);
    else if (body.grant_type === "refresh_token") out = await fromRefresh(body);
    else throw new OAuthError("unsupported_grant_type", "Unsupported grant_type");
    if (!out) throw new OAuthError("invalid_grant", "Not valid any more");
    return out;
  }
  async function fromCode(body) {
    // GETDEL: one code, one try. A wrong verifier burns it.
    const raw = await store.getdel(`oauth:code:${sha(str(body.code))}`);
    if (!raw) return null;
    let c;
    try { c = JSON.parse(raw); } catch { return null; }
    const verifier = str(body.code_verifier);
    const proof = /^[A-Za-z0-9._~-]{43,128}$/.test(verifier) && same(crypto.createHash("sha256").update(verifier).digest("base64url"), c.challenge);
    if (!proof || c.exp < now() || body.client_id !== c.clientId || body.redirect_uri !== c.redirect) return null;
    const id = crypto.randomBytes(12).toString("hex");
    const m = mint(id);
    await writeGrant(id, { scope: scopeOf(c.scope), clientId: c.clientId, label: labelOf(c.redirect), createdAt: now(), usedAt: now(), ...m.stored });
    await store.sadd("oauth:grants", id);
    return { ...m.sent, scope: scopeText(c.scope) };
  }
  async function fromRefresh(body) {
    const p = parse(body.refresh_token, "rt");
    if (!p) return null;
    const g = await readGrant(p.id);
    if (!g) return null;
    const hash = sha(p.secret);
    if (g.refreshExp < now() || (body.client_id && body.client_id !== g.clientId)) return null;
    if (!same(hash, g.refresh)) {
      // A replaced token used again: somebody copied it. Two requests at the same moment are fine.
      if (g.prevRefresh && same(hash, g.prevRefresh) && now() - (g.rotatedAt || 0) > REUSE_GRACE_MS) await revoke(p.id);
      return null;
    }
    const m = mint(p.id);
    await writeGrant(p.id, { ...g, ...m.stored, prevRefresh: g.refresh, rotatedAt: now(), usedAt: now() });
    return { ...m.sent, scope: scopeText(g.scope) };
  }

  /** Authorization header -> { uid, scope, id, label } or null. Reads the grant every time, so revoking works at once. */
  async function authenticate(header) {
    const bearer = /^Bearer (.+)$/i.exec(str(header))?.[1]?.trim() || "";
    if (!bearer) return null;
    const key = ownerKey(env);
    if (key && !bearer.startsWith("at.") && same(bearer, key)) return { uid: "owner", scope: "write", id: "owner-key", label: "Kunci pemilik" };
    if (!store) return null;
    const p = parse(bearer, "at");
    if (!p) return null;
    const g = await readGrant(p.id);
    if (!g || g.accessExp < now() || !same(sha(p.secret), g.access)) return null;
    if (now() - (g.usedAt || 0) > 5 * 60 * 1000) await writeGrant(p.id, { ...g, usedAt: now() }).catch(() => { /* only a "last used" label */ });
    return { uid: "owner", scope: scopeOf(g.scope), id: p.id, label: g.label || "AI" };
  }

  async function list() {
    if (!store) return [];
    const live = [];
    for (const id of await store.smembers("oauth:grants")) {
      const g = await readGrant(id);
      if (!g || g.refreshExp < now()) { await store.srem("oauth:grants", id); continue; }
      live.push({ id, label: g.label || "AI", scope: scopeOf(g.scope), createdAt: g.createdAt || 0, usedAt: g.usedAt || 0 });
    }
    return live.sort((a, b) => b.usedAt - a.usedAt);
  }
  async function revoke(id) {
    if (!store || !/^[A-Za-z0-9]{16,40}$/.test(str(id))) return false;
    const existed = Boolean(await store.del(grantKey(id)));
    await store.srem("oauth:grants", id);
    return existed;
  }

  return { register, check, approve, deny, token, authenticate, list, revoke };
}
