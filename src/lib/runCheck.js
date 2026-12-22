/*
 * runCheck.js — does a run's data agree with itself (1.4.0)?
 *
 * Asked by the owner (22 Dec 2026): checks that hold for any industry, while
 * the engines keep changing. So nothing here knows a subject, a site, a price
 * or how an engine "should" answer. Three kinds of check only:
 *   1. facts true of every answer: it is not its question, it belongs to the
 *      prompt it is filed under, the pages it cites are among its pages;
 *   2. a run against itself: an answer far shorter than the same engine's
 *      others, or a stretch of answers that all lost something the rest have;
 *   3. a run against the one before, prompt by prompt: an engine that stopped
 *      giving pages, cards, places or searches it gave the last time.
 * 2 and 3 are judged by chance, not by a limit someone chose: a drop is
 * reported when luck would hardly produce it for that many answers.
 *
 * Pure: records in, a report out. It changes no number.
 */
import { brandPresence, usageLimitOf } from "./geo.js";
import { brandNames } from "./brandNames.js";
import { hasAnswer, isEcho, pageOnly } from "./answerCheck.js";

const flat = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, "");
const CITE_RE = /\[\[cite:(https?:\/\/[^\]\s]+)\]\]/g;
const noCites = (s) => String(s || "").replace(/\[\[cite:[^\]]*\]\]/g, "");
const pageKey = (u) => String(u || "").toLowerCase().replace(/^https?:\/\/(?:www\.)?/, "").replace(/#.*$/, "").replace(/[?&](?:utm_[^&]*|srsltid=[^&]*)/g, "").replace(/[/?]+$/, "");
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/* What an answer can hold, whatever it is about. */
export const PARTS = [
  ["pages", "pages", (r) => (r.sources || []).length > 0],
  ["cited", "cited pages", (r) => (r.sources || []).some((s) => s.outcome === "cited")],
  ["cards", "product cards", (r) => (r.products || []).length > 0],
  ["places", "map places", (r) => (r.places || []).length > 0],
  ["images", "images", (r) => (r.images || []).length > 0],
  ["searches", "its searches", (r) => Object.values(r.fanout || {}).some((v) => Array.isArray(v) && v.length > 0)],
  ["brands", "names of brands", (r) => (r.brandMentions || []).length > 0],
];

/* Luck: how likely `lost` or more of (lost + gained) changes fall one way when both ways are equal. */
function tail(lost, gained) {
  const n = lost + gained;
  let c = Math.pow(0.5, n), p = 0; // C(n,0)/2^n; run sizes stay far under where this underflows
  for (let k = 0; k <= gained; k++) { p += c; c = c * (n - k) / (k + 1); }
  return p;
}
// One chance in a thousand per engine and run, shared by the parts looked at.
const RARE = 0.001 / PARTS.length;

/** Did an engine stop giving something, against the run before? Same prompts, side by side. */
export function lostSince(now, before) {
  const was = new Map(before.map((r) => [r.geo.promptId, r]));
  const pairs = now.filter((r) => was.has(r.geo.promptId)).map((r) => [was.get(r.geo.promptId), r]);
  const out = [];
  for (const [id, label, has] of PARTS) {
    const had = pairs.filter(([a]) => has(a)).length, has2 = pairs.filter(([, b]) => has(b)).length;
    const lost = pairs.filter(([a, b]) => has(a) && !has(b)).length, gained = pairs.filter(([a, b]) => !has(a) && has(b)).length;
    // 900 paired answers at most: 0.5^n is exact enough well past that.
    if (lost > gained && lost + gained <= 1000 && tail(lost, gained) < RARE && has2 < had * 0.75) out.push({ part: id, label, had, has: has2, of: pairs.length, basis: "last run" });
  }
  return out;
}

/** A stretch of the run, in the order asked, where something every other answer tends to have is missing. */
export function lostDuring(list) {
  const rows = [...list].sort((a, b) => (a.capturedAt || 0) - (b.capturedAt || 0));
  const out = [];
  for (const [id, label, has] of PARTS) {
    const flags = rows.map(has);
    let best = null, start = 0;
    for (let i = 0; i <= flags.length; i++) {
      if (i < flags.length && !flags[i]) continue;
      if (!best || i - start > best.n) best = { at: start, n: i - start };
      start = i + 1;
    }
    const others = flags.length - (best ? best.n : 0);
    if (!best || best.n < 3 || others < 5) continue;
    const hits = flags.filter(Boolean).length;
    // The longest gap was picked out, so the rest look better than they are: the cautious end of their rate (Wilson, 95%).
    const p = hits / others, z = 1.645, zz = (z * z) / others;
    const rate = (p + zz / 2 - z * Math.sqrt((p * (1 - p)) / others + zz / (4 * others))) / (1 + zz);
    // Anywhere in the run would do, so the chance is taken once per place it could start.
    if (flags.length * Math.pow(1 - Math.min(rate, 0.99), best.n) < RARE) {
      out.push({ part: id, label, missing: best.n, of: rows.length, usual: p, from: rows[best.at].capturedAt || null, ids: rows.slice(best.at, best.at + best.n).map((r) => r.captureId), basis: "this run" });
    }
  }
  return out;
}

/** Answers far shorter than the same engine's others here (on a log scale, by the median's own spread). */
function shortOnes(list) {
  const logs = list.map((r) => Math.log(Math.max(1, r.answerChars || 0)));
  if (logs.length < 12) return new Set();
  const mid = median(logs);
  const spread = Math.max(0.15, 1.4826 * median(logs.map((x) => Math.abs(x - mid))));
  return new Set(list.filter((_, i) => logs[i] < mid - 4 * spread));
}

const says = (a, b) => {
  const x = flat(a), y = flat(b);
  return !x || !y || x === y || x.startsWith(y) || y.startsWith(x);
};

/**
 * @param {object} o
 *   run       the run ({id, engines, promptIds})
 *   records   its records, one per prompt and engine
 *   previous  the records of the run before ([] on a first run)
 *   prompts   tracked prompts ({id, text})
 *   brands    tracked brands (with their other names)
 * @returns {{answers: object[], engines: object[], counts: {good:number, check:number, again:number, asked:number}, firstRun: boolean}}
 *   answers: only the ones that aren't good, each { captureId, promptId, engine, status, reasons: [{code, text}] }
 */
export function checkRun({ run = {}, records = [], previous = [], prompts = [], brands = [] } = {}) {
  const textOf = new Map(prompts.map((p) => [p.id, p.text || ""]));
  const mine = records.filter((r) => r.geo);
  const engineIds = [...new Set([...(run.engines || []), ...mine.map((r) => r.platform)])];
  const flagged = [];
  const engines = [];
  let good = 0, check = 0, again = 0;

  for (const e of engineIds) {
    const list = mine.filter((r) => r.platform === e);
    const ok = list.filter((r) => hasAnswer(r) && !isEcho(r.answerText, r.userPrompt));
    const short = shortOnes(ok.filter((r) => typeof r.answerChars === "number" && r.answerChars > 0));
    const texts = new Map();
    for (const r of ok) {
      const t = flat(noCites(r.answerText));
      if (t.length > 40) texts.set(t, [...(texts.get(t) || []), r]);
    }
    const drops = [...lostSince(ok, previous.filter((r) => r.geo && r.platform === e && hasAnswer(r))), ...lostDuring(ok)];
    const inGap = new Map();
    for (const d of drops) for (const id of d.ids || []) inGap.set(id, [...(inGap.get(id) || []), d]);

    const row = { engine: e, asked: 0, good: 0, check: 0, again: 0, drops: drops.map(({ ids, ...d }) => d) };
    const seen = new Set();
    for (const r of list) {
      seen.add(r.geo.promptId);
      const why = [];
      let status = "good";
      if (!ok.includes(r)) {
        status = "again";
        why.push(isEcho(r.answerText, r.userPrompt) ? { code: "echo", text: "Only the question came back." }
          : usageLimitOf(r) ? { code: "limit", text: "The engine’s usage limit was reached." } : { code: "empty", text: "No answer came back." });
      } else {
        const asked = textOf.get(r.geo.promptId);
        if (asked && r.userPrompt && !says(asked, r.userPrompt)) why.push({ code: "other-question", text: "This answer is to another question." });
        const twin = (texts.get(flat(noCites(r.answerText))) || []).find((x) => x !== r && x.geo.promptId !== r.geo.promptId);
        if (twin) why.push({ code: "same-answer", text: "Word for word the answer to another prompt." });
        if (pageOnly(r)) why.push({ code: "page-only", text: "Read off the page only: its searches, pages read and product cards are unknown." });
        if (short.has(r)) why.push({ code: "short", text: "Far shorter than this engine’s other answers here." });
        const pages = new Set((r.sources || []).map((s) => pageKey(s.url)));
        const lostPages = new Set([...String(r.answerText || "").matchAll(CITE_RE)].map((m) => pageKey(m[1])).filter((u) => !pages.has(u)));
        if (lostPages.size) why.push({ code: "cite-missing", text: `It cites ${lostPages.size} ${lostPages.size === 1 ? "page" : "pages"} missing from its list.` });
        // A second, looser reading of the names: letters only, spaces and marks ignored.
        const loose = flat(noCites(r.answerText).replace(/https?:\/\/\S+/g, " "));
        const pres = loose ? brandPresence(r, brands) : [];
        brands.forEach((b, i) => {
          if (pres[i] && !pres[i].present && brandNames(b).some((n) => flat(n).length >= 7 && loose.includes(flat(n)))) why.push({ code: "name-missed", text: `“${b.name}” seems to be in the text but isn’t counted.`, brand: b.name });
        });
        for (const d of inGap.get(r.captureId) || []) why.push({ code: "gap", text: `One of ${d.missing} answers in a row without ${d.label}.`, part: d.part });
        if (why.length) status = "check";
      }
      row[status]++;
      if (status !== "good") flagged.push({ captureId: r.captureId, promptId: r.geo.promptId, engine: e, status, reasons: why });
    }
    for (const id of (run.engines || []).includes(e) ? run.promptIds || [] : []) {
      if (seen.has(id)) continue;
      row.again++;
      flagged.push({ captureId: null, promptId: id, engine: e, status: "again", reasons: [{ code: "missing", text: "No answer was captured." }] });
    }
    row.asked = row.good + row.check + row.again;
    good += row.good; check += row.check; again += row.again;
    engines.push(row);
  }
  return { answers: flagged, engines, counts: { good, check, again, asked: good + check + again }, firstRun: !previous.length };
}
