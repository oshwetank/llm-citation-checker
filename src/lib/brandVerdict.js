/*
 * brandVerdict.js — is a name the detector found a brand at all (1.1.0)?
 *
 * Live campaign of 3 Dec 2026 (747 answers on children's nutrition): 1,221
 * names counted as brands, among them Protein, Vanilla, Breakfast, "Remember",
 * "Has". Formatting alone (a bold label, a heading, a table cell) had made
 * them names. So a name now has to prove itself:
 *
 *   - words everybody writes in lower case (commonWords.js, measured over
 *     4,016 stored answers) are ordinary words, and a name made only of them
 *     needs proof from outside its own formatting;
 *   - proof is the engine's data (a product card, a place, the domain or name
 *     of a page it cited) or the way prose uses it: capitalised in the middle
 *     of a sentence, in a list of names, as somebody's possessive;
 *   - what it is a name OF is told apart: a brand, a shop, or the publisher or
 *     health body an answer quotes. Only brands count as brands.
 */
import { COMMON_WORDS } from "./commonWords.js";
import { wordRe } from "./textMatch.js";
import { nameHits, namedByData } from "./nameUse.js";
import { siteKindOf } from "./siteKind.js";

const squeeze = (s) => String(s || "").normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const wordsOf = (n) => String(n || "").split(/[\s&+/,()-]+/).map((w) => w.toLowerCase().replace(/[’']s$/, "").replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
const isCommon = (w) => w.length < 2 || /^\d+[a-z]{0,3}$/.test(w) || COMMON_WORDS.has(w) || (w.length > 4 && w.endsWith("s") && COMMON_WORDS.has(w.slice(0, -1)));
/** Every word of it is one people write in lower case. */
export const allCommon = (name) => { const ws = wordsOf(name); return !ws.length || ws.every(isCommon); };

// What an organisation that is quoted, not sold, is called.
const ORG_WORD_RE = /\b(?:hospitals?|clinics?|university|college|academy|institute|association|organi[sz]ation|foundation|society|council|ministry|department|administration|journal|pediatrics|paediatrics|medicine|medical|healthcare|health|children[’']?s|centers? for|centres? for)\b/i;
const ORG_TLD_RE = /(?:\.gov|\.edu|\.org|\.ac|\.nhs|\.int|\.nic|\.res)(?:\.[a-z]{2})?$/i;
// A shop the answer points to.
const SHOP_RE = /^(?:amazon|flipkart|bigbasket|big basket|blinkit|zepto|swiggy|instamart|jiomart|dmart|firstcry|myntra|meesho|nykaa|snapdeal|tata ?cliq|tata ?1mg|1mg|netmeds|pharmeasy|apollo ?pharmacy|medplus(?:mart)?|truemeds|wellness forever|healthkart|iherb|walmart|ebay|lazada|shopee|reliance digital|croma|vijay sales|starquik|clickoncare|clinikally|planet health|happyfares|desertcart|ubuy)\b/i;
// Questions whose answers ARE shops, places or organisations.
const VENUE_Q_RE = /\b(?:best|top|good|which|list of|recommend(?:ed)?|near|compare|cheapest|affordable|leading)\b.*\b(?:clinics?|hospitals?|dentists?|doctors?|salons?|gyms?|schools?|colleges?|universit(?:y|ies)|institutes?|courses?|hotels?|resorts?|restaurants?|cafes?|stores?|shops?|showrooms?|dealers?|pharmac(?:y|ies)|agenc(?:y|ies)|websites?|apps?|platforms?|consultants?|lawyers?|law firms?|coaching|tutors?|banks?|marketplaces?)\b/i;

// A question that asks for brands names them in its headings and tables
// ("### 1. Pipedrive"); one that asks to understand something heads its
// parts with words ("### Protein"). Only the first may be proven by a heading.
const BUYING_RE = /\b(?:best|top|vs\.?|versus|compare[ds]?|comparison|better|alternatives?|competitors?|similar to|instead of|brands?|buy|cheap(?:est)?|affordable|price|pricing|cost|under (?:₹|rs|\$)?\s?\d|recommend(?:ed|ations?)?|options|tools?|software|apps?|platforms?|services?|providers?|companies|products?|crm|free)\b/i;
const EXPLAIN_RE = /^\s*(?:what (?:is|are|does|do|should|can|factors?|nutrients?|questions?|role|causes?|steps?|happens?|changes?|tests?|evidence)|why|how|when|who|does|do|is it|are|can|could|should|explain|define|my child)\b/i;
/** Does the question ask for brands, or about a thing? */
export const asksForBrands = (prompt) => {
  const p = String(prompt || "");
  if (!p.trim()) return true;
  if (/\b(?:best|top|vs\.?|versus|better than|alternatives?|brands?|which (?:\w+ ){0,3}(?:brand|company|crm|tool|app))\b/i.test(p)) return true;
  return !EXPLAIN_RE.test(p) || (BUYING_RE.test(p) && !/\b(?:why|explain|role of|mean|safe|risks?)\b/i.test(p) && /\b(?:buy|price|cost|compare[ds]?|alternatives?|recommend)/i.test(p));
};
// English endings: a rare word that is still a word ("Plateauing", "Detoxification").
const WORD_END_RE = /(?:ing|tions?|sions?|ments?|ness|ity|ities|isms?|osis|ology|ances?|ences?|ially|ously|ised|ized)$/i;

const domainLabel = (d) => squeeze(String(d || "").replace(/^www\./, "").replace(/\.(?:co|com|org|net|gov|ac|edu|nic|res)?\.?[a-z]{2,}$/i, ""));

/** What the engine's own data says about names: worked out once per answer. */
export function evidenceOf({ products = [], places = [], sources = [] } = {}) {
  const cards = products.map((p) => squeeze(p && p.name)).filter(Boolean);
  const makers = products.map((p) => squeeze(p && p.brand)).filter(Boolean);
  const spots = places.map((p) => squeeze(p && p.name)).filter(Boolean);
  const sites = sources.map((s) => ({
    label: domainLabel(s && s.domain), full: squeeze(s && s.domain), host: String((s && s.domain) || "").replace(/^www\./, "").toLowerCase(),
    name: squeeze(s && s.platformSpecific && s.platformSpecific.site),
  })).filter((s) => s.host);
  const titles = [...products, ...sources].map((x) => String((x && (x.name || x.title)) || "")).filter(Boolean).join("\n");
  return { cards, makers, spots, sites, titles };
}

/** The cited site a name belongs to, or null. */
function siteOf(key, ev) {
  if (key.length < 3) return null;
  return ev.sites.find((s) => s.label === key || s.name === key || s.full === key || (key.length >= 8 && s.label.length >= key.length && s.label.includes(key) && s.label.length <= key.length + 8)) || null;
}

const LIST_CUE_RE = /(?:\b(?:such as|like|including|e\.g\.,?|from|by|at|on|via|with|than|vs\.?|versus|between|and|or|of|use|using|choose|try|consider)\s+|[,;(/]\s*)[*_"“‘[]*$/i;

/** A source's chip read as text: after the sentence's end, closing the line. */
const isChip = (text, i, n) => {
  // "… exert control. Raising Children Network +1": the name sits in what
  // follows the sentence's end, up to a count that closes the line.
  const start = text.lastIndexOf("\n", i - 1) + 1, nl = text.indexOf("\n", i);
  const tail = text.slice(i, nl < 0 ? text.length : nl), lead = text.slice(start, i);
  if (/^\s*(?:#{1,6}\s*)?(?:[-*•+]|\d+[.)])?\s*[*_]*$/.test(lead)) return false; // it opens its line: a heading or list item
  if (/^[^.!?|\n]{1,60}\s\+\d+\s*$/.test(tail) && /(?:[.!?:)\]"”*]|^)\s*[^.!?:|]{0,40}$/.test(lead)) return true;
  return plainChip(text, i, n);
};
const plainChip = (text, i, n) => /[.!?)\]"”]\s*[*_]*$/.test(text.slice(Math.max(0, i - 6), i)) && /^[*_]*\s*(?:\+\d+)?\s*(?:\n|$)/.test(text.slice(i + n, i + n + 10));
/** Every place but a chip. */
const said = (text, name) => [...String(text).matchAll(wordRe(name, "gu"))].filter((m) => !isChip(text, m.index, m[0].length));

/** Listed among things written in lower case ("iron, DHA and choline"). */
function amongWords(text, hits) {
  if (!hits.length) return false;
  return hits.every((m) => {
    const b = text.slice(Math.max(0, m.index - 30), m.index), a = text.slice(m.index + m[0].length, m.index + m[0].length + 30);
    return /(?:\p{Ll}{3,}(?:\s\d+)?,\s+(?:and\s+|or\s+)?|\p{Ll}{3,}\s+(?:and|or|as)\s+|\(\s*)[*_]*$/u.test(b) || /^[*_]*\s*(?:,\s+(?:and\s+|or\s+)?\p{Ll}{3,}|\)|\s(?:and|or)\s+\p{Ll}{3,}|\s+\p{Ll}{3,}s?\b)/u.test(a);
  });
}

/** Written as a name in running prose, not only as a heading, label or cell. */
export function proseProof(text, name) {
  const t = String(text || "");
  const multi = /\s/.test(name);
  let strong = 0;
  for (const m of t.matchAll(wordRe(name, "gu"))) {
    const start = t.lastIndexOf("\n", m.index - 1) + 1;
    const nl = t.indexOf("\n", m.index);
    const line = t.slice(start, nl < 0 ? t.length : nl);
    if (/^\s*(?:#{1,6}\s|\|)/.test(line) || /^\s*\*\*[^*]+\*\*:?\s*$/.test(line)) continue;
    const before = t.slice(start, m.index);
    const lead = before.replace(/^\s*(?:>\s*)?(?:[-*•+]\s+|\d+[.)]\s*)?/, "").replace(/[*_"“‘([`]+$/g, "");
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (isChip(t, m.index, m[0].length)) continue;
    const opens = !lead.trim() || /[.!?:]["”’)]?\s*$/.test(lead);
    // Title-case labels ("**Best For Growth:**") hold capitals of their own.
    const inLabel = /\*\*[^*]*$/.test(before) && /^[^*\n]*\*\*\s*:?/.test(after) && (before.match(/\*\*/g) || []).length % 2 === 1 && /\s/.test(lead.replace(/^.*\*\*/, "").trim());
    if (/^[’']s\b/.test(after)) { strong += 2; continue; }
    if (opens || inLabel) continue;
    strong += LIST_CUE_RE.test(lead + (/\s$/.test(before) && !/\s$/.test(lead) ? " " : "")) ? 2 : multi ? 1 : 1;
  }
  return strong;
}

/**
 * A maker written with its model, where answers put a product's name: "**New
 * Path Corvo v9**", "| Urban Rider X2 |". The name opens a bold span, a
 * table cell or a list item, and what follows it is a model: a word nobody
 * writes in lower case ("Corvo") or a letters-and-digits code ("v9", "X2").
 * A year, a size or a plain number isn't a model ("Best Value 2026", "Air
 * Purifier 3000"). Proof for a name of ordinary words (1.4.1: Grok's table of
 * shoes named Bright Path Corvo v9 beside three other makers, and New
 * Balance was dropped as "ordinary words, no proof").
 */
function modelled(text, name) {
  if (!/^\p{Lu}/u.test(name) || !wordsOf(name).every((w, i, a) => a.length > 1)) return false;
  const words = String(name).split(/\s+/);
  if (words.some((w) => /^\p{Ll}/u.test(w) && !/^(?:&|of|de|and)$/i.test(w))) return false;
  return said(text, name).some((m) => {
    const start = text.lastIndexOf("\n", m.index - 1) + 1;
    const lead = text.slice(start, m.index);
    const slot = /(?:\*\*|__)$/.test(lead) || /\|\s*(?:\*\*|__)?$/.test(lead) || /^\s*(?:[-*•+]|\d+[.)])\s+(?:\*\*|__)?$/.test(lead);
    if (!slot) return false;
    const next = (text.slice(m.index + m[0].length, m.index + m[0].length + 40).match(/^[ \t]+([\p{L}\p{N}][\p{L}\p{N}+-]*)/u) || [])[1] || "";
    if (!next || /^(?:19|20)\d\d$/.test(next) || /^\d+$/.test(next)) return false;
    if (/^(?=[\p{L}-]*\d)(?=\d*\p{L})[\p{L}\d-]{2,8}$/u.test(next)) return true; // v9, X2, GT-2000
    return /^\p{Lu}\p{Ll}+$/u.test(next) && !isCommon(next.toLowerCase());
  });
}

/** "such as Wellness Forever", "brands like Little Joys": put forward as a name. */
function cued(text, name) {
  return said(text, name).some((m) => /\b(?:such as|like|brands?|compan(?:y|ies)|from|by|than|vs\.?|versus)\s+(?:[*_"“‘]*[\p{Lu}][\p{L}’'&. -]*(?:,\s*|\s+(?:and|or)\s+))*[*_"“‘]*$/u.test(text.slice(Math.max(0, m.index - 90), m.index)));
}

// Sizes, phone numbers, codes, and sentences that were labels.
const JUNK_RE = /^(?:[\d\s.,+()-]+|\d[\d.,%]*[a-z]{0,3}\+?|[A-Z]\d?|.|.*\b(?:page|guide|tips|recipes|comparison|checklist|faqs?|overview|summary|instructions)\b.*|.*\d{3}[- ]\d{3}.*|united states|united kingdom|.* (?:forms|footnotes|testing|factors|websites|portal|calculator|composition|snacking|safety|packaging|sheets|multi-center|trade-offs))$/i;
const LABEL_FORM_RE = /^(?:role|type|source|benefits?|risks?|signs?|causes?|effects?) of\b|\b(?:becomes?|keeps?|avoid|scrutini[sz]e|achieving|filter by|don[’']t|non-negotiable)\b/i;

/**
 * @returns {"brand"|"variant"|"shop"|"source"|"no"} and, for a variant, `of`
 */
export function brandVerdict(name, { text = "", evidence = null, tracked = [], prompt = "" } = {}) {
  const nm = String(name || "").trim();
  const ev = evidence || evidenceOf();
  const key = squeeze(nm);
  if (!key) return { type: "no", why: "empty" };
  const tr = tracked.map((t) => String(t && t.name ? t.name : t || "").trim()).filter(Boolean);
  if (tr.some((t) => squeeze(t) === key)) return { type: "brand", why: "tracked" };
  // "Regular PedaNova", "PedaNova Vanilla", "Abelton PedaNova": the tracked brand.
  const of = tr.filter((t) => wordRe(t, "iu").test(nm)).sort((a, b) => b.length - a.length)[0];
  if (of) return { type: "variant", of, why: "names a tracked brand" };
  if (JUNK_RE.test(nm) || LABEL_FORM_RE.test(nm)) return { type: "no", why: "not a name" };
  // A flavour or line of the tracked brand ("PedaNova … Kesar Badam", "PedaNova Grow & Gain").
  const e = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hay = `${text}\n${ev.titles || ""}`;
  const flavour = /\s/.test(nm) && new RegExp("\\b(?:flavou?rs?|variants?|standard|regular)\\b[^.\\n]{0,60}" + e(nm), "i").test(text);
  const line = (allCommon(nm) || flavour) && tr.find((t) => flavour || new RegExp("(?<![\\p{L}])" + e(t) + "(?:[’']s)?[ \\t*®™]+(?:[\\p{L}\\d+®™&-]+[ \\t*,(]+){0,3}" + e(nm) + "(?![\\p{L}])", "iu").test(hay));
  if (line) return { type: "variant", of: line, why: "a line of a tracked brand" };
  if (/-(?:for|to|by|of|and|in)-/i.test(nm)) return { type: "no", why: "a measure" };
  // "Kate" of "Kate Farms": always followed by the rest of a name the data holds.
  if (!/\s/.test(nm)) {
    const nexts = new Set([...String(text).matchAll(wordRe(nm, "gu"))].map((m) => (text.slice(m.index + m[0].length).match(/^\s+(\p{Lu}[\p{L}’']*)/u) || [])[1] || ""));
    if (nexts.size === 1 && [...nexts][0]) {
      const full = squeeze(nm + [...nexts][0]);
      if (ev.sites.some((x) => x.label === full || x.name === full || x.label.endsWith(full))) return { type: "no", why: "part of a longer name" };
    }
  }
  // "docosahexaenoic acid (DHA)", "body mass index (BMI)": an abbreviation of plain words.
  if (/^[A-Z][A-Z0-9-]{1,6}$/.test(nm) && new RegExp("\\p{Ll}{3,}[\\p{L}\\s-]*\\(\\s*\\*{0,2}" + nm + "\\*{0,2}\\s*[),]", "u").test(text) && !siteOf(key, ev)) return { type: "no", why: "abbreviation" };

  const card = ev.cards.some((c) => c.startsWith(key)) || ev.makers.includes(key);
  const spot = ev.spots.some((c) => c === key || c.startsWith(key) || key.startsWith(c));
  const site = siteOf(key, ev);
  const prose = proseProof(text, nm);
  const camel = /\p{Ll}\p{Lu}/u.test(nm);
  const ws = wordsOf(nm);
  const lenient = asksForBrands(prompt);
  const common = ws.every(isCommon);
  const uses = said(text, nm);
  const lowerToo = !/\s/.test(nm) && [...String(text).matchAll(wordRe(nm, "giu"))].some((m) => m[0] === nm.toLowerCase() && !/[./@_-]/.test(text.charAt(m.index - 1)) && !/[./@_-]\S/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 2)));

  // Proof. A name of ordinary words needs data or a list of names around it;
  // an uncommon word needs any use as a name.
  if (ws.length === 1 && (common || !lenient) && lowerToo && !ev.makers.includes(key) && !spot) return { type: "no", why: "also written as a word" };
  if (/^[A-Z][A-Z0-9-]{1,5}$/.test(nm) && !card && !site && !spot && !lenient && amongWords(text, uses)) return { type: "no", why: "listed among ordinary words" };
  // Nothing but the source's own chip.
  if (!uses.length && !card && !spot) return { type: site ? "source" : "no", why: "a source's chip" };
  if (/^\p{Ll}/u.test(nm) && site) return { type: "source", why: "a site's address" };
  const single = common && ws.length === 1;
  let proven;
  if (card && !single) proven = "card";
  else if (spot) proven = "place";
  else if (site && !single) proven = "site";
  else if (common) proven = ws.length >= 2 ? (cued(text, nm) && !ws.every((w) => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "u").test(text)) ? "prose" : modelled(text, nm) ? "model" : "") : "";
  else if (ws.filter(isCommon).length * 2 > ws.length && ws.length >= 2) proven = prose >= 2 ? "prose" : "";
  else proven = camel || prose >= 1 || (ws.length === 1 && uses.length >= 2 && !lowerToo) ? "prose" : "";
  // Asked for brands: a heading or cell can name one, when the word isn't English.
  if (!proven && lenient) {
    if (common) { if (uses.length >= 2 && prose >= 1 && !lowerToo && !/^(?:north|south|east|west|white|black|red|blue|green|grey|total|free|easy|online|business|sales|data|tech|cloud)$/i.test(nm)) proven = "named"; }
    else if (!ws.filter((w) => !isCommon(w)).every((w) => WORD_END_RE.test(w))) proven = "heading";
  }
  if (!proven) return { type: "no", why: common ? "ordinary words, no proof" : "only a heading, label or cell" };

  // What it names.
  const venueAsked = VENUE_Q_RE.test(prompt);
  if (SHOP_RE.test(nm) && !ev.makers.includes(key)) return { type: "shop", why: "a shop" };
  if (!venueAsked && proven !== "place" && !card) {
    // Asked to explain: a name known only as a page it cites is who it quotes.
    if (!lenient && site && !cued(text, nm)) return { type: "source", why: "known only as a cited site" };
    if (ORG_WORD_RE.test(nm)) return { type: "source", why: "an organisation quoted" };
    if (site) {
      if (ORG_TLD_RE.test(site.host)) return { type: "source", why: "a cited organisation" };
      let kind = "";
      try { kind = String(siteKindOf(site.host) || ""); } catch (_) { kind = ""; }
      if (/news|publisher|review|reference|public|forum|social|blog|health|education|government/i.test(kind)) return { type: "source", why: "a cited site" };
      // Named only where it is quoted ("Verywell Health notes", "according to GoodRx").
      const attributed = [...String(text).matchAll(wordRe(nm, "gu"))].every((m) => /\b(?:according to|per|via|source:?|by|from|cited by|noted by|explained by)\s+[*_]*$/i.test(text.slice(Math.max(0, m.index - 30), m.index)) || /^[*_]*\s+(?:notes?|says?|states?|explains?|reports?|recommends?|advises?|suggests?|highlights?|points? out|lists?|describes?)\b/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 24)));
      if (attributed) return { type: "source", why: "only quoted" };
    }
  }
  return { type: "brand", why: proven };
}

/**
 * Half of one brand's name read as a brand of its own: "Kestrel" out of "Quill
 * & Kestrel" (a live run, 23 Dec 2026: it was offered as that brand's rival).
 * Only when the answer never writes it on its own, and the other half is no
 * brand there either: in "Zento & Kovo" both are, and both stay.
 */
function halfOf(m, brands, text) {
  const nm = squeeze(m.brand);
  for (const b of brands) {
    if (b === m || !/\s&\s/.test(b.brand) || !(b.count > 0)) continue;
    const sides = b.brand.split(/\s&\s/).map(squeeze);
    if (sides.length !== 2 || sides[0] === sides[1] || !sides.includes(nm)) continue;
    const rest = sides[0] === nm ? sides[1] : sides[0];
    if (brands.some((x) => x !== b && squeeze(x.brand) === rest)) continue;
    if (!wordRe(m.brand, "iu").test(text.replace(wordRe(b.brand, "giu"), " "))) return b.brand;
  }
  return "";
}

/**
 * Models listed as brands, folded under their maker (1.4.1). Grok named
 * "Orvo Pulse" and "Orvo Crag" and they were two brands, while
 * its own search was "… Kestrel Orvo Zento Vanta". A first word is a maker
 * when two names start with it, or when the engine's own data writes it alone
 * (its searches, a cited page's title, a card's maker). Never an ordinary
 * word: "Bright Path" and "Bright Star" share nothing.
 */
function foldModels(brands, rec, evidence) {
  const first = (s) => String(s || "").trim().split(/\s+/)[0] || "";
  const ok = (w) => w.length >= 3 && /^\p{Lu}/u.test(w) && !isCommon(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const multi = brands.filter((m) => m.count > 0 && /\s/.test(String(m.brand).trim()) && !m.relation && !m.tracked);
  if (!multi.length) return brands;
  const by = new Map();
  for (const m of multi) { const w = first(m.brand); if (ok(w)) by.set(w.toLowerCase(), (by.get(w.toLowerCase()) || 0) + 1); }
  const said = [...((rec.fanout && rec.fanout.search) || []).map((q) => q && q.query), evidence.titles || ""].join("\n");
  const alone = (w) => wordRe(w, "iu").test(said) || evidence.makers.includes(squeeze(w));
  const roots = new Set([...by].filter(([w, n]) => n >= 2 || alone(w)).map(([w]) => w));
  if (!roots.size) return brands;
  const out = [];
  const rootRow = new Map();
  for (const m of brands) {
    const w = first(m.brand).toLowerCase();
    const single = squeeze(m.brand) === squeeze(w);
    if (!(m.count > 0) || m.relation || m.tracked || !roots.has(w)) { out.push(m); if (single && roots.has(w)) rootRow.set(w, m); continue; }
    if (single) { out.push(m); rootRow.set(w, m); continue; }
    let row = rootRow.get(w);
    if (!row) {
      row = { ...m, brand: first(m.brand), count: 0, names: [], passages: [] };
      rootRow.set(w, row);
      out.push(row);
    }
    row.count += m.count;
    row.firstIndex = Math.min(row.firstIndex ?? Infinity, m.firstIndex ?? Infinity);
    row.names = [...(row.names || []), ...((m.names && m.names.length) ? m.names : [{ name: m.brand, count: m.count }])];
    row.passages = [...new Set([...(row.passages || []), ...(m.passages || [])])].slice(0, 4);
  }
  return out.sort((a, b) => (a.firstIndex ?? 1e15) - (b.firstIndex ?? 1e15));
}

/**
 * An answer's names sorted: brandMentions keeps brands only; shops, sources
 * and what was no name go to otherNames with the reason. Runs once per record
 * (namesChecked), and again when the tracked names change what it would say.
 */
export const NAMES_VERSION = 2; // 2 (1.4.1): models folded under their maker, a maker proven by its model
export function sortNames(rec, tracked = []) {
  if (!rec || !Array.isArray(rec.brandMentions)) return rec;
  const all = [...rec.brandMentions, ...(rec.otherNames || []).filter((o) => o && o.mention).map((o) => o.mention)];
  if (!all.length) { withTracked(rec, tracked); rec.otherNames = []; rec.namesChecked = NAMES_VERSION; return rec; }
  const text = String(rec.answerText || "").replace(/\[\[cite:[^\]]*\]\]/g, "");
  const evidence = evidenceOf(rec);
  const brands = [], other = [];
  for (const m of all) {
    if (!m || !m.brand) continue;
    // Shown on a card only, or labelled by hand: left as it is.
    if (!(m.count > 0) || m.relation === "own" || m.relation === "competitor") { brands.push(m); continue; }
    // Not in the text we hold (a name from a card or an alias): nothing to judge it by.
    if (!wordRe(m.brand, "iu").test(text)) { brands.push(m); continue; }
    const v = brandVerdict(m.brand, { text, evidence, tracked, prompt: rec.userPrompt || "" });
    if (v.type === "brand") brands.push(m);
    else other.push({ name: m.brand, type: v.type, why: v.why, count: m.count, ...(v.of ? { of: v.of } : {}), mention: m });
  }
  rec.brandMentions = foldModels(brands.filter((m) => {
    const of = m.count > 0 && m.relation !== "own" && m.relation !== "competitor" ? halfOf(m, brands, text) : "";
    if (of) other.push({ name: m.brand, type: "variant", why: "half of a longer name", count: m.count, of, mention: m });
    return !of;
  }), rec, evidence);
  withTracked(rec, tracked);
  rec.otherNames = other;
  rec.namesChecked = NAMES_VERSION;
  return rec;
}
/** The same for a record that must not be changed (a view of an older one). */
export function sortedNames(rec, tracked = []) {
  return sortNames({ ...rec, brandMentions: [...((rec && rec.brandMentions) || [])], otherNames: [...((rec && rec.otherNames) || [])] }, tracked);
}

/**
 * The tracked names an answer writes, added to its brands when the detector
 * missed them, so every list says the same: an engine's tab read "0 brands ·
 * PedaNova not mentioned" over an answer that named it twice (3 Dec 2026).
 */
export function withTracked(rec, tracked = []) {
  if (!rec || !rec.answerText || !tracked.length) return rec;
  const text = String(rec.answerText).replace(/\[\[cite:[^\]]*\]\]/g, "");
  const low = text.toLowerCase();
  let data = null;
  for (const t of tracked) {
    const name = String((t && t.name) || t || "").trim();
    if (!name || !low.includes(name.toLowerCase())) continue;
    if ((rec.brandMentions || []).some((m) => m && m.count > 0 && squeeze(m.brand) === squeeze(name))) continue;
    const hits = nameHits(text, name, data || (data = namedByData(rec)));
    if (!hits.length) continue;
    const at = hits[0].index;
    rec.brandMentions = [...(rec.brandMentions || []).filter((m) => !(m && !(m.count > 0) && squeeze(m.brand) === squeeze(name))),
      { brand: name, count: hits.length, firstIndex: at, category: null, description: null, passages: [text.slice(Math.max(0, at - 110), at + 110).replace(/\s+/g, " ").trim()], relation: null, tracked: true }]
      .sort((a, b) => (a.firstIndex ?? 1e15) - (b.firstIndex ?? 1e15));
  }
  return rec;
}

const sortedCache = new WeakMap();
/** A record's brands, sorted once (an answer stored before 1.1.0 is sorted here). */
export function brandsOf(rec, tracked = []) {
  if (!rec || !rec.answerText || rec.namesChecked === NAMES_VERSION) return (rec && rec.brandMentions) || [];
  const key = tracked.map((t) => (t && t.name) || t).join("|");
  const c = sortedCache.get(rec);
  if (c && c.key === key && c.from === rec.brandMentions) return c.list;
  const list = sortedNames(rec, tracked).brandMentions;
  sortedCache.set(rec, { key, from: rec.brandMentions, list });
  return list;
}
