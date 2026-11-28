/*
 * modules-parse.test.mjs — every script the extension loads parses as the
 * browser parses it (an ES module). 1.0.8: a line break written into a
 * string in ui/campaignView.js left the whole panel blank, and no unit test
 * loads that file. Run: node test/modules-parse.test.mjs
 */
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [];
const walk = (d) => { for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".js")) files.push(p); } };
walk("src"); walk("ui");
const dir = mkdtempSync(join(tmpdir(), "cito-parse-"));
let failures = 0;
for (const f of files) {
  const tmp = join(dir, "m.mjs");
  writeFileSync(tmp, readFileSync(join(ROOT, f)));
  const r = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8" });
  if (r.status !== 0) { failures++; console.log(`  ✗ ${f}  ${(r.stderr || "").split("\n").slice(0, 3).join(" | ")}`); }
}
rmSync(dir, { recursive: true, force: true });
console.log(`${files.length} files parsed`);
if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("all passed");
