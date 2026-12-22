/*
 * dashSummary.js — the Dashboard's summary panels (1.3.0, from the mockup
 * the owner approved: "Build the Dashboard").
 *
 * Pure: it reads the rows historyView() leaves in the list (and, for the
 * changes, the list the same filters left one period earlier) and returns
 * the numbers the panels draw. No answer text, no storage.
 */
import { sameBrand } from "./funnel-omitted.js";
import { ENGINE_ORDER, KINDS } from "./historyView.js";

/* How many days back the previous period starts, for the periods that have
 * one. "all" and a custom span have no "before". */
export const PERIOD_SPAN = { today: 1, yesterday: 1, "3d": 3, "7d": 7, "30d": 30 };

const sum = (list, f) => list.reduce((a, r) => a + (f(r) || 0), 0);
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

/**
 * @param list  rows in the list now (historyView(...).list)
 * @param prev  rows the same filters left in the previous period, or null
 * @returns {{ kpis, sites, brands, engines, kinds, insights, ownKnown }}
 */
export function dashSummary(list, prev = null, { maxRows = 6 } = {}) {
  const rows = list || [];
  const own = rows.filter((r) => r.namesYou !== null && r.namesYou !== undefined);
  const ownKnown = own.length > 0;
  const ownNames = [...new Set(rows.map((r) => r.ownName).filter(Boolean))];
  const ownDomains = new Set(rows.map((r) => r.ownDomain).filter(Boolean));

  const measure = (rs) => {
    const o = rs.filter((r) => r.namesYou !== null && r.namesYou !== undefined);
    return {
      prompts: rs.length,
      pages: sum(rs, (r) => r.pages),
      searches: sum(rs, (r) => r.searches),
      namesYou: o.length ? pct(o.filter((r) => r.namesYou).length, o.length) : null,
    };
  };
  const now = measure(rows);
  const before = prev ? measure(prev) : null;
  const delta = (k) => (before && before[k] !== null && now[k] !== null ? now[k] - before[k] : null);
  const kpis = [
    { id: "prompts", label: "Prompts", value: now.prompts, delta: delta("prompts") },
    { id: "pages", label: "Pages read", value: now.pages, delta: delta("pages") },
    { id: "searches", label: "Searches run", value: now.searches, delta: delta("searches") },
    ownKnown
      ? { id: "you", label: "Answers naming you", value: now.namesYou, unit: "%", delta: delta("namesYou"), deltaUnit: " pts" }
      : { id: "engines", label: "Engines", value: ENGINE_ORDER.filter((e) => rows.some((r) => r.engines.includes(e))).length, delta: null },
  ];

  // Sites: in how many of these prompts' answers each one was cited.
  const siteMap = new Map();
  rows.forEach((r) => (r.sites || []).forEach((x) => { if (x.cited) siteMap.set(x.domain, (siteMap.get(x.domain) || 0) + 1); }));
  const allSites = [...siteMap.entries()].map(([domain, n]) => ({ domain, n, you: ownDomains.has(domain) }))
    .sort((a, b) => b.n - a.n || a.domain.localeCompare(b.domain));

  // Brands: in how many of these prompts' answers each one was named.
  const brandList = [];
  rows.forEach((r) => (r.brandNames || []).forEach((b) => {
    const hit = brandList.find((x) => sameBrand(x.name, b));
    if (hit) hit.n++; else brandList.push({ name: b, n: 1 });
  }));
  brandList.forEach((b) => { b.you = ownNames.some((o) => sameBrand(o, b.name)); });
  brandList.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

  const engines = ENGINE_ORDER.map((id) => ({ id, n: rows.filter((r) => r.engines.includes(id)).length })).filter((e) => e.n);
  const kinds = KINDS.map((k) => ({ id: k.id, label: k.label, n: rows.filter((r) => r.kind === k.id).length })).filter((k) => k.n);

  // Two plain sentences, only when the numbers carry them.
  const insights = [];
  const top = allSites[0];
  if (top && top.n >= 2) {
    const tie = allSites[1] && allSites[1].n === top.n;
    const yours = [...ownDomains].map((d) => siteMap.get(d) || 0);
    insights.push({
      kind: "site", domain: top.domain,
      text: `${top.domain} was cited for ${top.n} of ${rows.length} prompts${tie ? ", as often as any site" : ", more than any other site"}.`
        + (ownDomains.size && !top.you ? ` Your site was cited for ${Math.max(0, ...yours)}.` : ""),
    });
  }
  const per = ENGINE_ORDER.map((id) => {
    const rs = rows.filter((r) => r.searchesBy && id in r.searchesBy);
    return { id, n: rs.length, avg: rs.length ? sum(rs, (r) => r.searchesBy[id]) / rs.length : 0 };
  }).filter((e) => e.n >= 2);
  if (per.length >= 2) {
    const hi = per.reduce((a, b) => (b.avg > a.avg ? b : a));
    const lo = per.reduce((a, b) => (b.avg < a.avg ? b : a));
    if (hi.avg - lo.avg >= 0.5) insights.push({ kind: "engines", engine: hi.id, other: lo.id, hi: Math.round(hi.avg * 10) / 10, lo: Math.round(lo.avg * 10) / 10 });
  }

  return {
    kpis, ownKnown, engines, kinds, insights,
    sites: allSites.slice(0, maxRows), siteCount: allSites.length,
    brands: brandList.slice(0, maxRows), brandCount: brandList.length,
  };
}
