/* handoff-check.test.mjs: a change without a HANDOFF.md entry is refused.
 * Run: node test/handoff-check.test.mjs */
import { readFileSync } from "node:fs";
import { handoffProblems } from "../scripts/check-handoff.mjs";

let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const doc = (log, v = "1.0.0", tail = "") => `# H\n\nCurrent version: ${v}\n\n## Change log\n\n${log}\n\n## Other\n${tail}`;
const A = "### 2026-01-01 · 1.0.0 · a\n- first";
const B = "### 2026-01-02 · 1.0.0 · b\n- second\n\n" + A;
const run = (o) => handoffProblems({ version: "1.0.0", files: ["src/a.js", "HANDOFF.md"], before: doc(A), after: doc(B), ...o });

check("a change with a new entry passes", run({}).length === 0, run({}).join());
check("a change without HANDOFF.md fails", run({ files: ["src/a.js"], after: doc(A) }).length === 1);
check("a HANDOFF.md edit outside the log fails", run({ after: doc(A, "1.0.0", "edited") }).length === 1);
check("a wrong version fails", run({ after: doc(B, "0.9.0") }).some((p) => /0\.9\.0/.test(p)));
check("no log section fails", run({ after: "Current version: 1.0.0" }).length === 1);
check("Windows line endings read the same", run({ after: doc(B).replace(/\n/g, "\r\n") }).length === 0);
check("nothing changed, nothing to say", handoffProblems({ files: [] }).length === 0);

const real = readFileSync(new URL("../HANDOFF.md", import.meta.url), "utf8");
const version = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8")).version;
const r = handoffProblems({ files: ["HANDOFF.md"], before: "", after: real, version });
check("this repository's HANDOFF.md is valid", r.length === 0, r.join());
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
