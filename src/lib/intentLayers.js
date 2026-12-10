/*
 * intentLayers.js — a campaign's answers read in layers, by what each answer
 * is for (1.2.0). The owner asked (11 Dec 2026) for analysis an SEO / GEO
 * person can build a strategy on, "not linear, in layers, like a web".
 *
 * Each answer gets a type from answerIntent.js (best-of, price, local, how-to
 * …, as the engine answered it). Then, per type:
 *   L1 mix        how many answers of each type, per engine, and the prompts
 *                 the engines answered as different types;
 *   L2 visibility how often the brand is named, its position, the rival
 *                 named most;
 *   L3 sources    the kinds of site cited (retailers, review sites, forums,
 *                 video, reference, brand sites, your site), the top domains;
 *   L4 formats    what the engines show besides text: product cards, map
 *                 places, tables, steps, pictures;
 *   L5 commercial searches that added a buying word, cards on non-buying
 *                 types;
 *   L6 funnel     your domain read → cited, and the brand named;
 *   L7 web        which domains are cited in answers that name which brand,
 *                 per type (domain ↔ brand edges);
 * and plain findings: facts with numbers, never advice (owner decision,
 * 0.59.0 "no advice").
 *
 * Pure: records in, a plain object out. No DOM, no chrome.*.
 */
import { intentOf } from "./answerIntent.js";
import { siteKindOf, normDomain } from "./siteKind.js";
import { domainMatches } from "./geo.js";

export const INTENT_LABELS = {
  definition: "Definition", explainer: "Explainer", howto: "How-to", recipe: "Recipe", places: "Places to visit",
  ideas: "Ideas", comparison: "Comparison", bestof: "Best-of", evaluation: "Is it worth it", price: "Price",
  local: "Local", navigational: "Navigational", troubleshooting: "Troubleshooting", news: "News", task: "Task",
  ymyl: "Health, money & law", mixed: "Mixed",
};
// Types where a buyer is choosing or paying.
export const COMMERCIAL = new Set(["bestof", "price", "comparison", "evaluation", "local"]);
const BUY_WORD = /^(buy|price|prices|cost|cheap|cheapest|deal|deals|offer|discount|sale|shop|store|online|best|top|review|reviews|under|order)$/i;

const pct = (n, d) => (d ? Math.round((n * 1000) / d) / 10 : 0);
const lc = (s) => String(s || "").toLowerCase().trim();
const hostOf = (s) => normDomain((s && (s.domain || s.url)) || "");

function named(rec) {
  // Brands the answer names, in order of first mention.
  return (rec.brandMentions || []).filter((m) => m && m.brand && (m.count || 0) > 0)
    .sort((a, b) => (a.firstIndex ?? 1e9) - (b.firstIndex ?? 1e9)).map((m) => m.brand);
}

/** Words the engine's own searches added to the prompt that are buying words. */
export function buyingWords(prompt, queries) {
  const pw = new Set(lc(prompt).split(/\W+/));
  return [...new Set((queries || []).flatMap((q) => lc(q).split(/\W+/)).filter((w) => w && !pw.has(w) && BUY_WORD.test(w)))];
}

function fanAdded(rec) {
  const f = rec.fanout || {};
  const qs = ["search", "shopping", "image"].flatMap((k) => (f[k] || []).map((x) => (typeof x === "string" ? x : (x && x.query) || "")));
  const pw = new Set(lc(rec.userPrompt).split(/\W+/));
  return [...new Set(qs.flatMap((q) => lc(q).split(/\W+/)).filter((w) => w && !pw.has(w)))];
}

/**
 * @param {object[]} records derived records (one campaign, any engines)
 * @param {{ brand?: string, url?: string, rivals?: string[] }} opts
 */
export function intentLayers(records, opts = {}) {
  const own = lc(opts.brand);
  const ownUrl = opts.url ? normDomain(opts.url) : "";
  const rivals = new Set((opts.rivals || []).map(lc));
  const recs = (records || []).filter((r) => r && (r.answerText || (r.sources || []).length));
  const rows = recs.map((r) => {
    const it = intentOf(r);
    const names = named(r);
    const pos = own ? names.findIndex((n) => lc(n) === own) : -1;
    const cited = (r.sources || []).filter((s) => s && s.outcome === "cited");
    const read = r.sources || [];
    const ctx = { ownBrand: opts.brand, ownUrl: opts.url, brands: names };
    return {
      r, type: it.primary, conf: it.confidence, engine: r.platform, prompt: r.userPrompt || "",
      names, ownPos: pos >= 0 ? pos + 1 : null,
      cited: [...new Set(cited.map(hostOf).filter(Boolean))],
      citedKinds: cited.map((s) => siteKindOf(hostOf(s), ctx)),
      ownRead: !!ownUrl && read.some((s) => domainMatches(hostOf(s), ownUrl)),
      ownCited: !!ownUrl && cited.some((s) => domainMatches(hostOf(s), ownUrl)),
      cards: (r.products || []).length, places: (r.places || []).length, images: (r.images || []).length,
      table: /^\|.*\|\s*\n\|?\s*:?-{2,}/m.test(r.answerText || ""),
      steps: (String(r.answerText || "").match(/^\s*\d+[.)]\s/gm) || []).length >= 3,
      buyAdded: fanAdded(r).filter((w) => BUY_WORD.test(w)),
      searched: !!r.searched,
    };
  });
  return layersFromFacts(rows, { brand: opts.brand, ownUrl, rivalsSet: rivals.size > 0, rivals });
}

/**
 * The layers from one fact row per answer (the campaign page builds these from
 * its own rows): { type, engine, prompt, names[], ownPos, cited[], citedKinds[],
 * ownRead, ownCited, cards, places, images, table, steps, buyAdded[], searched }.
 */
export function layersFromFacts(rows, { brand = "", ownUrl = "", rivalsSet = false, rivals = new Set() } = {}) {
  const own = lc(brand);

  const types = [...new Set(rows.map((x) => x.type))];
  const engines = [...new Set(rows.map((x) => x.engine))].filter(Boolean);
  const byType = {};
  for (const t of types) {
    const rs = rows.filter((x) => x.type === t);
    const n = rs.length;
    // L2: visibility.
    const rivalCount = new Map();
    for (const x of rs) for (const b of new Set(x.names.map(lc))) if (b !== own && (!rivals.size || rivals.has(b))) rivalCount.set(b, (rivalCount.get(b) || 0) + 1);
    const topRival = [...rivalCount.entries()].sort((a, b) => b[1] - a[1])[0];
    const nameCase = (b) => { for (const x of rs) for (const nm of x.names) if (lc(nm) === b) return nm; return b; };
    const posList = rs.map((x) => x.ownPos).filter((p) => p != null);
    // L3: sources.
    const kinds = {};
    let citedN = 0;
    for (const x of rs) for (const k of x.citedKinds) { kinds[k] = (kinds[k] || 0) + 1; citedN++; }
    const domCount = new Map();
    for (const x of rs) for (const d of x.cited) domCount.set(d, (domCount.get(d) || 0) + 1);
    // L7: the web — a domain cited in an answer that names a brand.
    const edges = new Map();
    for (const x of rs) for (const d of x.cited) for (const b of new Set(x.names)) {
      const k = d + "\u0000" + b;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
    byType[t] = {
      type: t, label: INTENT_LABELS[t] || t, answers: n,
      prompts: new Set(rs.map((x) => lc(x.prompt))).size,
      perEngine: Object.fromEntries(engines.map((e) => [e, rs.filter((x) => x.engine === e).length])),
      visibility: {
        named: rs.filter((x) => x.ownPos != null).length, namedPct: pct(rs.filter((x) => x.ownPos != null).length, n),
        avgPos: posList.length ? Math.round((posList.reduce((a, b) => a + b, 0) / posList.length) * 10) / 10 : null,
        first: rs.filter((x) => x.ownPos === 1).length,
        topRival: topRival ? { brand: nameCase(topRival[0]), answers: topRival[1], pct: pct(topRival[1], n) } : null,
      },
      sources: {
        cited: citedN, searchedPct: pct(rs.filter((x) => x.searched).length, n),
        kinds: Object.fromEntries(Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pct(v, citedN)])),
        top: [...domCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([d, c]) => ({ domain: d, answers: c })),
      },
      formats: {
        cards: pct(rs.filter((x) => x.cards).length, n), map: pct(rs.filter((x) => x.places).length, n),
        table: pct(rs.filter((x) => x.table).length, n), steps: pct(rs.filter((x) => x.steps).length, n),
        images: pct(rs.filter((x) => x.images).length, n),
      },
      commercial: {
        buyingSearchPct: pct(rs.filter((x) => x.buyAdded.length).length, n),
        words: [...new Set(rs.flatMap((x) => x.buyAdded))].slice(0, 6),
        cardsOnNonBuying: !COMMERCIAL.has(t) ? rs.filter((x) => x.cards).length : 0,
      },
      funnel: ownUrl ? { read: rs.filter((x) => x.ownRead).length, cited: rs.filter((x) => x.ownCited).length, named: rs.filter((x) => x.ownPos != null).length } : null,
      web: [...edges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, c]) => { const [domain, brand] = k.split("\u0000"); return { domain, brand, answers: c }; }),
    };
  }

  // L1: prompts the engines answered as different types.
  const promptTypes = new Map();
  for (const x of rows) {
    const k = lc(x.prompt);
    if (!promptTypes.has(k)) promptTypes.set(k, { prompt: x.prompt, byEngine: {} });
    promptTypes.get(k).byEngine[x.engine] = x.type;
  }
  const split = [...promptTypes.values()].filter((p) => new Set(Object.values(p.byEngine)).size > 1);

  const order = types.sort((a, b) => byType[b].answers - byType[a].answers);
  return {
    answers: rows.length, engines, order, byType,
    mix: order.map((t) => ({ type: t, label: byType[t].label, answers: byType[t].answers, pct: pct(byType[t].answers, rows.length) })),
    split: split.map((p) => ({ prompt: p.prompt, byEngine: p.byEngine })),
    findings: findingsOf(order.map((t) => byType[t]), { own: brand, ownUrl, split, total: rows.length, rivalsSet }),
  };
}

// Facts with numbers, strongest first. No advice.
function findingsOf(layers, { own, ownUrl, split, total, rivalsSet }) {
  const out = [];
  const big = layers.filter((l) => l.answers >= 2);
  if (own) {
    for (const l of big) {
      const v = l.visibility;
      // With no rivals set, a place (a temple, a restaurant) is not a rival.
      if (!rivalsSet && (l.type === "places" || l.type === "local")) continue;
      if (v.topRival && v.topRival.pct - v.namedPct >= 30) out.push({ weight: v.topRival.pct - v.namedPct, layer: "visibility", type: l.type, text: `${l.label} answers name ${v.topRival.brand} in ${v.topRival.pct}% and ${own} in ${v.namedPct}% (${l.answers} answers).` });
    }
    const best = big.filter((l) => l.visibility.named).sort((a, b) => b.visibility.namedPct - a.visibility.namedPct)[0];
    if (best) out.push({ weight: 20, layer: "visibility", type: best.type, text: `${own} is named most in ${best.label} answers: ${best.visibility.namedPct}%${best.visibility.avgPos ? `, average position ${best.visibility.avgPos}` : ""}.` });
  }
  for (const l of big) {
    // "Other" says nothing about the kind of site: the largest named kind.
    const [k, v] = Object.entries(l.sources.kinds).find(([kind]) => kind !== "Other") || [];
    if (k && v >= 40) out.push({ weight: v / 2, layer: "sources", type: l.type, text: `${v}% of the pages cited in ${l.label} answers are ${k.toLowerCase()}.` });
    if (l.formats.cards >= 50) out.push({ weight: l.formats.cards / 3, layer: "formats", type: l.type, text: `${l.formats.cards}% of ${l.label} answers show product cards.` });
    if (l.formats.map >= 50) out.push({ weight: l.formats.map / 3, layer: "formats", type: l.type, text: `${l.formats.map}% of ${l.label} answers show a map with places.` });
    if (l.commercial.buyingSearchPct >= 30) out.push({ weight: l.commercial.buyingSearchPct / 3, layer: "commercial", type: l.type, text: `In ${l.commercial.buyingSearchPct}% of ${l.label} answers the engine's own searches added a buying word (${l.commercial.words.slice(0, 3).join(", ")}).` });
    if (l.commercial.cardsOnNonBuying) out.push({ weight: 12, layer: "commercial", type: l.type, text: `${l.commercial.cardsOnNonBuying} ${l.label} answers showed product cards although the question wasn't about buying.` });
    if (ownUrl && l.funnel && l.funnel.read > l.funnel.cited) out.push({ weight: 15, layer: "funnel", type: l.type, text: `In ${l.label} answers the engines read ${ownUrl} ${l.funnel.read} times and cited it ${l.funnel.cited}.` });
  }
  if (split.length) out.push({ weight: 18, layer: "mix", type: null, text: `${split.length} prompt${split.length === 1 ? " was" : "s were"} answered as different types on different engines (e.g. "${split[0].prompt}").` });
  if (!total) return [];
  return out.sort((a, b) => b.weight - a.weight).slice(0, 12).map(({ weight, ...f }) => f);
}
