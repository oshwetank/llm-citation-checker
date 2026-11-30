/*
 * run-phase.test.mjs — the run's phases and which actions each allows
 * (src/lib/runPhase.js, ISM-01, 1.0.9).
 * Run: node test/run-phase.test.mjs
 */
import { runPhase, canRun, RUN_PHASES } from "../src/lib/runPhase.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("phases from the run's flags");
check("nothing set: idle", runPhase({}) === "idle");
check("a start still checking sign-in: starting, whatever else is set", runPhase({ starting: true }) === "starting" && runPhase({ starting: true, running: true }) === "starting");
check("running", runPhase({ running: true }) === "running");
check("one engine sitting out a cooldown: cooling", runPhase({ running: true, legsPaused: true }) === "cooling");
check("paused by the user", runPhase({ running: true, paused: true }) === "paused");
check("paused by the extension (offline, tab taken, restart): parked", runPhase({ running: true, paused: true, interrupted: { reason: "offline" } }) === "parked");
check("paused flag without a run is still idle", runPhase({ paused: true }) === "idle");

console.log("\nwhat each phase allows");
const table = {
  idle: { start: true, pause: false, resume: false, stop: true },
  starting: { start: false, pause: false, resume: false, stop: false },
  running: { start: false, pause: true, resume: false, stop: true },
  cooling: { start: false, pause: true, resume: true, stop: true },
  paused: { start: false, pause: false, resume: true, stop: true },
  parked: { start: false, pause: false, resume: true, stop: true },
};
check("the table covers every phase", RUN_PHASES.every((p) => table[p]) && Object.keys(table).length === RUN_PHASES.length);
const wrong = [];
for (const phase of RUN_PHASES) for (const [ev, want] of Object.entries(table[phase])) if (canRun(phase, ev) !== want) wrong.push(`${phase}+${ev}`);
check("every phase × action pair matches", !wrong.length, wrong.join(", "));
check("a second start is refused while one is starting or running", !canRun("starting", "start") && !canRun("running", "start") && !canRun("paused", "start"));
check("an unknown phase or action allows nothing", !canRun("nope", "start") && !canRun("idle", "nope"));

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
