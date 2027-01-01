// GET /api/status — owner only. What the dashboard shows: which apps answer,
// which lead routes and site secrets are set (yes/no, never the values).
import { isOwner } from "../auth/session.mjs";
import { gatewayStatus } from "../gateway/handle.mjs";
import { APPS, checkApp } from "../gateway/apps.mjs";
import { allSources } from "../gateway/sources.mjs";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function GET(request, { fetchImpl = fetch } = {}) {
  if (!(await isOwner(request))) return json(401, { error: "login required" });
  const [checks, sources] = await Promise.all([
    Promise.all(APPS.map((a) => checkApp(a, { fetchImpl }))),
    allSources({ fetchImpl }),
  ]);
  const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
  return json(200, {
    at: new Date().toISOString(),
    gateway: gatewayStatus(),
    apps: APPS.map((a) => ({ ...a, health: byId[a.id] })),
    sources,
  });
}
