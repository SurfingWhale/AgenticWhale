// Live news from Sales Pal, FinWhale and Vibing Director, with fake answers.
import test from "node:test";
import assert from "node:assert/strict";
import { salespal, finwhale, vibing, STATUS_PATH } from "../gateway/sources.mjs";
import { verify } from "../gateway/sign.mjs";

const SECRET = "p".repeat(40);
const res = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

test("Sales Pal: version and lead counts, the status request is signed", async () => {
  process.env.SALESPAL_INBOUND_SECRET = SECRET;
  let signedOk = false;
  const fake = async (url, opts) => {
    if (url.endsWith("/api/version")) return res(200, { version: "abc1234" });
    if (url.endsWith(STATUS_PATH)) {
      signedOk = verify(SECRET, `GET ${STATUS_PATH}`, opts.headers["X-AW-Timestamp"], opts.headers["X-AW-Signature"]) === "";
      return res(200, { inbound: { last24h: 2, last7d: 9, lastAt: "2026-12-26T09:00:00Z", bySite: { visufavor: 5, portfolio: 3, "untmd-sports": 1 } } });
    }
    throw new Error(url);
  };
  const s = await salespal({ fetchImpl: fake });
  assert.equal(signedOk, true, "request carries a valid AgenticWhale signature");
  assert.equal(s.state, "ok");
  const f = Object.fromEntries(s.facts.map((x) => [x.label, x.value]));
  assert.equal(f["Versi live"], "abc1234");
  assert.equal(f["Lead masuk 24 jam"], "2");
  assert.equal(f["Paling banyak (7 hari)"], "visufavor 5, portfolio 3, untmd-sports 1");
  assert.ok(!JSON.stringify(s).includes(SECRET));
});

test("Sales Pal: says what is missing instead of failing", async () => {
  process.env.SALESPAL_INBOUND_SECRET = SECRET;
  let s = await salespal({ fetchImpl: async (url) => (url.endsWith("/api/version") ? res(200, { version: "x" }) : res(404, {})) });
  assert.equal(s.state, "partial");
  assert.match(s.note, /rute status/);
  delete process.env.SALESPAL_INBOUND_SECRET;
  s = await salespal({ fetchImpl: async () => res(200, { version: "x" }) });
  assert.match(s.note, /SALESPAL_INBOUND_SECRET/);
  s = await salespal({ fetchImpl: async () => { throw new TypeError("fetch failed"); } });
  assert.equal(s.state, "down");
});

test("FinWhale: app and AI connector, nothing about money", async () => {
  const s = await finwhale({ fetchImpl: async (url) => (url.includes("oauth-protected-resource") ? res(200, { resource: "x" }) : res(200)) });
  assert.equal(s.state, "ok");
  assert.deepEqual(s.facts.map((f) => f.value), ["Nyala", "Nyala"]);
  const down = await finwhale({ fetchImpl: async () => res(503) });
  assert.equal(down.state, "down");
});

test("Vibing Director: needs a token, then lists skills and the last update", async () => {
  delete process.env.AW_GITHUB_TOKEN;
  assert.equal((await vibing({ fetchImpl: async () => res(200, []) })).state, "not set up");
  process.env.AW_GITHUB_TOKEN = "ghp_test";
  let auth = "";
  const fake = async (url, opts) => {
    auth = opts.headers.Authorization;
    if (url.endsWith("/contents/skills")) return res(200, [{ type: "dir", name: "lead-intake" }, { type: "dir", name: "mcp-connector" }, { type: "file", name: "README.md" }]);
    return res(200, [{ commit: { message: "skills: lead-intake v2\n\nbody", committer: { date: "2026-12-26T08:00:00Z" } } }]);
  };
  const s = await vibing({ fetchImpl: fake });
  assert.equal(auth, "Bearer ghp_test");
  assert.equal(s.state, "ok");
  const f = Object.fromEntries(s.facts.map((x) => [x.label, x.value]));
  assert.equal(f.Skill, "2");
  assert.equal(f["Isi update"], "skills: lead-intake v2");
  const bad = await vibing({ fetchImpl: async () => res(401, {}) });
  assert.equal(bad.state, "down");
  delete process.env.AW_GITHUB_TOKEN;
});
