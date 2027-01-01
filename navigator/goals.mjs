// The owner's goals, the one focus he pinned, and the progress log.
// Stored in the private store (store/kv.mjs), never in this public repository.
//
// Rules (docs/03_ARCHITECTURE/NAVIGATOR.md):
//   - A goal says where it came from: sumber "dia" (he said it, with his words
//     in kata_dia when we have them) or "usulan" (an AI proposed it; it counts
//     for less until he approves it).
//   - Every change proves which version it read (versi). Different = refused.
//   - Every change is kept in the history and the last one can be undone.
//   - Nothing is deleted: a goal is finished ("selesai") or put on hold ("ditahan").

export class GoalError extends Error {}

const DOC = "goals:doc";
const HISTORY = "goals:history";
const LOG = "log";
export const MAX_GOALS = 40;
export const MAX_PER_CALL = 20;
const MAX_HISTORY = 30;
const MAX_LOG = 500;

const STATUS = ["aktif", "ditahan", "selesai"];
const SOURCES = ["dia", "usulan"];
const KINDS = ["progres", "keputusan", "catatan"];

// Today in Jakarta, as YYYY-MM-DD.
export const today = (now = Date.now()) => new Date(now + 7 * 3600e3).toISOString().slice(0, 10);

const clean = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const slug = (s) => clean(s, 200).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export const emptyDoc = () => ({ version: 0, goals: [], pin: null, updated_at: null, updated_by: null });

// One goal from untrusted input (an AI or the dashboard). `base` is the goal
// being edited, so missing fields keep their old values.
export function normalizeGoal(input, base = null, now = Date.now()) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new GoalError("Tiap tujuan harus berupa objek.");
  const g = { ...(base || {}) };
  const has = (k) => Object.hasOwn(input, k);
  if (!base) {
    g.id = slug(input.id || input.judul);
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(g.id)) throw new GoalError(`id "${clean(String(input.id ?? ""), 40)}" gak valid: huruf kecil, angka, tanda minus, 2-40 karakter.`);
  }
  if (!base || has("judul")) g.judul = clean(input.judul, 120);
  if (g.judul.length < 3) throw new GoalError(`Tujuan "${g.id}" butuh judul (3-120 karakter).`);
  for (const [k, max] of [["kenapa", 300], ["langkah_berikut", 200], ["kata_dia", 300]]) if (!base || has(k)) g[k] = clean(input[k], max);
  if (!base || has("proyek")) {
    g.proyek = clean(input.proyek, 40).toLowerCase();
    if (g.proyek && !/^[a-z0-9-]+$/.test(g.proyek)) throw new GoalError(`proyek "${g.proyek}" gak valid.`);
  }
  if (!base || has("repo")) {
    g.repo = clean(input.repo, 100);
    if (g.repo && !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(g.repo)) throw new GoalError(`repo "${g.repo}" harus kayak Owner/nama.`);
  }
  if (!base || has("prioritas")) {
    g.prioritas = input.prioritas === undefined ? 2 : Number(input.prioritas);
    if (![1, 2, 3].includes(g.prioritas)) throw new GoalError("prioritas harus 1 (paling penting), 2 atau 3.");
  }
  if (!base || has("status")) {
    g.status = input.status === undefined ? "aktif" : input.status;
    if (!STATUS.includes(g.status)) throw new GoalError(`status harus salah satu: ${STATUS.join(", ")}.`);
  }
  if (!base || has("tenggat")) {
    g.tenggat = clean(input.tenggat, 10);
    if (g.tenggat && !isDate(g.tenggat)) throw new GoalError("tenggat harus YYYY-MM-DD.");
  }
  if (!base || has("sumber")) {
    g.sumber = input.sumber === undefined ? "usulan" : input.sumber;
    if (!SOURCES.includes(g.sumber)) throw new GoalError('sumber harus "dia" (dia yang bilang) atau "usulan" (AI yang ngusulin).');
  }
  if (!base || has("dicatat")) {
    g.dicatat = clean(input.dicatat, 10) || g.dicatat || today(now);
    if (!isDate(g.dicatat)) throw new GoalError("dicatat harus YYYY-MM-DD.");
  }
  g.diubah = new Date(now).toISOString();
  return g;
}

export async function readGoals(store) {
  if (!store) return emptyDoc();
  const raw = await store.get(DOC);
  if (!raw) return emptyDoc();
  try {
    const d = JSON.parse(raw);
    return { ...emptyDoc(), ...d, goals: Array.isArray(d.goals) ? d.goals : [] };
  } catch { return emptyDoc(); }
}

// Build the next version without writing it. Returns { next, summary }.
export function planChange(doc, { tambah = [], ubah = [], pin } = {}, now = Date.now()) {
  if (!Array.isArray(tambah) || !Array.isArray(ubah)) throw new GoalError("tambah dan ubah harus berupa daftar.");
  if (tambah.length + ubah.length + (pin !== undefined ? 1 : 0) === 0) throw new GoalError("Gak ada yang diubah.");
  if (tambah.length + ubah.length > MAX_PER_CALL) throw new GoalError(`Maksimal ${MAX_PER_CALL} tujuan per panggilan.`);
  const goals = doc.goals.map((g) => ({ ...g }));
  const summary = [];
  for (const input of tambah) {
    const g = normalizeGoal(input, null, now);
    if (goals.some((x) => x.id === g.id)) throw new GoalError(`Tujuan "${g.id}" udah ada. Pakai ubah.`);
    goals.push(g);
    summary.push(`+ ${g.id}: ${g.judul} (prioritas ${g.prioritas}, ${g.sumber})`);
  }
  for (const input of ubah) {
    const i = goals.findIndex((x) => x.id === input?.id);
    if (i < 0) throw new GoalError(`Tujuan "${clean(String(input?.id ?? ""), 40)}" gak ada. Cek lihat_tujuan.`);
    const before = goals[i];
    const after = normalizeGoal(input, before, now);
    const changed = Object.keys(after).filter((k) => k !== "diubah" && JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    if (!changed.length) continue;
    goals[i] = after;
    summary.push(`~ ${after.id}: ${changed.map((k) => `${k} ${JSON.stringify(before[k] ?? "")} → ${JSON.stringify(after[k])}`).join("; ")}`);
  }
  if (goals.length > MAX_GOALS) throw new GoalError(`Maksimal ${MAX_GOALS} tujuan. Tandai yang udah beres jadi selesai dulu.`);
  let nextPin = doc.pin;
  if (pin !== undefined) {
    if (pin === null) { nextPin = null; summary.push("fokus yang dipasang dilepas"); }
    else {
      const g = goals.find((x) => x.id === pin?.tujuan_id);
      if (!g) throw new GoalError("Tujuan buat dipasang jadi fokus gak ada.");
      if (g.status !== "aktif") throw new GoalError("Cuma tujuan yang aktif yang bisa jadi fokus.");
      const sampai = clean(pin.sampai, 10) || today(now + 7 * 86400e3);
      if (!isDate(sampai) || sampai < today(now)) throw new GoalError("sampai harus tanggal YYYY-MM-DD, hari ini atau nanti.");
      nextPin = { tujuan_id: g.id, sampai, alasan: clean(pin.alasan, 200), dipasang: new Date(now).toISOString() };
      summary.push(`fokus dipasang: ${g.id} sampai ${sampai}`);
    }
  }
  if (!summary.length) throw new GoalError("Isinya sama persis sama yang sekarang.");
  return { next: { ...doc, goals, pin: nextPin }, summary };
}

// Plan, check the version, write, keep the old version for undo.
export async function changeGoals(store, { versi, tambah, ubah, pin, alasan, by = "AI", dry_run = false }, now = Date.now()) {
  if (!store) throw new GoalError("Tempat nyimpen belum disetel (Upstash Redis di Vercel).");
  const doc = await readGoals(store);
  if (!Number.isInteger(versi) || versi !== doc.version) throw new GoalError(`Tujuan udah berubah sejak lo baca (sekarang versi ${doc.version}). Baca lagi pakai lihat_tujuan.`);
  const { next, summary } = planChange(doc, { tambah, ubah, pin }, now);
  if (dry_run) return { dry_run: true, versi: doc.version, rencana: summary };
  const stamped = { ...next, version: doc.version + 1, updated_at: new Date(now).toISOString(), updated_by: clean(by, 40) };
  const change = { id: `c${stamped.version}`, at: stamped.updated_at, by: stamped.updated_by, alasan: clean(alasan, 200), rencana: summary, before: doc, after_version: stamped.version };
  await store.set(DOC, JSON.stringify(stamped));
  await store.lpush(HISTORY, JSON.stringify(change));
  await store.ltrim(HISTORY, 0, MAX_HISTORY - 1);
  return { versi: stamped.version, perubahan: change.id, rencana: summary };
}

// Put back the version before the last change, if nothing changed after it.
export async function undoLast(store, { by = "AI" } = {}, now = Date.now()) {
  if (!store) throw new GoalError("Tempat nyimpen belum disetel.");
  const [raw] = await store.lrange(HISTORY, 0, 0);
  if (!raw) throw new GoalError("Gak ada perubahan yang bisa diurungkan.");
  const change = JSON.parse(raw);
  const doc = await readGoals(store);
  if (change.after_version !== doc.version) throw new GoalError("Ada perubahan lain sesudahnya. Urungkan satu-satu dari yang terbaru.");
  const restored = { ...change.before, version: doc.version + 1, updated_at: new Date(now).toISOString(), updated_by: clean(by, 40) };
  await store.set(DOC, JSON.stringify(restored));
  // The undone change leaves the list, so a second undo reaches the one before.
  const rest = await store.lrange(HISTORY, 1, MAX_HISTORY - 1);
  // What is stored now equals the state right after the change before, so
  // that one becomes undoable against the new version number.
  if (rest[0]) { try { rest[0] = JSON.stringify({ ...JSON.parse(rest[0]), after_version: restored.version }); } catch { /* keep */ } }
  await store.del(HISTORY);
  for (const r of rest.reverse()) await store.lpush(HISTORY, r);
  return { versi: restored.version, diurungkan: change.id, rencana_yang_dibatalkan: change.rencana };
}

export async function history(store, n = 10) {
  if (!store) return [];
  return (await store.lrange(HISTORY, 0, Math.min(n, MAX_HISTORY) - 1)).map((r) => {
    try { const c = JSON.parse(r); return { id: c.id, at: c.at, by: c.by, alasan: c.alasan, rencana: c.rencana }; } catch { return null; }
  }).filter(Boolean);
}

export async function addLog(store, { tujuan_id = "", jenis = "progres", isi, by = "AI" }, now = Date.now()) {
  if (!store) throw new GoalError("Tempat nyimpen belum disetel.");
  const text = clean(isi, 500);
  if (text.length < 3) throw new GoalError("isi catatan kosong.");
  if (!KINDS.includes(jenis)) throw new GoalError(`jenis harus salah satu: ${KINDS.join(", ")}.`);
  const goal = clean(tujuan_id, 40);
  if (goal) {
    const doc = await readGoals(store);
    if (!doc.goals.some((g) => g.id === goal)) throw new GoalError(`Tujuan "${goal}" gak ada. Kosongin tujuan_id kalau ini di luar tujuan.`);
  }
  const entry = { at: new Date(now).toISOString(), tujuan_id: goal, jenis, isi: text, by: clean(by, 40) };
  await store.lpush(LOG, JSON.stringify(entry));
  await store.ltrim(LOG, 0, MAX_LOG - 1);
  return entry;
}

export async function readLog(store, n = 50) {
  if (!store) return [];
  return (await store.lrange(LOG, 0, Math.min(Math.max(1, n), MAX_LOG) - 1)).map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean);
}
