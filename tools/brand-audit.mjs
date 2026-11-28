#!/usr/bin/env node
/*
 * brand-audit.mjs — runs the brand detector over a corpus of real answers
 * and lists what looks wrong, so a rule is judged on every vertical and
 * engine at once, not on the answer that prompted it (1.0.8).
 *
 *   node tools/brand-audit.mjs <corpus.jsonl> [--top 40] [--json out.json] [--engine gemini]
 *
 * A corpus line: { id, platform, prompt, text, sources:[{domain}], products:[{name}], places:[{name}] }
 * (live-harness/audit/corpus/dump.mjs writes one from the extension's store).
 *
 * Suspect brands, by kind (each a sign, not proof):
 *   label      only label/spec words ("Room Size", "Build & Experience")
 *   lowercase  the answer also writes it in lowercase as a plain word
 *   sentence   two sentences run together ("ZigWheels. Final")
 *   long       six words or more
 *   term       a trade term or its plural ("COD", "SIPs")
 *   question   words of the question itself ("Camera Phone")
 *   place      reads as an address or a city
 *   fragment   one word that is the start or end of another result
 * Possible misses: a bold name-shaped phrase in the answer that no brand or
 * full name covers.
 */
import fs from "node:fs";
import { detectBrands } from "../src/lib/brands.js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
if (!file) { console.error("usage: node tools/brand-audit.mjs <corpus.jsonl> [--top N] [--json out.json] [--engine id]"); process.exit(2); }
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TOP = +opt("--top", 40);
const ENGINE = opt("--engine", null);

const LABELISH = /^(?:best|top|key|main|overall|price|pricing|cost|value|budget|premium|features?|pros|cons|benefits?|risks?|tips?|steps?|options?|summary|verdict|bottom|line|why|how|what|when|which|note|notes|location|population|history|size|room|type|types|build|design|quality|performance|battery|camera|display|support|service|services|delivery|shipping|speed|coverage|safety|dosage|availability|warranty|comfort|durability|fit|usage|users?|tier|level|range|mode|check|choose|compare|consider|look|avoid|match|prioritize|ask|verify|keep|start|general|basic|advanced|quick|simple|daily|natural|plant|protein|whey|inverter|copper)$/i;
const TERMS = /^(?:COD|RTO|EMI|GST|KYC|SIP|NAV|ROI|ERP|SAAS|API|SEO|CRM|AQI|HEPA|OLED|AMOLED|LCD|LED|RAM|ROM|SSD|GPU|CPU|UPI|NRI|FD|RD|PPF|NPS|ULIP|EV|SUV|MRP|KPI|OTT|USB|HDR|AC|BEE|ISEER|BTU|PM|BCAA|FSSAI|ISO|POS|AI|ML|IT|HR|UI|UX|PDF|FAQ|DIY|USP)s?$/;
const CITY = /\b(?:mumbai|delhi|bengaluru|bangalore|chennai|kolkata|hyderabad|pune|ahmedabad|jaipur|india|usa|london|sydney|melbourne|canberra|road|rd|nagar|sector|street|lane|marg|colony|karnataka|maharashtra|tamil nadu|gujarat)\b/i;

const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !ENGINE || r.platform === ENGINE);
const suspects = new Map(); // kind -> Map(name -> {n, ex})
const misses = new Map();
const note = (map, kind, name, r) => {
  if (!map.has(kind)) map.set(kind, new Map());
  const m = map.get(kind); const x = m.get(name) || { n: 0, engines: new Set(), ex: null };
  x.n++; x.engines.add(r.platform); if (!x.ex) x.ex = `[${r.platform}] ${String(r.prompt || "").slice(0, 70)}`;
  m.set(name, x);
};
let brandsTotal = 0, answers = 0, withNames = 0;
const t0 = Date.now();
for (const r of lines) {
  const t = r.text || "";
  if (!t) continue;
  answers++;
  let res;
  try { res = detectBrands(t, t, { sources: r.sources || [], prompt: r.prompt || "", products: r.products || [], places: r.places || [] }); } catch (e) { note(suspects, "error", String(e.message).slice(0, 60), r); continue; }
  const found = (res.brands || []).filter((b) => b.count > 0);
  brandsTotal += found.length;
  if (found.some((b) => b.names && b.names.length)) withNames++;
  const flat = t.replace(/\*\*/g, "");
  const promptWords = new Set(String(r.prompt || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  for (const b of found) {
    const n = b.brand, w = n.split(/\s+/);
    const low = n.toLowerCase();
    if (w.every((x) => LABELISH.test(x.replace(/[^A-Za-z-]/g, "")) || /^(?:&|and|of|for|the)$/i.test(x))) note(suspects, "label", n, r);
    if (/[.!?]\s+\p{Lu}/u.test(n)) note(suspects, "sentence", n, r);
    if (w.length >= 6) note(suspects, "long", n, r);
    if (TERMS.test(n)) note(suspects, "term", n, r);
    if (w.length >= 2 && w.every((x) => promptWords.has(x.toLowerCase())) && flat.toLowerCase().includes(low) && flat.includes(low)) note(suspects, "question", n, r);
    if (CITY.test(n) && !/[A-Z]{2,}/.test(n)) note(suspects, "place", n, r);
    if (n !== low && new RegExp(`(?<![\\p{L}\\p{N}])${low.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(flat)) note(suspects, "lowercase", n, r);
    if (!/\s/.test(n) && found.some((o) => o !== b && (o.brand.startsWith(n + " ") || o.brand.endsWith(" " + n)))) note(suspects, "fragment", n, r);
  }
  // Bold name-shaped phrases nobody covers.
  const covered = (s) => found.some((b) => s.toLowerCase().includes(b.brand.toLowerCase()) || (b.names || []).some((x) => s.toLowerCase().includes(x.name.toLowerCase())));
  for (const m of t.matchAll(/\*\*([^*\n]{2,40}?)\*\*/g)) {
    const s = m[1].trim().replace(/[:.,;]+$/, "");
    const ws = s.split(/\s+/);
    if (ws.length > 4 || !/^[\p{Lu}\d]/u.test(s) || ws.every((x) => LABELISH.test(x) || /^(?:&|and|of|for|the|a|an|in|on|to|with)$/i.test(x))) continue;
    if (/[:?]\s*$/.test(m[1]) || /^\s*:/.test(t.slice(m.index + m[0].length, m.index + m[0].length + 2))) continue; // a label
    if (!/[A-Z].*[a-z]|[A-Z]{2,}|\d/.test(s) || /^(?:Yes|No|Note|Tip|Important|Example|Step \d+)$/i.test(s)) continue;
    if (!covered(s)) note(misses, "missed", s, r);
  }
}
const ms = Date.now() - t0;
const report = { answers, brandsPerAnswer: +(brandsTotal / Math.max(1, answers)).toFixed(2), answersWithFullNames: withNames, ms, suspects: {}, misses: {} };
console.log(`answers ${answers} · brands/answer ${report.brandsPerAnswer} · answers with full names ${withNames} · ${ms} ms`);
for (const [kind, m] of [...suspects].sort((a, b) => [...b[1].values()].reduce((s, x) => s + x.n, 0) - [...a[1].values()].reduce((s, x) => s + x.n, 0))) {
  const list = [...m].sort((a, b) => b[1].n - a[1].n);
  const total = list.reduce((s, [, x]) => s + x.n, 0);
  report.suspects[kind] = { total, distinct: list.length, top: list.slice(0, TOP).map(([name, x]) => ({ name, n: x.n, engines: [...x.engines], ex: x.ex })) };
  console.log(`\n${kind}: ${total} (${list.length} distinct)`);
  for (const [name, x] of list.slice(0, TOP)) console.log(`  ${String(x.n).padStart(4)}  ${name}  · ${[...x.engines].join(",")}  · ${x.ex}`);
}
for (const [kind, m] of misses) {
  const list = [...m].sort((a, b) => b[1].n - a[1].n);
  const total = list.reduce((s, [, x]) => s + x.n, 0);
  report.misses[kind] = { total, distinct: list.length, top: list.slice(0, TOP).map(([name, x]) => ({ name, n: x.n, engines: [...x.engines], ex: x.ex })) };
  console.log(`\n${kind} (possible): ${total} (${list.length} distinct)`);
  for (const [name, x] of list.slice(0, TOP)) console.log(`  ${String(x.n).padStart(4)}  ${name}  · ${[...x.engines].join(",")}  · ${x.ex}`);
}
const out = opt("--json", null);
if (out) fs.writeFileSync(out, JSON.stringify(report, null, 1));
