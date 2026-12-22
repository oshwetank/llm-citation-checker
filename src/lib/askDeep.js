/*
 * askDeep.js — the questions an SEO / GEO person asks that need more than a
 * brand table (Ask v2): engine against engine, why a site or brand is cited,
 * which sources an engine prefers, what changed since the last run, where a
 * brand is weakest, the measured opportunities, and a campaign summary.
 *
 * Code only, no model. Every figure is counted from the stored records, in
 * the plan's scope, and put in the result as a number so the reply can show
 * it unchanged. Nothing here says what to do: the product gives no advice,
 * it shows where the gaps are.
 */
import { brandsOf } from "./brandVerdict.js";
import { normDomain, siteKindOf } from "./siteKind.js";
import { fold, collectionOf, ENGINE_LABEL, HISTORY_ID } from "./askCatalog.js";

const answered = (r) => String(r.answerText || "").trim().length > 0;
const runOf = (r) => (r.geo && r.geo.runId) || r.runId || null;
const clip = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const r0 = (x) => Math.round(x);
const r1 = (x) => Math.round(x * 10) / 10;
const pct = (a, b) => (b ? r0((a / b) * 100) : 0);
const named = (r) => brandsOf(r).filter((m) => m && m.brand && (m.count || 0) > 0);
const promptKey = (r) => fold(r.userPrompt).slice(0, 120);
export const cited = (r) => [...new Set((r.sources || []).filter((s) => s && s.outcome === "cited").map((s) => normDomain(s.domain || s.url)).filter(Boolean))];
export const sameSite = (d, site) => d === site || d.endsWith(`.${site}`);
const ref = (r) => ({ id: r.captureId, engine: r.platform, prompt: clip(r.userPrompt, 90), date: new Date(r.capturedAt || 0).toISOString().slice(0, 10) });
const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
const inc = (map, k, by = 1) => map.set(k, (map.get(k) || 0) + by);

export const DEEP_INTENTS = ["engine_compare", "why_cited", "engine_sources", "changes", "weakest", "recommend", "summary"];
export const POOLED = new Set(["engine_compare", "why_cited", "engine_sources"]);

/** The kind of a prompt, from its wording: best-of, comparison, how-to… */
export function promptKind(text) {
  const t = fold(text);
  if (/\b(vs|versus|compare|compared|comparison|alternatives?|or)\b/.test(t) && !/\bbest\b/.test(t)) return "comparison";
  if (/\b(best|top|greatest|recommended|recommend)\b/.test(t)) return "best-of";
  if (/^(how|can|should|do|does) |\bhow to\b/.test(t)) return "how-to";
  if (/\b(price|cheap|cheapest|budget|affordable|under \d+|cost|deal|deals)\b/.test(t)) return "price";
  if (/\b(review|reviews|worth|reliable|good|safe|legit|trusted)\b/.test(t)) return "review";
  if (/^(what|who|which|where|when|why) /.test(t)) return "what-is";
  return "other";
}

// The kinds of site cited next to it, in the plural ("next to review sites"); "Other" is left out of the sentence.
const KIND_PLURAL = { "Forums & social": "forums", Retailers: "retailers", "Review sites": "review sites", "Public & reference": "public or reference sources", "Rival brand sites": "brands' own sites", "Your site": "your own site" };
const KIND_WORD = {
  "Forums & social": "a forum or community voice", Retailers: "a retailer", "Review sites": "a review site",
  "Public & reference": "a public or reference source", "Rival brand sites": "a brand's own site", "Your site": "your own site", Other: "a site outside the known groups",
};
const stem = (w) => w.replace(/(ies|es|s)$/, "");
export const focusTest = (words) => {
  const ws = (words || []).map((w) => stem(fold(w))).filter(Boolean);
  return (r) => { const t = fold(`${r.userPrompt} ${r.answerText}`); return ws.every((w) => t.includes(w)); };
};

/** Answered records of the plan's scope, each engine's latest run when "latest". */
export function poolOf(recs, plan) {
  let rs = recs.filter(answered);
  if (plan.scope.runs === "latest") {
    const latest = new Map(); // collection|engine → [runId, at]
    for (const r of rs) {
      const run = runOf(r); if (!run) continue;
      const k = `${collectionOf(r)}|${r.platform}`;
      const at = r.capturedAt || 0;
      const cur = latest.get(k);
      if (!cur || at > cur[1]) latest.set(k, [run, at]);
    }
    rs = rs.filter((r) => { const run = runOf(r); return !run || (latest.get(`${collectionOf(r)}|${r.platform}`) || [])[0] === run; });
  }
  return rs;
}

function nameOf(map, key, display) { if (!map.has(key)) map.set(key, display); return map.get(key); }

/* ---------- engine against engine ---------- */
function engineCompare(plan, rs, notes) {
  const present = new Map();
  for (const r of rs) present.set(r.platform, (present.get(r.platform) || 0) + 1);
  let engines = (plan.scope.engines || []).filter((e) => present.has(e));
  if (engines.length < 2) {
    const auto = [...present.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 2);
    if (auto.length >= 2) notes.push(`Two engines weren't named, so the two with most answers are compared: ${auto.map((e) => ENGINE_LABEL[e]).join(" and ")}.`);
    engines = auto;
  }
  engines = engines.slice(0, 2);
  if (engines.length < 2) return { enough: false, engines: engines.map((e) => ENGINE_LABEL[e]), ids: [] };
  const display = new Map();
  const per = engines.map((e) => {
    const mine = rs.filter((r) => r.platform === e);
    const brands = new Map(), domains = new Map();
    let searched = 0, sources = 0;
    for (const r of mine) {
      if (r.searched || Object.values(r.fanout || {}).some((a) => Array.isArray(a) && a.length)) searched++;
      const ds = cited(r); sources += ds.length;
      for (const d of ds) inc(domains, d);
      for (const b of new Set(named(r).map((m) => fold(m.brand)))) { inc(brands, b); nameOf(display, b, named(r).find((m) => fold(m.brand) === b).brand); }
    }
    return { engine: e, label: ENGINE_LABEL[e], answers: mine.length, searchedShare: pct(searched, mine.length), avgSources: r1(mine.length ? sources / mine.length : 0), brands, domains, recs: mine };
  });
  const [A, B] = per;
  const only = (x, y) => top(new Map([...x.entries()].filter(([k]) => !y.has(k))), 5);
  const jac = (x, y) => { const u = new Set([...x.keys(), ...y.keys()]); if (!u.size) return 0; let n = 0; for (const k of x.keys()) if (y.has(k)) n++; return n / u.size; };
  const sharedBrands = top(new Map([...A.brands.entries()].filter(([k]) => B.brands.has(k)).map(([k, v]) => [k, v + B.brands.get(k)])), 5).map(([k]) => display.get(k));
  const sharedDomains = top(new Map([...A.domains.entries()].filter(([k]) => B.domains.has(k)).map(([k, v]) => [k, v + B.domains.get(k)])), 5).map(([k]) => k);
  // Prompts both engines answered: where their brands and sites differ most.
  const prompts = new Map();
  for (const r of rs) if (engines.includes(r.platform)) {
    const k = promptKey(r);
    const row = prompts.get(k) || { prompt: clip(r.userPrompt, 110), by: {} };
    const e = row.by[r.platform] || { brands: new Set(), domains: new Set(), first: null, firstAt: 1e15, ids: [] };
    for (const m of named(r)) { e.brands.add(fold(m.brand)); nameOf(display, fold(m.brand), m.brand); if ((m.firstIndex ?? 1e15) < e.firstAt) { e.firstAt = m.firstIndex ?? 1e15; e.first = m.brand; } }
    for (const d of cited(r)) e.domains.add(d);
    e.ids.push(r); row.by[r.platform] = e; prompts.set(k, row);
  }
  const both = [...prompts.values()].filter((p) => p.by[A.engine] && p.by[B.engine]);
  const j2 = (x, y) => { const u = new Set([...x, ...y]); if (!u.size) return 1; let n = 0; for (const k of x) if (y.has(k)) n++; return n / u.size; };
  const scored = both.map((p) => {
    const a = p.by[A.engine], b = p.by[B.engine];
    return { p, a, b, gap: r0((1 - (j2(a.brands, b.brands) + j2(a.domains, b.domains)) / 2) * 100) };
  }).sort((x, y) => y.gap - x.gap);
  const disagree = scored.filter((x) => x.gap > 0).slice(0, 3).map((x) => ({
    prompt: x.p.prompt, differBy: x.gap,
    [A.label]: { first: x.a.first, brands: [...x.a.brands].slice(0, 4).map((k) => display.get(k)) },
    [B.label]: { first: x.b.first, brands: [...x.b.brands].slice(0, 4).map((k) => display.get(k)) },
  }));
  const sameFirst = both.filter((p) => p.by[A.engine].first && p.by[A.engine].first === p.by[B.engine].first).length;
  const ids = scored.slice(0, 3).flatMap((x) => [...x.a.ids, ...x.b.ids]).map((r) => r.captureId);
  return {
    enough: true,
    engines: per.map((x) => ({
      engine: x.label, answers: x.answers, searchedShare: x.searchedShare, avgSourcesCited: x.avgSources,
      topDomains: top(x.domains, 4).map(([site, n]) => ({ site, answers: n })),
      topBrands: top(x.brands, 4).map(([k, n]) => ({ brand: display.get(k), answers: n })),
      namesOnlyHere: only(x.brands, per.find((y) => y !== x).brands).slice(0, 4).map(([k, n]) => ({ brand: display.get(k), answers: n })),
      citesOnlyHere: only(x.domains, per.find((y) => y !== x).domains).slice(0, 4).map(([site, n]) => ({ site, answers: n })),
    })),
    agreement: { brandOverlapPct: r0(jac(A.brands, B.brands) * 100), domainOverlapPct: r0(jac(A.domains, B.domains) * 100), sharedBrands, sharedDomains, promptsOnBoth: both.length, sameBrandFirst: sameFirst },
    disagreements: disagree,
    ids,
    _refs: [...scored.slice(0, 3).flatMap((x) => [...x.a.ids, ...x.b.ids])],
  };
}

/* ---------- why a site or brand is cited ---------- */
function whyCited(plan, rs) {
  const site = plan.subject.sites[0] ? normDomain(plan.subject.sites[0]) : null;
  const brand = !site && plan.subject.brands[0] ? plan.subject.brands[0] : null;
  const subject = site || brand;
  if (!subject) return { found: 0, subject: null, ids: [] };
  let pool = rs, focusMissing = null;
  if (plan.focus && plan.focus.length) {
    const f = pool.filter(focusTest(plan.focus));
    if (f.length) pool = f; else focusMissing = plan.focus;
  }
  const hit = (r) => (site ? cited(r).some((d) => sameSite(d, site)) : named(r).some((m) => fold(m.brand) === fold(brand)));
  const citing = pool.filter(hit);
  const base = { subject, type: site ? "site" : "brand", focus: plan.focus || [], ...(focusMissing ? { focusNotFound: focusMissing } : {}), answersInScope: pool.length, found: citing.length };
  if (!citing.length) return { ...base, ids: [] };
  const eng = new Map(), poolEng = new Map(), kinds = new Map(), poolKinds = new Map(), prompts = new Map(), co = new Map(), coBrands = new Map(), titles = new Map(), snippets = [];
  for (const r of pool) { inc(poolEng, r.platform); inc(poolKinds, promptKind(r.userPrompt)); }
  for (const r of citing) {
    inc(eng, r.platform); inc(kinds, promptKind(r.userPrompt)); inc(prompts, clip(r.userPrompt, 100));
    for (const d of cited(r)) if (!site || !sameSite(d, site)) inc(co, d);
    if (brand) for (const m of named(r)) if (fold(m.brand) !== fold(brand)) inc(coBrands, m.brand);
    if (site) for (const s of r.sources || []) if (s && s.outcome === "cited" && sameSite(normDomain(s.domain || s.url), site)) {
      if (s.title) inc(titles, clip(s.title, 90));
      if (s.snippet && snippets.length < 3 && !snippets.includes(clip(s.snippet, 160))) snippets.push(clip(s.snippet, 160));
    }
  }
  const coKinds = new Map();
  for (const [d, n] of co) inc(coKinds, siteKindOf(d), n);
  const kind = site ? siteKindOf(site) : null;
  const topEng = top(eng, 3).map(([e, n]) => ({ engine: ENGINE_LABEL[e] || e, answers: n, ofAnswers: poolEng.get(e), sharePct: pct(n, poolEng.get(e)) }));
  const topKinds = top(kinds, 3).map(([k, n]) => ({ promptKind: k, answers: n, ofAnswers: poolKinds.get(k), sharePct: pct(n, poolKinds.get(k)) }));
  const coTop = top(co, 6).map(([d, n]) => ({ site: d, answers: n, kind: siteKindOf(d) }));
  const coKindTop = top(coKinds, 2).map(([k]) => k);
  const engPhrase = topEng.filter((x) => x.sharePct >= 1).slice(0, 2).map((x) => x.engine).join(" and ");
  const kindPhrase = topKinds[0] ? `mostly on ${topKinds[0].promptKind} prompts` : "";
  const reading = site
    ? `${subject} is cited in ${citing.length} of ${pool.length} answers (${pct(citing.length, pool.length)}%)${kindPhrase ? `, ${kindPhrase}` : ""}${engPhrase ? ` on ${engPhrase}` : ""}, as ${KIND_WORD[kind] || KIND_WORD.Other}${coKindTop.filter((k) => KIND_PLURAL[k]).length ? ` next to ${coKindTop.filter((k) => KIND_PLURAL[k]).map((k) => KIND_PLURAL[k]).join(" and ")}` : ""}. This is what the answers show; they don't say why the engines chose it.`
    : `${subject} is named in ${citing.length} of ${pool.length} answers (${pct(citing.length, pool.length)}%)${kindPhrase ? `, ${kindPhrase}` : ""}${engPhrase ? ` on ${engPhrase}` : ""}${top(coBrands, 1).length ? `, most often next to ${top(coBrands, 2).map(([b]) => b).join(" and ")}` : ""}. This is what the answers show; they don't say why the engines chose it.`;
  return {
    ...base, sharePct: pct(citing.length, pool.length), siteKind: kind,
    byEngine: topEng, byPromptKind: topKinds,
    prompts: top(prompts, 5).map(([prompt, n]) => ({ prompt, answers: n })),
    ...(site ? { pageTitles: top(titles, 5).map(([title, n]) => ({ title, answers: n })), passages: snippets } : { namedNextTo: top(coBrands, 5).map(([b, n]) => ({ brand: b, answers: n })) }),
    coCited: coTop, reading,
    ids: citing.slice(0, 8).map((r) => r.captureId),
    _refs: citing.slice(0, 8),
  };
}

/* ---------- the sources an engine prefers ---------- */
function engineSources(plan, rs, all) {
  const e = (plan.scope.engines || [])[0];
  if (!e) return { engine: null, ids: [] };
  const mine = rs.filter((r) => r.platform === e);
  const others = all.filter((r) => r.platform !== e);
  const count = (list) => { const m = new Map(); for (const r of list) for (const d of cited(r)) inc(m, d); return m; };
  const mm = count(mine), om = count(others);
  const kinds = new Map();
  let total = 0;
  for (const [d, n] of mm) { inc(kinds, siteKindOf(d), n); total += n; }
  const rows = top(mm, 8).map(([site, n]) => {
    const otherShare = others.length ? (om.get(site) || 0) / others.length : 0;
    const share = mine.length ? n / mine.length : 0;
    return { site, answers: n, sharePct: pct(n, mine.length), kind: siteKindOf(site), onOtherEnginesPct: others.length ? pct(om.get(site) || 0, others.length) : null, ...(others.length && share >= 2 * otherShare && n >= 2 ? { moreThanElsewhere: true } : {}) };
  });
  const ids = mine.filter((r) => cited(r).some((d) => rows.slice(0, 3).some((x) => x.site === d))).slice(0, 8);
  return {
    engine: ENGINE_LABEL[e] || e, answers: mine.length, citations: total, otherEnginesAnswers: others.length,
    topSites: rows, kinds: top(kinds, 4).map(([kind, n]) => ({ kind, citations: n, sharePct: pct(n, total) })),
    ids: ids.map((r) => r.captureId), _refs: ids,
  };
}

/** One pooled analysis over every record in scope. */
export function pooled(intent, plan, recs, allEngineRecs) {
  const notes = [];
  const rs = poolOf(recs, plan);
  let data;
  if (intent === "engine_compare") data = engineCompare(plan, rs, notes);
  else if (intent === "why_cited") data = whyCited(plan, rs);
  else data = engineSources(plan, rs, poolOf(allEngineRecs, plan));
  const refs = (data._refs || []).map(ref);
  delete data._refs;
  return { data, refs, answers: rs.length, notes, engines: [...new Set(rs.map((r) => r.platform))] };
}

/* ---------- per campaign (from campaignInsights) ---------- */
function ownVisibilityByEngine(I) {
  return I.byEngine.map((e) => { const y = e.brands.find((b) => b.yours); return { engine: ENGINE_LABEL[e.engine] || e.engine, answers: e.answers, visibility: y ? r0(y.visibility || 0) : 0, hasOwn: !!y }; });
}

function changes(I, rs) {
  if (!I.previousRun || !I.run.id) return { previousRun: null, ids: [] };
  const own = I.campaign.brand ? fold(I.campaign.brand) : null;
  const cur = rs.filter((r) => runOf(r) === I.run.id && answered(r)), prev = rs.filter((r) => runOf(r) === I.previousRun.id && answered(r));
  const doms = (list) => { const m = new Map(); for (const r of list) for (const d of cited(r)) inc(m, d); return m; };
  const dc = doms(cur), dp = doms(prev);
  const presence = (list) => { const m = new Map(); for (const r of list) { const k = promptKey(r); const here = own ? named(r).some((x) => fold(x.brand) === own) : false; m.set(k, { here: (m.get(k) || {}).here || here, prompt: clip(r.userPrompt, 100) }); } return m; };
  const pc = presence(cur), pp = presence(prev);
  const gained = [], lost = [];
  for (const [k, v] of pc) if (pp.has(k)) { if (v.here && !pp.get(k).here) gained.push(v.prompt); if (!v.here && pp.get(k).here) lost.push(v.prompt); }
  const own1 = I.changes.find((c) => c.yours);
  return {
    run: I.run.date, previousRun: I.previousRun.date, answers: I.run.answers, previousAnswers: I.previousRun.answers,
    yourVisibilityChange: own1 ? own1.visibility : null, brandChanges: I.changes.filter((c) => c.visibility != null && c.visibility !== 0).slice(0, 5).map((c) => ({ brand: c.brand, yours: !!c.yours, visibilityChange: c.visibility })),
    promptsGained: gained.slice(0, 5), promptsLost: lost.slice(0, 5),
    newDomains: top(new Map([...dc.entries()].filter(([d]) => !dp.has(d))), 5).map(([site, n]) => ({ site, answers: n })),
    droppedDomains: top(new Map([...dp.entries()].filter(([d]) => !dc.has(d))), 5).map(([site, n]) => ({ site, answers: n })),
    ids: [],
  };
}

function weakest(I) {
  const engines = ownVisibilityByEngine(I).sort((a, b) => a.visibility - b.visibility);
  const prompts = I.prompts.filter((p) => p.answers > 0).map((p) => ({ prompt: p.prompt, kind: promptKind(p.prompt), namedIn: p.yoursIn, of: p.answers, rivalsNamed: p.rivalsNamed.slice(0, 3), ids: p.ids }))
    .sort((a, b) => a.namedIn / a.of - b.namedIn / b.of || b.rivalsNamed.length - a.rivalsNamed.length).slice(0, 5);
  const kinds = new Map();
  for (const p of I.prompts) { const k = promptKind(p.prompt); const row = kinds.get(k) || { promptKind: k, prompts: 0, namedIn: 0, of: 0 }; row.prompts++; row.namedIn += p.yoursIn; row.of += p.answers; kinds.set(k, row); }
  const byKind = [...kinds.values()].map((x) => ({ ...x, visibility: pct(x.namedIn, x.of) })).sort((a, b) => a.visibility - b.visibility);
  const topics = I.topics.filter((t) => t.yourVisibility != null).sort((a, b) => a.yourVisibility - b.yourVisibility).slice(0, 3).map((t) => ({ topic: t.topic, answers: t.answers, yourVisibility: r0(t.yourVisibility) }));
  return { engines, prompts: prompts.map(({ ids, ...x }) => x), byKind, topics, ids: prompts.flatMap((p) => p.ids).slice(0, 8) };
}

function opportunities(plan, I, rs) {
  const w = weakest(I);
  const own = I.campaign.brand ? fold(I.campaign.brand) : null;
  const out = {
    brand: I.campaign.brand,
    absentFrom: { prompts: I.absent.length, of: I.prompts.length, examples: I.absent.slice(0, 5).map((x) => ({ prompt: x.prompt, rivalsNamed: x.rivalsNamed.slice(0, 3) })) },
    sitesCitingRivalsNotYou: I.sources.gaps.slice(0, 6).map((x) => ({ site: x.site, kind: x.kind, answers: x.withRivalsOnly })),
    weakestEngines: w.engines.slice(0, 2), weakestPromptKinds: w.byKind.slice(0, 2),
    rivalsFirst: I.rivalWins.slice(0, 3).map((x) => ({ brand: x.brand, namedFirst: x.namedFirst, withoutYou: x.inAnswersWithoutYou })),
    ids: [...I.absent.flatMap((x) => x.ids), ...I.sources.gaps.flatMap((x) => x.ids)].slice(0, 8),
  };
  const site = plan.subject.sites[0] ? normDomain(plan.subject.sites[0]) : null;
  if (site) {
    const citing = rs.filter((r) => answered(r) && cited(r).some((d) => sameSite(d, site)));
    const without = citing.filter((r) => !own || !named(r).some((m) => fold(m.brand) === own));
    const rivals = new Map(); for (const r of without) for (const m of named(r)) inc(rivals, m.brand);
    out.site = { site, answersCiting: citing.length, namingYou: citing.length - without.length, notNamingYou: without.length, rivalsNamedThere: top(rivals, 4).map(([b, n]) => ({ brand: b, answers: n })), prompts: [...new Set(without.map((r) => clip(r.userPrompt, 90)))].slice(0, 4) };
    out.ids = [...without.slice(0, 8).map((r) => r.captureId), ...out.ids].slice(0, 8);
  }
  return out;
}

function summary(I) {
  const y = I.overview.find((b) => b.yours), lead = I.overview[0];
  const w = ownVisibilityByEngine(I).sort((a, b) => a.visibility - b.visibility);
  const own1 = I.changes.find((c) => c.yours);
  return {
    run: I.run.date, answers: I.run.answers, engines: I.run.engines.map((e) => ENGINE_LABEL[e] || e), prompts: I.prompts.length,
    yourBrand: y ? { brand: y.brand, visibility: r0(y.visibility || 0), shareOfVoice: r0(y.shareOfVoice || 0), rank: I.overview.findIndex((b) => b.yours) + 1, of: I.overview.length } : null,
    leader: lead && !lead.yours ? { brand: lead.brand, visibility: r0(lead.visibility || 0) } : null,
    topSites: I.sources.top.slice(0, 4).map((x) => ({ site: x.site, answers: x.answersCiting, kind: x.kind })),
    yourSiteSharePct: I.sources.ownSiteShare != null ? r0(I.sources.ownSiteShare) : null,
    absentFrom: I.absent.length, weakestEngine: w[0] || null,
    changeSincePrevious: own1 && own1.visibility != null ? { since: I.previousRun && I.previousRun.date, visibilityChange: own1.visibility } : null,
    ids: I.prompts.flatMap((x) => x.ids).slice(0, 8),
  };
}

/** One per-campaign analysis. */
export function perCampaign(intent, plan, I, rs) {
  if (intent === "changes") return changes(I, rs);
  if (intent === "weakest") return weakest(I);
  if (intent === "recommend") return opportunities(plan, I, rs);
  return summary(I);
}

export { HISTORY_ID };
