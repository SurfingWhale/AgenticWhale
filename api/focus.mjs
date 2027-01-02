// GET  /api/focus — owner only. The "Fokus hari ini" box: ranked next steps,
//      drift warning, the goals, and which AIs are connected.
// POST /api/focus — owner only, from this site's pages:
//      { action: "status", id, status, versi }   aktif / ditahan / selesai
//      { action: "setujui", id, versi }          an AI's proposal becomes his
//      { action: "putus", grant }                disconnect one AI
import { isOwner, sameOrigin } from "../auth/session.mjs";
import { snapshot } from "../navigator/snapshot.mjs";
import { changeGoals, GoalError } from "../navigator/goals.mjs";
import { services, readBody } from "../mcp/http.mjs";
import { storeConfig, storeEnvNames } from "../store/kv.mjs";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function GET(request, { fetchImpl = fetch } = {}) {
  if (!(await isOwner(request))) return json(401, { error: "login required" });
  const s = await snapshot({ fetchImpl, withSources: false, limit: 8 });
  const { auth } = services(request, { fetchImpl });
  let grants = [];
  try { grants = await auth.list(); } catch { /* store down: shown by storeError */ }
  const order = { aktif: 0, ditahan: 1, selesai: 2 };
  return json(200, {
    at: s.at,
    store: s.store,
    storeFrom: storeConfig()?.from || "",
    storeEnv: s.store ? [] : storeEnvNames(),
    storeError: s.storeError,
    github: s.github,
    versi: s.doc.version,
    pin: s.doc.pin,
    focus: s.focus,
    drift: s.drift,
    goals: [...s.doc.goals].sort((a, b) => order[a.status] - order[b.status] || a.prioritas - b.prioritas),
    grants,
    ownerKey: Boolean(process.env.AW_MCP_KEY && process.env.AW_MCP_KEY.trim().length >= 32),
  });
}

export async function POST(request) {
  if (!sameOrigin(request)) return json(403, { error: "forbidden" });
  if (!(await isOwner(request))) return json(401, { error: "login required" });
  const r = await readBody(request, 4000);
  if (r.tooLarge || r.bad || !r.body) return json(400, { error: "bad request" });
  const b = r.body;
  const { store, auth } = services(request);
  try {
    if (b.action === "status") return json(200, await changeGoals(store, { versi: b.versi, ubah: [{ id: b.id, status: b.status }], alasan: "diubah dari dashboard", by: "Fauzy (dashboard)" }));
    if (b.action === "setujui") return json(200, await changeGoals(store, { versi: b.versi, ubah: [{ id: b.id, sumber: "dia" }], alasan: "disetujui dari dashboard", by: "Fauzy (dashboard)" }));
    if (b.action === "putus") return json(200, { putus: await auth.revoke(b.grant) });
    return json(400, { error: "unknown action" });
  } catch (e) {
    if (e instanceof GoalError) return json(409, { error: e.message });
    console.error("focus action failed", e?.message);
    return json(500, { error: "Ada yang error. Coba lagi." });
  }
}
