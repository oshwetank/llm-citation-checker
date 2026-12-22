/*
 * retry-order.test.mjs — a retried run is marked running before the runner
 * starts (1.4.0).
 *
 * geoRunRetry started the runner, then wrote the run's status. A status read
 * in between saw the runner going and its run still "stopped": CI's
 * campaign-run-ui failed on it ("into the same campaign run", 22 Dec 2026),
 * and the board could show the run as stopped for that moment. On 1.3.0 this
 * fails: the write comes after loaderStart.
 */
import { readFileSync } from "node:fs";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
const fn = (bg.match(/async function geoRunRetry[\s\S]*?\n}\n/) || [""])[0];
const mark = fn.indexOf('status: "running"');
const start = fn.indexOf("await loaderStart(");
console.log("\nretrying a run");
check("geoRunRetry is found", !!fn && start > 0);
check("the run is marked running before the runner starts", mark > 0 && mark < start, `mark at ${mark}, start at ${start}`);
check("and put back when the start is refused", /if \(!res\.ok\) \{ await db\.put\("geoRuns", run\); return res; \}/.test(fn));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
