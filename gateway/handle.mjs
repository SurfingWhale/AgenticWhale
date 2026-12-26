// POST /api/leads — the door every site's lead comes through.
//
// A site's own server sends { kind: "lead", id, lead } signed with that
// site's secret. Here it is checked (who sent it, when, the shape, spam, how
// often), then passed on, signed again, to the app the route names. Nothing is
// stored here: the receiving app keeps the lead, AgenticWhale only decides
// where it goes and refuses what should not arrive.
import { validateLead, looksLikeSpam, SITES } from "./lead-v1.mjs";
import { sign, verify } from "./sign.mjs";
import { take } from "./limit.mjs";
import { ROUTES, siteSecret, siteSecretName } from "./routes.mjs";

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

const log = (fields) => console.log(JSON.stringify({ at: "agenticwhale.leads", ...fields }));

// Public GET: only says the door exists. Which sites and routes are set up
// is for the owner, in /api/status.
export async function status() {
  return json(200, { endpoint: "POST /api/leads" });
}

export function gatewayStatus() {
  return {
    endpoint: "POST /api/leads",
    // Which sites can send today, never the secrets themselves.
    sites: SITES.map((s) => ({ site: s, env: siteSecretName(s), set: Boolean(siteSecret(s)) })),
    routes: Object.entries(ROUTES).map(([kind, r]) => ({ kind, app: r.app, env: r.secretName, set: Boolean(r.secret()) })),
  };
}

export async function handle(request, { fetchImpl = fetch } = {}) {
  // Refuse a big body before reading it, when the sender says its size.
  if (Number(request.headers.get("content-length") || 0) > 8000) return json(413, { error: "too large" });
  const raw = await request.text();
  if (raw.length > 8000) return json(413, { error: "too large" });
  const site = request.headers.get("x-aw-site") || "";
  if (!SITES.includes(site)) return json(401, { error: "unknown site" });
  const bad = verify(siteSecret(site), raw, request.headers.get("x-aw-timestamp"), request.headers.get("x-aw-signature"));
  if (bad === "not configured") { log({ site, result: "site secret missing", env: siteSecretName(site) }); return json(503, { error: "site not set up" }); }
  if (bad) { log({ site, result: "refused", why: bad }); return json(401, { error: bad }); }

  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: "invalid JSON" }); }
  const route = ROUTES[body?.kind];
  if (!route) return json(400, { error: "unknown kind" });
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return json(400, { error: "id must be 8-64 letters, digits, - or _" });

  const v = validateLead(body.lead);
  if (!v.ok) return json(400, { error: v.error });
  if (v.lead.site !== site) return json(403, { error: "a site sends only its own leads" });
  const spam = looksLikeSpam(v.lead);
  if (spam) { log({ site, id, result: "spam", why: spam }); return json(202, { ok: true, id }); }

  // How often: per site, per visitor address the site saw, per contact.
  const ip = (request.headers.get("x-aw-client-ip") || "").slice(0, 64);
  const who = (v.lead.contact.email || v.lead.contact.whatsapp || "").toLowerCase().replace(/\s|-/g, "");
  if (!take(`site:${site}`, 120, 60_000)
    || (ip && !take(`ip:${site}:${ip}`, 8, 10 * 60_000))
    || !take(`who:${who}`, 5, 60 * 60_000)) {
    log({ site, id, result: "rate limited" });
    return json(429, { error: "too many, try again later" });
  }

  const secret = route.secret();
  if (!secret) { log({ site, id, result: `${route.app} secret missing` }); return json(503, { error: "destination not set up" }); }
  const out = JSON.stringify({ id, lead: v.lead });
  let res;
  try {
    res = await fetchImpl(route.url(), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...sign(secret, out) },
      body: out,
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    log({ site, id, result: `${route.app} unreachable`, why: String(e?.name || e) });
    return json(502, { error: "destination unreachable" });
  }
  const answer = await res.json().catch(() => ({}));
  log({ site, id, result: res.ok ? "routed" : "destination refused", app: route.app, status: res.status });
  if (!res.ok) return json(502, { error: "destination refused", status: res.status });
  return json(202, { ok: true, id, app: route.app, duplicate: Boolean(answer.duplicate) });
}
