/*
 * runPhase.js — the run's lifecycle as one named phase (ISM-01, 1.0.9).
 *
 * The run's state lives in a few flags on the service worker's `loader`
 * (running, paused, interrupted, each engine tab's own pause) plus the
 * moment a start is still checking sign-in. Read one at a time they let a
 * second start or a second Resume through; read together here they give one
 * phase, and canRun says which user actions that phase allows.
 *
 *   idle      no run
 *   starting  a start was accepted and is still checking sign-in / opening tabs
 *   running   prompts are being sent
 *   cooling   running, but one engine sits out a usage-limit cooldown
 *   paused    the user paused it
 *   parked    paused by the extension (offline, a tab taken over, a restart)
 */
export const RUN_PHASES = ["idle", "starting", "running", "cooling", "paused", "parked"];

export function runPhase({ running, paused, starting, interrupted, legsPaused } = {}) {
  if (starting) return "starting";
  if (!running) return "idle";
  if (paused) return interrupted ? "parked" : "paused";
  return legsPaused ? "cooling" : "running";
}

const ALLOWED = {
  idle: ["start", "stop"],
  starting: [],
  running: ["pause", "stop"],
  cooling: ["pause", "resume", "stop"],
  paused: ["resume", "stop"],
  parked: ["resume", "stop"],
};

export function canRun(phase, event) {
  return (ALLOWED[phase] || []).includes(event);
}
