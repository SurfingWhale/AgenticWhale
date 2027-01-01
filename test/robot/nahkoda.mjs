// Robot click-through of the navigator, in a real browser, against the local
// preview (npm run preview with AW_STORE=memory). Runs in GitHub Actions
// (.github/workflows/robot.yml); this sandbox has no browser.
//   BASE=http://localhost:4173 PW=... KEY=... node test/robot/nahkoda.mjs
// Uses sample goals only: this repository and its Action logs are public.
import { chromium, devices } from "playwright";
import crypto from "node:crypto";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:4173";
const PW = process.env.PW, KEY = process.env.KEY;
const SHOTS = "shots";
mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const mcp = (token, method, params) => fetch(`${BASE}/api/mcp`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
const tool = async (token, name, args) => JSON.parse((await (await mcp(token, "tools/call", { name, arguments: args })).json()).result.content[0].text);

// Sample goals: 14 of them, so the goals box has to scroll inside.
const sample = Array.from({ length: 12 }, (_, i) => ({ id: `contoh-${i + 1}`, judul: `Tujuan contoh nomor ${i + 1}`, prioritas: (i % 3) + 1, sumber: "dia", langkah_berikut: `Langkah contoh ${i + 1}` }));
sample.push({ id: "tenggat-lewat", judul: "Kirim laporan contoh", prioritas: 2, sumber: "dia", tenggat: "2026-12-01", langkah_berikut: "Kirim laporannya" });
sample.push({ id: "ide-ai", judul: "Ide dari AI", prioritas: 1, langkah_berikut: "Coba ide ini" });
const added = await tool(KEY, "ubah_tujuan", { versi: 0, tambah: sample, alasan: "robot" });
check(added.versi === 1, "MCP owner key adds 14 sample goals");
await tool(KEY, "pasang_fokus", { versi: 1, tujuan_id: "contoh-5", alasan: "tes robot" });
await tool(KEY, "catat_progres", { tujuan_id: "contoh-2", isi: "robot nyatet progres" });

const browser = await chromium.launch();
for (const [name, opts] of [["hp", devices["iPhone 13"]], ["desktop", { viewport: { width: 1280, height: 900 } }]]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // 404 on login-options = "no Face ID on this device yet", expected here.
  page.on("response", (r) => { if (r.status() >= 400 && !/\/login\?|\/api\/mcp$|\/api\/auth\/passkey\?step=login-options/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });

  await page.goto(`${BASE}/`);
  check(page.url().includes("/login"), `${name}: not logged in goes to login`);
  await page.fill("#password", PW);
  await page.click("button[type=submit]");
  await page.waitForSelector("text=Fokus hari ini");
  await page.waitForSelector(".aw-focus .aw-rank", { timeout: 20000 });
  const first = await page.locator(".aw-focus .aw-focus-row").first().innerText();
  check(/Langkah contoh 5/.test(first) && /Fokus lo/.test(first), `${name}: pinned goal is first (${first.split("\n")[0]})`);
  const focusText = await page.locator(".aw-focus").innerText();
  check(/Kirim laporannya/.test(focusText) && /lewat/.test(focusText), `${name}: overdue goal is in the list with its reason`);

  // Fixed-height boxes that scroll inside, same size side by side.
  const box = await page.evaluate(() => {
    const lists = [...document.querySelectorAll(".aw-list")].map((l) => ({ h: l.getBoundingClientRect().height, sh: l.scrollHeight, ch: l.clientHeight, ov: getComputedStyle(l).overflowY }));
    const w = Math.min(window.innerWidth, screen.width);
    const mine = [...document.querySelectorAll(".aw-nav-grid *, [aria-label='Akses AI'] *")];
    const wideMine = mine.filter((el) => el.getBoundingClientRect().right > w + 1).length;
    const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > w + 1 && el.getBoundingClientRect().width > 0)
      .slice(-5).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} ${Math.round(el.getBoundingClientRect().right)}px`);
    return { lists, doc: document.documentElement.scrollWidth, win: w, wide, wideMine };
  });
  const goalsBox = box.lists[1];
  check(goalsBox.sh > goalsBox.ch && goalsBox.ov === "auto", `${name}: goals box scrolls inside (${goalsBox.sh}px in ${goalsBox.ch}px)`);
  check(Math.abs(box.lists[0].h - box.lists[1].h) < 1, `${name}: Fokus and Tujuan boxes are the same height (${box.lists[0].h}/${box.lists[1].h})`);
  check(box.wideMine === 0, `${name}: the new boxes stay inside the screen`);
  if (box.doc > box.win + 1) console.log(`info ${name}: page is ${box.doc}px on a ${box.win}px screen, from: ${box.wide.join(", ")}`);
  await page.screenshot({ path: `${SHOTS}/${name}-1-dashboard.png`, fullPage: true });

  if (name === "hp") {
    // Tahan a goal, approve the AI's proposal.
    const row = page.locator(".aw-goal", { hasText: "Tujuan contoh nomor 1" }).first();
    await row.locator("button", { hasText: "Tahan" }).click();
    await page.locator(".aw-goal.is-ditahan", { hasText: "Tujuan contoh nomor 1" }).first().waitFor();
    check(true, "hp: Tahan puts the goal on hold");
    const ide = page.locator(".aw-goal", { hasText: "Ide dari AI" });
    check(await ide.locator("text=Usulan AI").count() === 1, "hp: AI proposal is marked Usulan AI");
    await ide.locator("button", { hasText: "Setujui" }).click();
    await page.locator(".aw-goal", { hasText: "Ide dari AI" }).locator("text=Usulan AI").waitFor({ state: "detached" });
    check(true, "hp: Setujui makes it his");
    const hist = await tool(KEY, "riwayat", {});
    check(hist.perubahan_tujuan.some((c) => c.by === "Fauzy (dashboard)"), "dashboard changes land in the history");

    // OAuth like Claude does it: register, consent page, Izinin, token, tools.
    const reg = await (await fetch(`${BASE}/api/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }) })).json();
    const verifier = crypto.randomBytes(32).toString("base64url");
    const q = { client_id: reg.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code", code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "robot", resource: `${BASE}/api/mcp` };
    let landed = "";
    await page.route("https://claude.ai/**", (r) => { landed = r.request().url(); return r.fulfill({ status: 200, body: "ok" }); });
    await page.goto(`${BASE}/oauth/authorize?${new URLSearchParams(q)}`);
    await page.waitForSelector("#allow", { state: "visible" });
    check(/Izinin Claude\?/.test(await page.locator("#title").innerText()), "hp: consent page names Claude");
    await page.screenshot({ path: `${SHOTS}/hp-2-izinin.png`, fullPage: true });
    await page.click("#allow");
    await page.waitForURL((u) => u.host === "claude.ai");
    const code = new URL(landed).searchParams.get("code");
    check(Boolean(code) && new URL(landed).searchParams.get("state") === "robot", "hp: Izinin sends a code back to Claude");
    const tok = await (await fetch(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: q.client_id, redirect_uri: q.redirect_uri, resource: q.resource }) })).json();
    const focus = await tool(tok.access_token, "fokus_sekarang", { batas: 3 });
    check(focus.fokus[0]?.tujuan_id === "contoh-5", "Claude's token answers fokus_sekarang");
    await page.goto(`${BASE}/`);
    const grant = page.locator(".aw-row", { hasText: "Terakhir dipakai" }).first();
    await grant.waitFor();
    check(/Claude/.test(await grant.innerText()), "hp: Akses AI lists Claude");
    await page.screenshot({ path: `${SHOTS}/hp-3-akses-ai.png`, fullPage: true });
    await grant.locator("button", { hasText: "Putus" }).click();
    await page.waitForSelector("text=Kunci pemilik");
    await page.locator(".aw-row", { hasText: "Terakhir dipakai" }).first().waitFor({ state: "detached" });
    check((await mcp(tok.access_token, "tools/list")).status === 401, "hp: Putus stops Claude's token at once");
  }
  await page.goto(`${BASE}/`);
  await page.waitForSelector(".aw-focus .aw-rank", { timeout: 20000 });
  await page.screenshot({ path: `${SHOTS}/${name}-4-akhir.png`, fullPage: true });
  check(errors.length === 0, `${name}: no browser errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
