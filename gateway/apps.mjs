// The apps AgenticWhale is the door to. Edit this list when a project is
// added, renamed or moves to its own domain. `url` is checked for a live
// answer by /api/status; `repo` is where its code lives.
//
// role: "app" (a product he runs), "site" (a public site that sends leads),
//       "skills" (no server, a repository of skills).
export const APPS = [
  { id: "salespal", name: "Sales Pal", role: "app", job: "Panel sales: lead, penawaran, invoice", url: "https://salespal-alpha.vercel.app", repo: "SurfingWhale/sales_pal" },
  { id: "finwhale", name: "FinWhale", role: "app", job: "Pembukuan pribadi", url: "https://financialdashboardwhale.vercel.app", repo: "SurfingWhale/Personal_Finance_Dashboard" },
  { id: "craftleadtree", name: "CraftLeadTree", role: "app", job: "Papan ops: kerjaan dari invoice dibayar", url: "https://craftleadtree.vercel.app", repo: "SurfingWhale/CraftleadTree" },
  { id: "vibing-director", name: "Vibing Director", role: "skills", job: "Skill universal buat semua project", repo: "SurfingWhale/vibing_director" },
  { id: "visufavor", name: "Visufavor", role: "site", site: "visufavor", job: "Situs, kirim lead", url: "https://visufavor.vercel.app", repo: "SurfingWhale/Visufavor" },
  { id: "beuntamed", name: "BeUntamed", role: "site", site: "beuntamed", job: "Situs foto, kirim lead", url: "https://beuntamed-photo.vercel.app", repo: "SurfingWhale/BeUntamedPhoto" },
  { id: "untmd-sports", name: "UNTMD Sports", role: "site", site: "untmd-sports", job: "Situs, kirim lead", url: "https://untmd-sports.vercel.app", repo: "SurfingWhale/UNTMD_SPORT" },
  { id: "portfolio", name: "Surfing Whale Analyst", role: "site", site: "portfolio", job: "Portfolio, kirim lead", url: "https://surfing-whale.vercel.app", repo: "SurfingWhale/Surfing_Whale_Analyst" },
  { id: "nobe-pawdel", name: "Nobe Pawdel", role: "site", site: "nobe-pawdel", job: "Situs klub padel, kirim lead", url: "https://nobepawdel.vercel.app", repo: "SurfingWhale/Nobe.Pawdel" },
  { id: "excelsio", name: "Excelsio Learning Camp", role: "site", site: "excelsio", job: "Situs kelas Excel, kirim lead", url: "https://excelsio-learning-camp.vercel.app", repo: "SurfingWhale/ExcelsioLearningCamp" },
];

// One HEAD-ish check per app: up (2xx-4xx answer), down (5xx, timeout, no
// answer). A 401/403 still means the app is up behind its own login.
export async function checkApp(app, { fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  if (!app.url) return { id: app.id, state: "n/a" };
  const t0 = Date.now();
  try {
    const res = await fetchImpl(app.url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": "AgenticWhale-status/1" } });
    return { id: app.id, state: res.status < 500 ? "up" : "down", code: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { id: app.id, state: "down", error: e?.name === "TimeoutError" ? "timeout" : "no answer", ms: Date.now() - t0 };
  }
}
