/*
 * run-check.test.mjs — does a run agree with itself (1.4.0, lib/runCheck.js)?
 *
 * The owner asked for checks that hold for any industry while engines keep
 * changing, so the same faults are planted in five unlike subjects, and
 * ordinary change between two runs must stay quiet.
 */
import { checkRun } from "../src/lib/runCheck.js";
import { readFileSync } from "node:fs";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const run = { id: "r2", engines: ["gemini"], promptIds: [] };
const SUBJECTS = {
  "bank accounts": { cards: 0, places: 0 }, hotels: { cards: 0, places: 0.9 }, "team software": { cards: 0.05, places: 0 },
  "clinic visits": { cards: 0, places: 0.4 }, "body lotions": { cards: 0.95, places: 0 },
};
function make(subject, runId = "r2", n = 40) {
  const s = SUBJECTS[subject];
  return Array.from({ length: n }, (_, i) => {
    const words = Array.from({ length: 60 + Math.floor(rnd() * 60) }, () => `w${Math.floor(rnd() * 900)}`).join(" ");
    const text = `About ${subject} ${i}: ${words}.`;
    return { captureId: `${runId}-${i}`, platform: "gemini", userPrompt: `${subject} question number ${i}`, answerText: text, answerChars: text.length, capturedAt: i * 60000,
      searched: true, sources: [{ url: `https://s${i}.example/p`, outcome: "cited" }], products: rnd() < s.cards ? [{ name: "x" }] : [], places: rnd() < s.places ? [{ name: "x" }] : [], images: [],
      brandMentions: [{ brand: "Zento", count: 1, firstIndex: 0 }], platformSpecific: {}, geo: { profileId: "p", runId, promptId: `q${i}` } };
  });
}
const codes = (c, id) => ((c.answers.find((a) => a.captureId === id) || {}).reasons || []).map((r) => r.code);

for (const subject of Object.keys(SUBJECTS)) {
  console.log(`\n${subject}`);
  const prompts = make(subject).map((r) => ({ id: r.geo.promptId, text: r.userPrompt }));
  const go = (records, previous = []) => checkRun({ run, records, previous, prompts, brands: [{ name: "Zento" }] });
  const clean = go(make(subject), make(subject, "r1"));
  check("a sound run is all good", clean.counts.good === 40 && !clean.engines[0].drops.length, JSON.stringify(clean.answers.slice(0, 3)));
  const bad = make(subject);
  bad[3].answerText = bad[3].userPrompt; bad[3].answerChars = 20;
  bad[5].userPrompt = "something else entirely";
  bad[7].answerText = bad[8].answerText;
  bad[9].answerText = "Sorry."; bad[9].answerChars = 6;
  bad[11].answerText += " [[cite:https://gone.example/a]]";
  bad[13].answerChars = 0; bad[13].answerText = ""; bad[13].places = []; bad[13].products = [];
  bad[15].platformSpecific = { pageCopy: true };
  for (let i = 28; i < 40; i++) bad[i].sources = [];
  const c = go(bad);
  const has = (i, code) => codes(c, `r2-${i}`).includes(code);
  check("the question back, an empty answer: ask again", c.counts.again === 2 && has(3, "echo") && has(13, "empty"), JSON.stringify(c.counts));
  check("another question's answer, a copy, a stub, a lost page, a page-only read: look at it", has(5, "other-question") && has(7, "same-answer") && has(9, "short") && has(11, "cite-missing") && has(15, "page-only"));
  check("twelve answers in a row that lost their pages", c.engines[0].drops.some((d) => d.part === "pages" && d.missing === 12) && has(28, "gap") && !has(27, "gap"), JSON.stringify(c.engines[0].drops));
  const next = make(subject).map((r) => ({ ...r, sources: [] }));
  check("a whole run that lost them, against the run before", go(next, make(subject, "r1")).engines[0].drops.some((d) => d.part === "pages" && d.basis === "last run"));
}

console.log("\nit doesn't cry wolf");
{
  let loud = 0;
  for (let k = 0; k < 200; k++) {
    const flip = (r) => { for (const f of ["sources", "products", "places"]) if (rnd() < 0.15) r[f] = r[f].length ? [] : [{ url: "https://n.example/", name: "n", outcome: "cited" }]; return r; };
    if (checkRun({ run, records: make("hotels").map(flip), previous: make("hotels", "r1").map(flip) }).engines[0].drops.length) loud++;
  }
  check("200 pairs of runs with ordinary change: at most 2 alarms", loud <= 2, String(loud));
  const three = checkRun({ run: { ...run, promptIds: ["q0", "q99"] }, records: make("hotels", "r2", 1) });
  check("a tiny run is judged on facts only; what never came is counted", three.counts.asked === 2 && three.counts.again === 1 && three.answers[0].reasons[0].code === "missing", JSON.stringify(three));
}

console.log("\nno subject, site or limit is written into it");
{
  const src = ["runCheck.js", "answerCheck.js"].map((f) => readFileSync(new URL(`../src/lib/${f}`, import.meta.url), "utf8")).join("");
  check("no list of sites or subjects", !/new Set\(\[\s*"/.test(src) && !/amazon|reddit|₹|\$\d/i.test(src));
}

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
