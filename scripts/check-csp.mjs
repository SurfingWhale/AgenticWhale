// After the build: every inline <script> in the built pages must be allowed
// by its hash in vercel.json's Content-Security-Policy. If VitePress changes
// one of its small inline scripts, the build fails here instead of the live
// site silently breaking. Fix: run `node scripts/check-csp.mjs --print` and
// put the printed hashes in vercel.json.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const DIST = "docs/.vitepress/dist";
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

export function inlineHashes(html) {
  const out = new Set();
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1].trim()) out.add(`'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  }
  return out;
}

const found = new Set();
for (const f of walk(DIST).filter((f) => f.endsWith(".html"))) for (const h of inlineHashes(readFileSync(f, "utf8"))) found.add(h);

if (process.argv.includes("--print")) { console.log([...found].sort().join(" ")); process.exit(0); }

const cfg = JSON.parse(readFileSync("vercel.json", "utf8"));
const csp = cfg.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy")?.value || "";
const missing = [...found].filter((h) => !csp.includes(h));
if (missing.length) {
  console.error(`CSP check failed: ${missing.length} inline script(s) not allowed by vercel.json:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}
console.log(`CSP check ok: ${found.size} inline script hash(es) allowed.`);
