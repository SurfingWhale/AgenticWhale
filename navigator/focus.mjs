// "What should I focus on now?" One ranked list of next actions, each with
// the reasons behind it, from: the goals he set, the one focus he pinned,
// which apps are down, red CI and pull requests waiting in the goals'
// repositories, deadlines, and what the progress log says he has been doing.
//
// The scoring is plain on purpose, so every answer can be explained:
//   100 focus he pinned           90 app of a goal is down
//    85 deadline passed           80 main branch red in a goal's repo
//    75 deadline in 3 days        60 deadline in 7 days · app down (no goal)
//    55 pull request waiting      40-60 next step of an active goal (by priority)
//    20 a secret still missing
// Proposed goals (sumber "usulan") count 15 less until he approves them.
import { APPS } from "../gateway/apps.mjs";

// Repositories that are not in the app list.
export const EXTRA_REPOS = { agenticwhale: "SurfingWhale/AgenticWhale" };

export function repoOf(goal) {
  if (goal?.repo) return goal.repo;
  return APPS.find((a) => a.id === goal?.proyek)?.repo || EXTRA_REPOS[goal?.proyek] || "";
}

const DAY = 86400e3;
const dayNum = (ymd) => Math.floor(Date.parse(`${ymd}T00:00:00Z`) / DAY);
const todayNum = (now) => Math.floor((now + 7 * 3600e3) / DAY); // Jakarta
const appName = (id) => APPS.find((a) => a.id === id)?.name || id;

export function rankFocus({ doc, log = [], apps = [], signals = [], missing = [], now = Date.now(), limit = 5 }) {
  const active = doc.goals.filter((g) => g.status === "aktif");
  const items = [];
  const push = (it) => items.push({ ...it, skor: it.skor - (it.goal?.sumber === "usulan" ? 15 : 0) });
  const lastTouch = (id) => {
    const e = log.find((x) => x.tujuan_id === id);
    return e ? Date.parse(e.at) : 0;
  };

  // 1. The focus he pinned.
  const pin = doc.pin && doc.pin.sampai >= new Date(now + 7 * 3600e3).toISOString().slice(0, 10) ? doc.pin : null;
  const pinned = pin ? active.find((g) => g.id === pin.tujuan_id) : null;
  if (pinned) {
    push({ goal: pinned, skor: 100, jenis: "fokus", judul: pinned.langkah_berikut || pinned.judul, alasan: [`Lo pasang ini jadi fokus sampai ${pin.sampai}${pin.alasan ? `: ${pin.alasan}` : ""}.`] });
  }

  // 2. Apps that are down. Most of them down at once is more likely
  // AgenticWhale's own network than every app at the same moment: one line.
  const checked = apps.filter((x) => x.health && x.health.state !== "n/a");
  const down = checked.filter((x) => x.health.state === "down");
  const why = (h) => (h.error === "timeout" ? "kelamaan jawab" : h.error === "no answer" ? "gak jawab" : h.error || `error ${h.code ?? ""}`);
  if (down.length >= 3 && down.length >= checked.length / 2) {
    push({ skor: 30, jenis: "setup", judul: "Cek koneksi: hampir semua app gak kebaca barengan", alasan: [`${down.length} dari ${checked.length} app gak jawab pas dicek. Biasanya ini gangguan jaringan, bukan app-nya. Cek ulang sebentar lagi.`] });
  } else {
    for (const a of down) {
      const g = active.find((x) => x.proyek === a.id);
      push({ goal: g, skor: g ? 90 : 60, jenis: "darurat", judul: `Cek ${a.name}: ${why(a.health)}`, alasan: [`${a.name} (${a.url ? new URL(a.url).host : a.id}) ${why(a.health)}.`, ...(g ? [`Dipakai tujuan "${g.judul}".`] : [])], link: a.url });
    }
  }

  // 3. GitHub: red main branch, pull requests waiting.
  for (const s of signals) {
    const goals = active.filter((g) => repoOf(g) === s.repo);
    const g = goals.sort((a, b) => a.prioritas - b.prioritas)[0];
    if (s.ci?.state === "fail") {
      push({ goal: g, skor: g ? 80 : 50, jenis: "darurat", judul: `Benerin ${s.repo.split("/")[1]}: ${s.branch || "main"} merah`, alasan: [`${s.ci.what}.`, ...(g ? [`Nahan tujuan "${g.judul}".`] : [])], link: s.ci.url });
    }
    const open = s.prs.filter((p) => !p.draft);
    if (open.length && g) {
      const oldest = open.reduce((a, b) => (b.age_days > a.age_days ? b : a));
      push({ goal: g, skor: 55 + Math.min(10, oldest.age_days), jenis: "review", judul: `Putusin PR ${s.repo.split("/")[1]} #${oldest.number}: ${oldest.title}`, alasan: [`${open.length} PR kebuka, paling lama ${oldest.age_days} hari.`, `Bagian dari "${g.judul}".`], link: oldest.url });
    }
  }

  // 4. Deadlines and next steps of the active goals.
  for (const g of active) {
    if (pinned && g.id === pinned.id) continue;
    const reasons = [`Prioritas ${g.prioritas}${g.sumber === "usulan" ? ", masih usulan AI (belum lo setujui)" : ""}.`];
    let skor = 40 + (3 - g.prioritas) * 10;
    let jenis = "langkah";
    if (g.tenggat) {
      const left = dayNum(g.tenggat) - todayNum(now);
      if (left < 0) { skor = Math.max(skor, 85); jenis = "tenggat"; reasons.unshift(`Tenggatnya ${g.tenggat}, lewat ${-left} hari.`); }
      else if (left <= 3) { skor = Math.max(skor, 75); jenis = "tenggat"; reasons.unshift(`Tenggat ${g.tenggat}, tinggal ${left} hari.`); }
      else if (left <= 7) { skor = Math.max(skor, 60); jenis = "tenggat"; reasons.unshift(`Tenggat ${g.tenggat}, seminggu lagi.`); }
    }
    const touched = lastTouch(g.id);
    const quiet = Math.floor((now - (touched || Date.parse(`${g.dicatat}T00:00:00Z`))) / DAY);
    if (quiet >= 7) { skor += 5; reasons.push(touched ? `Udah ${quiet} hari gak ada kabar progres.` : `Belum ada progres kecatat sejak ${g.dicatat}.`); }
    push({ goal: g, skor, jenis, judul: g.langkah_berikut || `Tentuin langkah berikut buat "${g.judul}"`, alasan: reasons });
  }

  // 5. Setup that blocks something.
  if (missing.length) push({ skor: 20, jenis: "setup", judul: `Isi ${missing.length} secret yang belum ada di Vercel`, alasan: [`Belum ada: ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? ", …" : ""}.`] });

  // One line per goal: keep its strongest item, then the best of the rest.
  const seen = new Set();
  const ranked = items.sort((a, b) => b.skor - a.skor).filter((it) => {
    const key = it.goal ? `${it.goal.id}:${it.jenis === "darurat" ? it.judul : ""}` : it.judul;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return ranked.slice(0, Math.min(Math.max(1, limit), 15)).map((it, i) => ({
    urutan: i + 1,
    judul: it.judul,
    tujuan_id: it.goal?.id || "",
    tujuan: it.goal?.judul || "",
    jenis: it.jenis,
    skor: it.skor,
    alasan: it.alasan,
    ...(it.link ? { link: it.link } : {}),
  }));
}

// Is he drifting? Compare what the log says he did in the last 14 days with
// the goals he ranked first. Needs at least 4 entries to say anything.
export function driftCheck({ doc, log = [], now = Date.now() }) {
  const since = now - 14 * DAY;
  const recent = log.filter((e) => Date.parse(e.at) >= since);
  const notes = [];
  const top = doc.goals.filter((g) => g.status === "aktif" && g.prioritas === 1);
  if (recent.length >= 4) {
    const by = new Map();
    for (const e of recent) by.set(e.tujuan_id || "", (by.get(e.tujuan_id || "") || 0) + 1);
    const [leadId, leadN] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    const share = leadN / recent.length;
    if (leadId === "" && share >= 0.5) notes.push(`${Math.round(share * 100)}% catatan 2 minggu ini di luar tujuan mana pun. Kalau itu penting, jadiin tujuan; kalau enggak, itu yang bikin melenceng.`);
    else if (leadId && top.length && !top.some((g) => g.id === leadId) && share >= 0.5) {
      const g = doc.goals.find((x) => x.id === leadId);
      notes.push(`2 minggu ini lo paling banyak ngerjain "${g?.judul || leadId}" (${leadN} dari ${recent.length} catatan), padahal prioritas 1 lo: ${top.map((x) => `"${x.judul}"`).join(", ")}.`);
    }
  }
  for (const g of top) {
    const quiet = !recent.some((e) => e.tujuan_id === g.id) && Date.parse(`${g.dicatat}T00:00:00Z`) < now - 7 * DAY;
    if (quiet && recent.length) notes.push(`"${g.judul}" prioritas 1 tapi gak ada progres 2 minggu ini.`);
  }
  return { catatan_14_hari: recent.length, peringatan: notes };
}

export const names = { appName };
