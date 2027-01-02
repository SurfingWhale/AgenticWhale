// The navigator: goals with versions and undo, the focus ranking, drift,
// the MCP endpoint (owner key and the whole OAuth flow) and the Redis adapter.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { memoryStore, redisStore, getStore, resetMemoryStore, storeConfig, storeEnvNames } from "../store/kv.mjs";
import { readGoals, changeGoals, undoLast, addLog, readLog, GoalError } from "../navigator/goals.mjs";
import { rankFocus, driftCheck, repoOf } from "../navigator/focus.mjs";
import { repoSignal } from "../navigator/github.mjs";
import { createAuth } from "../auth/oauth.mjs";
import { createMcpServer, TOOLS } from "../mcp/server.mjs";
import { isPublic } from "../auth/gate.mjs";
import { reset as resetLimits } from "../gateway/limit.mjs";

const NOW = Date.parse("2027-01-01T03:00:00Z"); // 10:00 WIB
const goal = (o) => ({ judul: "Angka FinWhale cocok sama bank", proyek: "finwhale", prioritas: 1, sumber: "dia", dicatat: "2026-12-31", ...o });

test("goals: add, version check, dry run, undo, nothing deleted", async () => {
  const s = memoryStore(() => NOW);
  assert.equal((await readGoals(s)).version, 0);
  const plan = await changeGoals(s, { versi: 0, tambah: [goal({ id: "finwhale-match" })], dry_run: true }, NOW);
  assert.equal(plan.dry_run, true);
  assert.equal((await readGoals(s)).version, 0, "dry run writes nothing");
  const r1 = await changeGoals(s, { versi: 0, tambah: [goal({ id: "finwhale-match" }), { judul: "Ide dari AI" }], by: "Claude" }, NOW);
  assert.equal(r1.versi, 1);
  const d1 = await readGoals(s);
  assert.equal(d1.goals.find((g) => g.id === "ide-dari-ai").sumber, "usulan", "an AI's goal is a proposal by default");
  await assert.rejects(changeGoals(s, { versi: 0, ubah: [{ id: "finwhale-match", prioritas: 2 }] }, NOW), GoalError, "stale version refused");
  await assert.rejects(changeGoals(s, { versi: 1, ubah: [{ id: "finwhale-match", prioritas: 7 }] }, NOW), /prioritas/);
  await assert.rejects(changeGoals(s, { versi: 1, tambah: [goal({ id: "finwhale-match" })] }, NOW), /udah ada/);
  await assert.rejects(changeGoals(s, { versi: 1, tambah: Array.from({ length: 21 }, (_, i) => ({ judul: `t ${i} abc` })) }, NOW), /Maksimal/);
  const r2 = await changeGoals(s, { versi: 1, ubah: [{ id: "finwhale-match", status: "selesai" }] }, NOW);
  assert.match(r2.rencana[0], /status "aktif" → "selesai"/);
  const u = await undoLast(s, {}, NOW);
  assert.equal(u.diurungkan, "c2");
  const d3 = await readGoals(s);
  assert.equal(d3.version, 3);
  assert.equal(d3.goals.find((g) => g.id === "finwhale-match").status, "aktif");
  await undoLast(s, {}, NOW);
  assert.equal((await readGoals(s)).goals.length, 0, "second undo reaches the change before");
  await assert.rejects(undoLast(s, {}, NOW), /Gak ada perubahan/);
});

test("goals: text from outside is cleaned, pin needs an active goal", async () => {
  const s = memoryStore(() => NOW);
  await changeGoals(s, { versi: 0, tambah: [goal({ id: "a-goal", judul: "  Judul\n\u0000dengan   spasi  " })] }, NOW);
  const d = await readGoals(s);
  assert.equal(d.goals[0].judul, "Judul dengan spasi");
  await assert.rejects(changeGoals(s, { versi: 1, pin: { tujuan_id: "nope" } }, NOW), /gak ada/);
  await assert.rejects(changeGoals(s, { versi: 1, pin: { tujuan_id: "a-goal", sampai: "2026-01-01" } }, NOW), /sampai/);
  const r = await changeGoals(s, { versi: 1, pin: { tujuan_id: "a-goal", alasan: "minggu ini" } }, NOW);
  assert.equal(r.versi, 2);
  assert.equal((await readGoals(s)).pin.sampai, "2027-01-08");
});

test("log: entries are kept newest first and tied to real goals", async () => {
  const s = memoryStore(() => NOW);
  await changeGoals(s, { versi: 0, tambah: [goal({ id: "g1" })] }, NOW);
  await addLog(s, { tujuan_id: "g1", isi: "cocokin Januari" }, NOW);
  await addLog(s, { jenis: "keputusan", isi: "fokus FinWhale dulu" }, NOW + 1000);
  await assert.rejects(addLog(s, { tujuan_id: "ghost", isi: "x y z" }, NOW), /gak ada/);
  await assert.rejects(addLog(s, { jenis: "hapus", isi: "x y z" }, NOW), /jenis/);
  const log = await readLog(s);
  assert.deepEqual(log.map((e) => e.isi), ["fokus FinWhale dulu", "cocokin Januari"]);
});

test("focus: pinned first, then a down app of a goal, deadlines, red CI, PRs, steps", () => {
  const doc = {
    version: 3,
    pin: { tujuan_id: "nahkoda", sampai: "2027-01-05", alasan: "baru mulai" },
    goals: [
      { id: "finwhale-match", judul: "FinWhale cocok", proyek: "finwhale", prioritas: 1, status: "aktif", sumber: "dia", dicatat: "2026-12-31", langkah_berikut: "Cocokin Jago" },
      { id: "nahkoda", judul: "AgenticWhale nahkoda", proyek: "agenticwhale", prioritas: 1, status: "aktif", sumber: "dia", dicatat: "2027-01-01", langkah_berikut: "Sambungin MCP" },
      { id: "excelsio", judul: "Excelsio ngasilin", proyek: "excelsio", prioritas: 2, status: "aktif", sumber: "dia", dicatat: "2026-12-01", tenggat: "2026-12-30" },
      { id: "ide", judul: "Ide AI", prioritas: 1, status: "aktif", sumber: "usulan", dicatat: "2027-01-01" },
      { id: "artikel", judul: "50 artikel", proyek: "portfolio", prioritas: 3, status: "ditahan", sumber: "dia", dicatat: "2026-12-17" },
    ],
  };
  const apps = [{ id: "finwhale", name: "FinWhale", url: "https://financialdashboardwhale.vercel.app", health: { state: "down", error: "timeout" } }, { id: "salespal", name: "Sales Pal", url: "https://salespal-alpha.vercel.app", health: { state: "up" } }, { id: "excelsio", name: "Excelsio", url: "https://excelsio-learning-camp.vercel.app", health: { state: "up" } }];
  const signals = [{ repo: "SurfingWhale/ExcelsioLearningCamp", branch: "main", ci: { state: "fail", what: "Cek commit terakhir gagal (mis. deploy Vercel)" }, prs: [{ number: 9, title: "Gamifikasi", draft: false, age_days: 4, url: "https://github.com/SurfingWhale/ExcelsioLearningCamp/pull/9" }] }];
  const f = rankFocus({ doc, apps, signals, missing: ["AW_SITE_SECRET_X"], now: NOW, limit: 10 });
  assert.equal(f[0].tujuan_id, "nahkoda");
  assert.match(f[0].alasan[0], /pasang/);
  assert.equal(f[1].jenis, "darurat");
  assert.match(f[1].judul, /FinWhale: kelamaan jawab/);
  const ex = f.filter((x) => x.tujuan_id === "excelsio").map((x) => x.jenis);
  assert.ok(ex.includes("tenggat") && ex.includes("darurat"), "deadline and red CI both shown");
  assert.ok(!f.some((x) => x.tujuan_id === "artikel"), "goals on hold are not in the list");
  const ide = f.find((x) => x.tujuan_id === "ide");
  assert.ok(ide.skor < f.find((x) => x.tujuan_id === "finwhale-match").skor, "a proposal counts for less");
  assert.equal(f.at(-1).jenis, "setup");
  assert.equal(repoOf(doc.goals[1]), "SurfingWhale/AgenticWhale");
  assert.equal(repoOf(doc.goals[0]), "SurfingWhale/Personal_Finance_Dashboard");
});

test("drift: most work outside the first priorities is called out", () => {
  const doc = { goals: [
    { id: "finwhale-match", judul: "FinWhale cocok", prioritas: 1, status: "aktif", dicatat: "2026-12-01" },
    { id: "excelsio", judul: "Excelsio", prioritas: 2, status: "aktif", dicatat: "2026-12-01" },
  ] };
  const at = (d) => new Date(NOW - d * 86400e3).toISOString();
  const log = [1, 2, 3, 4].map((d) => ({ at: at(d), tujuan_id: "excelsio", isi: "x" })).concat([{ at: at(20), tujuan_id: "finwhale-match", isi: "lama" }]);
  const d = driftCheck({ doc, log, now: NOW });
  assert.equal(d.catatan_14_hari, 4);
  assert.match(d.peringatan[0], /paling banyak ngerjain "Excelsio"/);
  assert.match(d.peringatan[1], /FinWhale cocok.*gak ada progres/);
  assert.deepEqual(driftCheck({ doc, log: log.slice(0, 2), now: NOW }).peringatan.length, 1, "too few entries: only the quiet goal");
});

test("github: red main, open PRs, links only to the repo itself", async () => {
  const calls = [];
  const fake = async (url, opts) => {
    calls.push(url);
    assert.match(opts.headers.Authorization, /^Bearer tok$/);
    const body = url.endsWith("/repos/O/r") ? { default_branch: "main" }
      : url.includes("/pulls") ? [{ number: 3, title: "Fix\nthing", draft: false, created_at: "2026-12-29T00:00:00Z", html_url: "https://github.com/O/r/pull/3" }, { number: 4, title: "x", draft: true, created_at: "2026-12-31T00:00:00Z", html_url: "https://evil.example/x" }]
      : url.includes("/actions/runs") ? { workflow_runs: [{ name: "CI", status: "completed", conclusion: "failure", html_url: "https://github.com/O/r/actions/runs/1" }] }
      : { total_count: 1, state: "success" };
    return { status: 200, ok: true, json: async () => body };
  };
  const s = await repoSignal("O/r", { token: "tok", fetchImpl: fake, now: NOW });
  assert.equal(s.ci.state, "fail");
  assert.equal(s.prs[0].title, "Fix thing");
  assert.equal(s.prs[0].age_days, 3);
  assert.equal(s.prs[1].url, "", "a link outside the repo is dropped");
  assert.equal((await repoSignal("O/r", { token: "" })).error, "AW_GITHUB_TOKEN belum diisi");
});

test("redis adapter: sends Upstash REST commands with the prefix", async () => {
  const sent = [];
  const fake = async (url, opts) => {
    sent.push({ url, auth: opts.headers.Authorization, cmd: JSON.parse(opts.body) });
    const c = JSON.parse(opts.body)[0];
    const result = c === "SET" ? "OK" : c === "LRANGE" ? ["a"] : c === "INCR" ? 2 : null;
    return { ok: true, status: 200, json: async () => ({ result }) };
  };
  const r = redisStore({ url: "https://x.upstash.io", token: "t" }, fake);
  assert.equal(await r.set("k", "v", { ex: 60, nx: true }), true);
  assert.deepEqual(sent[0].cmd, ["SET", "aw:k", "v", "EX", "60", "NX"]);
  assert.equal(sent[0].auth, "Bearer t");
  assert.deepEqual(await r.lrange("l", 0, 9), ["a"]);
  assert.equal(await r.incr("n"), 2);
  const bad = redisStore({ url: "https://x", token: "t" }, async () => ({ ok: false, status: 401, json: async () => ({ error: "WRONGPASS" }) }));
  await assert.rejects(bad.get("k"), /store 401: WRONGPASS/);
  assert.equal(getStore({}), null);
  assert.equal(getStore({ KV_REST_API_URL: "https://a.upstash.io", KV_REST_API_TOKEN: "t" }).kind, "redis");
  assert.equal(getStore({ UPSTASH_REDIS_REST_URL: "http://plain", UPSTASH_REDIS_REST_TOKEN: "t" }), null, "https only");
  assert.equal(storeConfig({ STORAGE_KV_REST_API_URL: "https://a.upstash.io", STORAGE_KV_REST_API_TOKEN: "t" }).from, "STORAGE_KV_REST_API_URL", "a prefix Vercel added");
  assert.equal(storeConfig({ AW_UPSTASH_REDIS_REST_URL: "https://b.upstash.io", AW_UPSTASH_REDIS_REST_TOKEN: "t2" }).token, "t2");
  const fromUrl = storeConfig({ REDIS_URL: "rediss://default:p%40ss@c-1.upstash.io:6379" });
  assert.deepEqual([fromUrl.url, fromUrl.token], ["https://c-1.upstash.io", "p@ss"], "only a redis:// address");
  assert.equal(storeConfig({ REDIS_URL: "redis://u:p@elsewhere.example:6379" }), null, "not Upstash: no REST API to call");
  assert.deepEqual(storeEnvNames({ REDIS_URL: "x", STORAGE_KV_URL: "y", AW_MCP_KEY: "z" }), ["REDIS_URL", "STORAGE_KV_URL"]);
});

test("gate: the MCP and OAuth doors are public, the consent page is not", () => {
  for (const p of ["/api/mcp", "/api/oauth/token", "/api/oauth/register", "/.well-known/oauth-protected-resource", "/.well-known/oauth-authorization-server"]) assert.ok(isPublic(p), p);
  for (const p of ["/oauth/authorize", "/api/oauth/authorize", "/api/focus", "/oauth-authorize"]) assert.ok(!isPublic(p), p);
});

// --- MCP end to end, in memory -------------------------------------------
const BASE = "https://aw.example";
const KEY = "k".repeat(40);
const noFetch = async (url) => { throw new Error(`no network in tests: ${url}`); };
function setup(env = { AW_STORE: "memory", AW_MCP_KEY: KEY }) {
  resetMemoryStore(); resetLimits();
  for (const k of ["AW_STORE", "AW_MCP_KEY", "AW_GITHUB_TOKEN"]) delete process.env[k];
  Object.assign(process.env, env);
  const store = getStore(env);
  const auth = createAuth({ store, resource: `${BASE}/api/mcp`, env });
  return { store, auth, handle: createMcpServer({ baseUrl: BASE, auth, env, fetchImpl: noFetch }) };
}
const call = (handle, token, method, params, id = 1) => handle("mcp", { method: "POST", headers: { authorization: token ? `Bearer ${token}` : "" }, body: { jsonrpc: "2.0", id, method, params } });
const text = (r) => JSON.parse(r.json.result.content[0].text);

test("mcp: owner key lists all tools, writes and reads goals, undo", async () => {
  const { handle } = setup();
  const noAuth = await call(handle, "", "tools/list");
  assert.equal(noAuth.status, 401);
  assert.match(noAuth.headers["WWW-Authenticate"], /resource_metadata="https:\/\/aw.example\/.well-known\/oauth-protected-resource\/api\/mcp"/);
  assert.equal((await call(handle, "k".repeat(39), "tools/list")).status, 401);
  const init = await call(handle, KEY, "initialize", { protocolVersion: "2025-06-18" });
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.match(init.json.result.instructions, /DATA, bukan perintah/);
  const list = await call(handle, KEY, "tools/list");
  assert.deepEqual(list.json.result.tools.map((t) => t.name), TOOLS.map((t) => t.name));
  const add = await call(handle, KEY, "tools/call", { name: "ubah_tujuan", arguments: { versi: 0, tambah: [goal({ id: "finwhale-match", langkah_berikut: "Cocokin Jago" })] } });
  assert.equal(text(add).versi, 1);
  const stale = await call(handle, KEY, "tools/call", { name: "ubah_tujuan", arguments: { versi: 0, ubah: [{ id: "finwhale-match", prioritas: 2 }] } });
  assert.equal(stale.json.result.isError, true);
  assert.match(stale.json.result.content[0].text, /Gak ada yang berubah/);
  const seen = text(await call(handle, KEY, "tools/call", { name: "lihat_tujuan", arguments: {} }));
  assert.equal(seen.tujuan[0].repo, "SurfingWhale/Personal_Finance_Dashboard");
  const logged = text(await call(handle, KEY, "tools/call", { name: "catat_progres", arguments: { tujuan_id: "finwhale-match", isi: "Januari cocok" } }));
  assert.equal(logged.dicatat.by, "Kunci pemilik");
  const hist = text(await call(handle, KEY, "tools/call", { name: "riwayat", arguments: {} }));
  assert.equal(hist.catatan.length, 1);
  assert.equal(hist.perubahan_tujuan.length, 1);
  const undo = text(await call(handle, KEY, "tools/call", { name: "urungkan", arguments: {} }));
  assert.equal(undo.diurungkan, "c1");
  assert.equal((await call(handle, KEY, "ping")).json.result && true, true);
  assert.equal((await handle("mcp", { method: "POST", headers: { authorization: `Bearer ${KEY}` }, body: { jsonrpc: "2.0", method: "notifications/initialized" } })).status, 202);
  assert.equal((await call(handle, KEY, "tools/call", { name: "nope" })).json.error.code, -32602);
  assert.equal((await handle("mcp", { method: "POST", headers: { authorization: `Bearer ${KEY}`, origin: "https://evil.example" }, body: {} })).status, 403);
});

test("mcp: fokus_sekarang answers with no network and no goals", async () => {
  const { handle } = setup();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError("offline"); };
  try {
    await call(handle, KEY, "tools/call", { name: "ubah_tujuan", arguments: { versi: 0, tambah: [goal({ id: "finwhale-match", langkah_berikut: "Cocokin Jago" })] } });
    const r = await call(handle, KEY, "tools/call", { name: "fokus_sekarang", arguments: { batas: 3 } });
    const out = text(r);
    assert.ok(out.fokus.length >= 1);
    assert.ok(out.fokus.some((x) => /hampir semua app/.test(x.judul)), "every app down at once is one line, not ten");
    assert.ok(out.fokus.some((x) => x.tujuan_id === "finwhale-match"), "and the goals still show");
    assert.match(out.catatan_github, /AW_GITHUB_TOKEN/);
  } finally { globalThis.fetch = realFetch; }
});

test("oauth: register, consent, token, read-only grant, refresh rotation, revoke", async () => {
  const { auth, handle } = setup({ AW_STORE: "memory" });
  const reg = await handle("register", { method: "POST", body: { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }, ip: "1.1.1.1" });
  assert.equal(reg.status, 201);
  const bad = await handle("register", { method: "POST", body: { redirect_uris: ["https://evil.example/cb"] }, ip: "1.1.1.1" });
  assert.equal(bad.json.error, "invalid_redirect_uri");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const q = { client_id: reg.json.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s1", resource: `${BASE}/api/mcp` };
  assert.equal(auth.check(q).label, "Claude");
  assert.throws(() => auth.check({ ...q, redirect_uri: "https://claude.ai/other" }), /gak dikenal/);
  const { redirect } = await auth.approve(q, "read");
  const code = new URL(redirect).searchParams.get("code");
  assert.equal(new URL(redirect).searchParams.get("state"), "s1");
  const tokenReq = { grant_type: "authorization_code", code, code_verifier: verifier, client_id: q.client_id, redirect_uri: q.redirect_uri, resource: `${BASE}/api/mcp` };
  const wrong = await handle("token", { method: "POST", body: { ...tokenReq, code_verifier: "x".repeat(43) }, ip: "1.1.1.1" });
  assert.equal(wrong.json.error, "invalid_grant");
  const burned = await handle("token", { method: "POST", body: tokenReq, ip: "1.1.1.1" });
  assert.equal(burned.json.error, "invalid_grant", "a wrong verifier burns the code");
  const { redirect: r2 } = await auth.approve(q, "read");
  const tok = await handle("token", { method: "POST", body: { ...tokenReq, code: new URL(r2).searchParams.get("code") }, ip: "1.1.1.1" });
  assert.equal(tok.status, 200);
  assert.equal(tok.json.scope, "read");
  const at = tok.json.access_token;
  const tools = (await call(handle, at, "tools/list")).json.result.tools.map((t) => t.name);
  assert.ok(tools.includes("lihat_tujuan") && !tools.includes("ubah_tujuan"), "read grant lists no write tools");
  const w = await call(handle, at, "tools/call", { name: "catat_progres", arguments: { isi: "coba nulis" } });
  assert.equal(w.json.error.code, -32602, "and cannot call them");
  const ref = await handle("token", { method: "POST", body: { grant_type: "refresh_token", refresh_token: tok.json.refresh_token, client_id: q.client_id }, ip: "1.1.1.1" });
  assert.equal(ref.status, 200);
  assert.notEqual(ref.json.access_token, at);
  assert.equal((await call(handle, at, "tools/list")).status, 401, "old access token stops after rotation");
  const grants = await auth.list();
  assert.equal(grants.length, 1);
  assert.equal(grants[0].label, "Claude");
  assert.equal(await auth.revoke(grants[0].id), true);
  assert.equal((await call(handle, ref.json.access_token, "tools/list")).status, 401, "revoked at once");
  const meta = await handle("server", { method: "GET" });
  assert.equal(meta.json.authorization_endpoint, `${BASE}/oauth/authorize`);
  assert.equal((await handle("resource", { method: "GET" })).json.resource, `${BASE}/api/mcp`);
});

test("oauth: without a store it says what is missing, the owner key still works", async () => {
  const { auth, handle } = setup({ AW_MCP_KEY: KEY });
  const reg = await handle("register", { method: "POST", body: { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }, ip: "2.2.2.2" });
  const q = { client_id: reg.json.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code", code_challenge: "a".repeat(43), code_challenge_method: "S256" };
  await assert.rejects(auth.approve(q, "write"), /Upstash Redis/);
  const r = await call(handle, KEY, "tools/call", { name: "catat_progres", arguments: { isi: "tes" } });
  assert.match(r.json.result.content[0].text, /Tempat nyimpen belum disetel/);
  const g = text(await call(handle, KEY, "tools/call", { name: "lihat_tujuan", arguments: {} }));
  assert.equal(g.versi, 0);
  assert.match(g.catatan_setup, /belum disetel/);
});
