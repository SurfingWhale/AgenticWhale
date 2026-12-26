// Live news from the apps AgenticWhale is the door to, for the owner's
// dashboard. Each source answers in the same shape:
//   { id, name, state: "ok" | "partial" | "down" | "not set up", facts: [{ label, value }], note? }
// Every call is read-only, has a timeout, and never sends a secret back to
// the browser. A source that fails says so instead of failing the page.
//
//   Sales Pal         public  GET /api/version (which build is live)
//                     signed  GET /api/agentic/status (leads that came in),
//                             signed with SALESPAL_INBOUND_SECRET, the secret
//                             AgenticWhale already shares with Sales Pal
//   FinWhale          public  /.well-known/oauth-protected-resource (its AI
//                             connector answers). Money stays in FinWhale:
//                             nothing about balances is read here.
//   Vibing Director   GitHub  skills/ and the last commit, with AW_GITHUB_TOKEN
//                             (fine-grained, read-only, that one repository)
import { sign } from "./sign.mjs";

const SALESPAL = () => (process.env.SALESPAL_URL || "https://salespal-alpha.vercel.app").replace(/\/$/, "");
const FINWHALE = () => (process.env.FINWHALE_URL || "https://financialdashboardwhale.vercel.app").replace(/\/$/, "");
const VIBING_REPO = "SurfingWhale/vibing_director";
export const STATUS_PATH = "/api/agentic/status";

async function getJson(fetchImpl, url, { headers = {}, timeoutMs = 5000 } = {}) {
  const res = await fetchImpl(url, { headers: { Accept: "application/json", "User-Agent": "AgenticWhale/1", ...headers }, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, ok: res.ok, body };
}

const when = (iso) => {
  const t = Date.parse(iso || "");
  if (!t) return "";
  return new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const num = (v) => (Number.isFinite(v) ? String(v) : "?");

export async function salespal({ fetchImpl = fetch, now } = {}) {
  const out = { id: "salespal", name: "Sales Pal", facts: [] };
  let live = false;
  try {
    const v = await getJson(fetchImpl, `${SALESPAL()}/api/version`);
    live = v.ok;
    if (v.ok && typeof v.body?.version === "string") out.facts.push({ label: "Versi live", value: v.body.version.slice(0, 12) });
  } catch { /* down */ }

  const secret = process.env.SALESPAL_INBOUND_SECRET || "";
  if (!secret) {
    out.note = "Angka lead butuh SALESPAL_INBOUND_SECRET di AgenticWhale.";
  } else {
    try {
      const s = await getJson(fetchImpl, `${SALESPAL()}${STATUS_PATH}`, { headers: sign(secret, `GET ${STATUS_PATH}`, now) });
      if (s.ok && s.body?.inbound) {
        const i = s.body.inbound;
        out.facts.push({ label: "Lead masuk 24 jam", value: num(i.last24h) });
        out.facts.push({ label: "Lead masuk 7 hari", value: num(i.last7d) });
        if (i.lastAt) out.facts.push({ label: "Lead terakhir", value: when(i.lastAt) });
        const top = Object.entries(i.bySite || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
        if (top.length) out.facts.push({ label: "Paling banyak (7 hari)", value: top.map(([k, n]) => `${k} ${n}`).join(", ") });
      } else if (s.status === 404) {
        out.note = "Sales Pal belum punya rute status (nunggu PR-nya di-merge).";
      } else {
        out.note = `Rute status Sales Pal jawab ${s.status}.`;
      }
    } catch {
      out.note = "Rute status Sales Pal gak jawab.";
    }
  }
  out.state = !live ? "down" : out.note ? "partial" : "ok";
  return out;
}

export async function finwhale({ fetchImpl = fetch } = {}) {
  const out = { id: "finwhale", name: "FinWhale", facts: [], note: "Angka keuangan sengaja gak ditarik ke sini; tetap di FinWhale." };
  try {
    const site = await fetchImpl(FINWHALE(), { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "User-Agent": "AgenticWhale/1" } });
    out.facts.push({ label: "App", value: site.status < 500 ? "Nyala" : `Error ${site.status}` });
    const r = await getJson(fetchImpl, `${FINWHALE()}/.well-known/oauth-protected-resource`);
    out.facts.push({ label: "Konektor AI (MCP)", value: r.ok ? "Nyala" : `Jawab ${r.status}` });
    out.state = site.status < 500 && r.ok ? "ok" : site.status < 500 ? "partial" : "down";
  } catch {
    out.state = "down";
    out.facts.push({ label: "App", value: "Gak jawab" });
  }
  return out;
}

export async function vibing({ fetchImpl = fetch } = {}) {
  const out = { id: "vibing-director", name: "Vibing Director", facts: [] };
  const token = process.env.AW_GITHUB_TOKEN || "";
  if (!token) {
    out.state = "not set up";
    out.note = "Isi AW_GITHUB_TOKEN (read-only, repo vibing_director) buat liat skill dan update terakhir.";
    return out;
  }
  const headers = { Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", Accept: "application/vnd.github+json" };
  try {
    const [skills, commits] = await Promise.all([
      getJson(fetchImpl, `https://api.github.com/repos/${VIBING_REPO}/contents/skills`, { headers }),
      getJson(fetchImpl, `https://api.github.com/repos/${VIBING_REPO}/commits?per_page=1`, { headers }),
    ]);
    if (!skills.ok || !commits.ok) {
      out.state = "down";
      out.note = `GitHub jawab ${skills.ok ? commits.status : skills.status}. Cek token-nya masih berlaku dan boleh baca repo ini.`;
      return out;
    }
    const names = (Array.isArray(skills.body) ? skills.body : []).filter((e) => e?.type === "dir").map((e) => String(e.name));
    const last = Array.isArray(commits.body) ? commits.body[0] : null;
    out.facts.push({ label: "Skill", value: String(names.length) });
    if (names.length) out.facts.push({ label: "Daftar", value: names.join(", ") });
    if (last?.commit?.committer?.date) out.facts.push({ label: "Update terakhir", value: when(last.commit.committer.date) });
    if (last?.commit?.message) out.facts.push({ label: "Isi update", value: String(last.commit.message).split("\n")[0].slice(0, 90) });
    out.state = "ok";
  } catch {
    out.state = "down";
    out.note = "GitHub gak jawab.";
  }
  return out;
}

export async function allSources(opts = {}) {
  return Promise.all([salespal(opts), finwhale(opts), vibing(opts)]);
}
