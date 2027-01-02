// A small key-value store for the navigator: goals, the progress log and the
// AI grants. Private by design, because this repository is public: nothing
// the owner says about his goals is committed here.
//
//   Upstash Redis (free tier, Vercel → Storage → Upstash for Redis → Connect)
//     KV_REST_API_URL + KV_REST_API_TOKEN            (names Vercel sets)
//     or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
//   AW_STORE=memory   in-process map, for tests and a local preview only
//
// No store set: getStore() returns null and every caller says what is missing
// instead of failing.

const PREFIX = "aw:";

// Vercel may add a prefix of the owner's choosing (STORAGE_KV_REST_API_URL,
// AW_UPSTASH_REDIS_REST_URL, ...), or give only a redis:// address. All work.
const pair = (env, urlRe) => {
  for (const k of Object.keys(env).sort()) {
    const m = urlRe.exec(k);
    if (!m) continue;
    const token = env[k.replace(/URL$/, "TOKEN")];
    const url = String(env[k] || "").trim();
    if (/^https:\/\//.test(url) && token) return { url, token: String(token).trim(), from: k };
  }
  return null;
};
export function storeConfig(env = process.env) {
  if (env.AW_STORE === "memory") return { kind: "memory" };
  let c = pair(env, /(^|_)KV_REST_API_URL$/) || pair(env, /(^|_)UPSTASH_REDIS_REST_URL$/);
  if (!c) {
    // rediss://default:<token>@<name>.upstash.io:6379 -> REST https://<name>.upstash.io
    for (const k of Object.keys(env).sort().filter((k) => /(^|_)(REDIS_URL|KV_URL)$/.test(k))) {
      try {
        const u = new URL(String(env[k]).trim());
        if (/^rediss?:$/.test(u.protocol) && u.hostname.endsWith(".upstash.io") && u.password) { c = { url: `https://${u.hostname}`, token: decodeURIComponent(u.password), from: k }; break; }
      } catch { /* not a URL */ }
    }
  }
  return c ? { kind: "redis", url: c.url.replace(/\/$/, ""), token: c.token, from: c.from } : null;
}

// Names only, never values: which Redis-looking variables this deployment sees.
export const storeEnvNames = (env = process.env) => Object.keys(env).filter((k) => /REDIS|(^|_)KV_/.test(k)).sort();

// --- Upstash REST: POST the command as a JSON array, get { result } back.
function redisStore({ url, token }, fetchImpl = fetch) {
  async function cmd(...args) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args.map(String)),
      signal: AbortSignal.timeout(5000),
    });
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || body?.error) throw new Error(`store ${res.status}${body?.error ? `: ${String(body.error).slice(0, 80)}` : ""}`);
    return body?.result ?? null;
  }
  return {
    kind: "redis",
    get: (k) => cmd("GET", PREFIX + k),
    set: (k, v, { ex, nx } = {}) => cmd("SET", PREFIX + k, v, ...(ex ? ["EX", ex] : []), ...(nx ? ["NX"] : [])).then((r) => r === "OK"),
    del: (k) => cmd("DEL", PREFIX + k),
    getdel: (k) => cmd("GETDEL", PREFIX + k),
    incr: (k) => cmd("INCR", PREFIX + k).then(Number),
    lpush: (k, v) => cmd("LPUSH", PREFIX + k, v),
    lrange: (k, a, b) => cmd("LRANGE", PREFIX + k, a, b).then((r) => r || []),
    ltrim: (k, a, b) => cmd("LTRIM", PREFIX + k, a, b),
    sadd: (k, v) => cmd("SADD", PREFIX + k, v),
    srem: (k, v) => cmd("SREM", PREFIX + k, v),
    smembers: (k) => cmd("SMEMBERS", PREFIX + k).then((r) => r || []),
  };
}

// --- Memory: same behaviour, one process. Expiry is checked on read.
function memoryStore(now = () => Date.now()) {
  const m = new Map();
  const live = (k) => {
    const e = m.get(k);
    if (e && e.exp && e.exp <= now()) { m.delete(k); return undefined; }
    return e;
  };
  return {
    kind: "memory",
    async get(k) { const e = live(k); return e && typeof e.v === "string" ? e.v : null; },
    async set(k, v, { ex, nx } = {}) { if (nx && live(k)) return false; m.set(k, { v: String(v), exp: ex ? now() + ex * 1000 : 0 }); return true; },
    async del(k) { return m.delete(k) ? 1 : 0; },
    async getdel(k) { const e = live(k); m.delete(k); return e && typeof e.v === "string" ? e.v : null; },
    async incr(k) { const n = Number(live(k)?.v || 0) + 1; m.set(k, { v: String(n), exp: 0 }); return n; },
    async lpush(k, v) { const e = live(k); const l = Array.isArray(e?.v) ? e.v : []; l.unshift(String(v)); m.set(k, { v: l, exp: 0 }); return l.length; },
    async lrange(k, a, b) { const l = Array.isArray(live(k)?.v) ? live(k).v : []; return l.slice(a, b < 0 ? l.length + b + 1 : b + 1); },
    async ltrim(k, a, b) { const e = live(k); if (Array.isArray(e?.v)) e.v = e.v.slice(a, b < 0 ? e.v.length + b + 1 : b + 1); return "OK"; },
    async sadd(k, v) { const e = live(k); const s = e?.v instanceof Set ? e.v : new Set(); s.add(String(v)); m.set(k, { v: s, exp: 0 }); return 1; },
    async srem(k, v) { const e = live(k); return e?.v instanceof Set && e.v.delete(String(v)) ? 1 : 0; },
    async smembers(k) { const e = live(k); return e?.v instanceof Set ? [...e.v] : []; },
    _clear() { m.clear(); },
  };
}

let memory = null;
export function getStore(env = process.env, { fetchImpl } = {}) {
  const c = storeConfig(env);
  if (!c) return null;
  if (c.kind === "memory") return (memory ||= memoryStore());
  return redisStore(c, fetchImpl);
}
export function resetMemoryStore() { memory = null; }
export { memoryStore, redisStore };
