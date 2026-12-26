// node --test test/  — no packages needed.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { validateLead, looksLikeSpam } from "../gateway/lead-v1.mjs";
import { sign, verify } from "../gateway/sign.mjs";
import { reset } from "../gateway/limit.mjs";
import { handle } from "../gateway/handle.mjs";

const SITE_SECRET = "site-secret-for-tests-only-0123456789";
const SP_SECRET = "salespal-secret-for-tests-only-012345";
const good = () => ({ v: 1, site: "untmd-sports", siteUrl: "https://untmd-sports.vercel.app/", contact: { name: "Rani", whatsapp: "0812 3456 7890" }, answers: { need: "Sesi 2 Jam", message: "Mau foto padel Sabtu" } });

function req(body, { site = "untmd-sports", secret = SITE_SECRET, ts, ip = "1.2.3.4" } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("http://aw.test/api/leads", { method: "POST", headers: { "Content-Type": "application/json", "X-AW-Site": site, "X-AW-Client-IP": ip, ...sign(secret, raw, ts) }, body: raw });
}

test("lead v1: keeps known keys, trims, needs a way to reach them", () => {
  const r = validateLead({ ...good(), contact: { name: "  Rani ", email: "rani@contoh.id" } });
  assert.equal(r.ok, true); assert.equal(r.lead.contact.name, "Rani");
  assert.equal(validateLead({ ...good(), contact: { name: "A" } }).ok, false);
  assert.equal(validateLead({ ...good(), admin: true }).ok, false);
  assert.equal(validateLead({ ...good(), site: "evil" }).ok, false);
  assert.equal(validateLead({ ...good(), answers: { message: "x".repeat(601) } }).ok, false);
  assert.equal(validateLead({ ...good(), answers: { password: "x" } }).ok, false);
  assert.equal(validateLead({ ...good(), offer: { code: "X", kind: "discount", value: 500 } }).ok, false);
  assert.match(looksLikeSpam({ answers: { message: "http://a http://b http://c" }, contact: {} }), /links/);
});

test("signature: right secret passes, old or wrong is refused", () => {
  const h = sign("s".repeat(30), "body", 1000);
  assert.equal(verify("s".repeat(30), "body", h["X-AW-Timestamp"], h["X-AW-Signature"], 1000), "");
  assert.equal(verify("s".repeat(30), "body2", h["X-AW-Timestamp"], h["X-AW-Signature"], 1000), "bad signature");
  assert.equal(verify("s".repeat(30), "body", h["X-AW-Timestamp"], h["X-AW-Signature"], 2000), "timestamp too far from now");
  assert.equal(verify("short", "body", h["X-AW-Timestamp"], h["X-AW-Signature"], 1000), "not configured");
});

test("end to end over HTTP: site -> AgenticWhale -> a stand-in SalesPal", async (t) => {
  // A stand-in for SalesPal's /api/inbound that checks AgenticWhale's signature.
  const got = [];
  const sp = createServer(async (rq, rs) => {
    let raw = ""; for await (const c of rq) raw += c;
    const bad = verify(SP_SECRET, raw, rq.headers["x-aw-timestamp"], rq.headers["x-aw-signature"]);
    if (bad) { rs.writeHead(401).end(JSON.stringify({ error: bad })); return; }
    const b = JSON.parse(raw); const dup = got.some((g) => g.id === b.id); if (!dup) got.push(b);
    rs.writeHead(dup ? 200 : 201, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: true, duplicate: dup }));
  });
  await new Promise((r) => sp.listen(0, r));
  t.after(() => sp.close());
  process.env.SALESPAL_INBOUND_URL = `http://127.0.0.1:${sp.address().port}/api/inbound`;
  process.env.SALESPAL_INBOUND_SECRET = SP_SECRET;
  process.env.AW_SITE_SECRET_UNTMD_SPORTS = SITE_SECRET;
  reset();

  const body = { kind: "lead", id: "test_lead_0001", lead: good() };
  let res = await handle(req(body));
  assert.equal(res.status, 202, await res.clone().text());
  assert.equal(got.length, 1); assert.equal(got[0].lead.contact.name, "Rani");

  res = await handle(req(body));   // the same id again: one lead, not two
  assert.equal((await res.json()).duplicate, true); assert.equal(got.length, 1);

  assert.equal((await handle(req(body, { secret: "wrong-secret-wrong-secret-0000" }))).status, 401);
  assert.equal((await handle(req(body, { ts: Math.floor(Date.now() / 1000) - 3600 }))).status, 401);
  assert.equal((await handle(req({ ...body, lead: { ...good(), site: "visufavor" } }))).status, 403, "a site cannot send another site's lead");
  assert.equal((await handle(req(body, { site: "visufavor" }))).status, 503, "visufavor has no secret here");
  assert.equal((await handle(req({ ...body, kind: "nope" }))).status, 400);
  assert.equal((await handle(req({ ...body, id: "x" }))).status, 400);

  // Spam is answered like success, so a bot learns nothing, and never routed.
  res = await handle(req({ kind: "lead", id: "test_spam_0001", lead: { ...good(), answers: { message: "http://a.co http://b.co http://c.co" } } }));
  assert.equal(res.status, 202); assert.equal(got.length, 1);

  // One visitor address: eight in ten minutes.
  reset();
  let last = 0;
  for (let i = 0; i < 9; i++) last = (await handle(req({ kind: "lead", id: `burst_${String(i).padStart(4, "0")}`, lead: { ...good(), contact: { name: "B", email: `b${i}@contoh.id` } } }, { ip: "9.9.9.9" }))).status;
  assert.equal(last, 429);
});

test("destination down: the site hears 502, not success", async () => {
  process.env.SALESPAL_INBOUND_URL = "http://127.0.0.1:9/api/inbound";
  reset();
  const res = await handle(req({ kind: "lead", id: "test_down_0001", lead: good() }));
  assert.equal(res.status, 502);
});

test("public GET says only that the door exists; a big body is refused unread", async () => {
  const { status } = await import("../gateway/handle.mjs");
  assert.deepEqual(await (await status()).json(), { endpoint: "POST /api/leads" });
  const res = await handle(new Request("https://aw.test/api/leads", { method: "POST", body: "x", headers: { "content-length": "9000" } }));
  assert.equal(res.status, 413);
});
