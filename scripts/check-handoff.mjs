#!/usr/bin/env node
/*
 * HANDOFF.md is updated with every change, by any person or tool (asked by
 * the owner, 4 Dec 2026: its "where things stand" had stopped at 1.0.8 while
 * the code was at 1.1.4).
 *
 *   node scripts/check-handoff.mjs --staged        before a commit (.githooks/pre-commit)
 *   node scripts/check-handoff.mjs --base <ref>    a branch against <ref> (CI)
 *
 * Fails when files changed and HANDOFF.md didn't, when no change-log entry
 * was added, or when its version isn't manifest.json's.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ENTRY = /^### \d{4}-\d{2}-\d{2} · /;

/** The problems with a change, as sentences. [] when there are none. */
export function handoffProblems({ files = [], before = "", after = "", version = "" }) {
  const out = [];
  if (!files.length) return out;
  if (!files.includes("HANDOFF.md")) {
    out.push("HANDOFF.md was not updated. Add a change-log entry, and correct Current state.");
  } else {
    const lines = (t) => t.split(/\r?\n/);
    const section = (t) => { const l = lines(t), i = l.indexOf("## Change log"); if (i < 0) return null; const j = l.findIndex((x, k) => k > i && /^## /.test(x)); return l.slice(i + 1, j < 0 ? undefined : j).map((x) => x.trimEnd()).filter(Boolean); };
    const now = section(after), had = new Set(section(before) || []);
    if (!now) out.push('HANDOFF.md has no "## Change log" section.');
    else if (!now.some((l) => !had.has(l))) out.push("HANDOFF.md changed, but nothing was added to its change log.");
    else if (!now.some((l) => ENTRY.test(l))) out.push('The change log has no entry like "### 2026-12-04 · 1.1.4 · who".');
  }
  const said = (after.match(/^Current version: (\S+)/m) || [])[1];
  if (said !== version) out.push(`HANDOFF.md says version ${said || "(none)"}; manifest.json says ${version}.`);
  return out;
}

const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const show = (ref) => { try { return git("show", ref); } catch (_) { return ""; } };

function main(argv) {
  const at = argv.indexOf("--base");
  const staged = argv.includes("--staged");
  if (!staged && (at < 0 || !argv[at + 1])) { console.error("Use --staged, or --base <ref>."); return 2; }
  let files, before, after, manifest;
  if (staged) {
    files = git("diff", "--cached", "--name-only"); before = show("HEAD:HANDOFF.md"); after = show(":HANDOFF.md"); manifest = show(":manifest.json");
  } else {
    const base = git("merge-base", argv[at + 1], "HEAD").trim();
    files = git("diff", "--name-only", base, "HEAD"); before = show(`${base}:HANDOFF.md`); after = readFileSync("HANDOFF.md", "utf8"); manifest = readFileSync("manifest.json", "utf8");
  }
  const problems = handoffProblems({ files: files.split("\n").filter(Boolean), before, after, version: JSON.parse(manifest).version });
  for (const p of problems) console.error((process.env.CI ? "::error file=HANDOFF.md::" : "✗ ") + p);
  if (!problems.length) console.log("HANDOFF.md is up to date with this change.");
  return problems.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
