// Everything the navigator knows right now, gathered once for the dashboard
// and for the MCP tools, so both answer with the same numbers.
import { APPS, checkApp } from "../gateway/apps.mjs";
import { allSources } from "../gateway/sources.mjs";
import { gatewayStatus } from "../gateway/handle.mjs";
import { getStore } from "../store/kv.mjs";
import { readGoals, readLog } from "./goals.mjs";
import { repoSignals } from "./github.mjs";
import { rankFocus, driftCheck, repoOf, EXTRA_REPOS } from "./focus.mjs";

export async function snapshot({ fetchImpl = fetch, env = process.env, now = Date.now(), limit = 5, withSources = true } = {}) {
  const store = getStore(env, { fetchImpl });
  let storeError = "";
  let doc, log;
  try {
    [doc, log] = await Promise.all([readGoals(store), readLog(store, 200)]);
  } catch (e) {
    storeError = "Tempat nyimpen gak jawab.";
    doc = { version: 0, goals: [], pin: null };
    log = [];
  }
  const repos = doc.goals.filter((g) => g.status === "aktif").map(repoOf).filter(Boolean);
  if (!repos.includes(EXTRA_REPOS.agenticwhale)) repos.push(EXTRA_REPOS.agenticwhale);
  const [checks, sources, signals] = await Promise.all([
    Promise.all(APPS.map((a) => checkApp(a, { fetchImpl }))),
    withSources ? allSources({ fetchImpl }) : [],
    repoSignals(repos, { token: env.AW_GITHUB_TOKEN || "", fetchImpl, now }),
  ]);
  const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
  const apps = APPS.map((a) => ({ ...a, health: byId[a.id] }));
  const gw = gatewayStatus();
  const missing = [...gw.routes.filter((r) => !r.set).map((r) => r.env), ...gw.sites.filter((s) => !s.set).map((s) => s.env)];
  return {
    at: new Date(now).toISOString(),
    store: store ? store.kind : null,
    storeError,
    github: env.AW_GITHUB_TOKEN ? "set" : null,
    doc,
    log,
    apps,
    sources,
    signals,
    missing,
    focus: rankFocus({ doc, log, apps, signals, missing, now, limit }),
    drift: driftCheck({ doc, log, now }),
  };
}
