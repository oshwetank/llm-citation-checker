/*
 * dash-summary.test.mjs — the Dashboard's summary panels (1.3.0): the numbers,
 * the sites and brands, the engines and kinds, the two sentences, and the
 * site and brand filters in historyView(). Made-up captures only.
 *
 * On 1.2.1 this fails at import: src/lib/dashSummary.js does not exist.
 */
import { historyRows, historyView } from "../src/lib/historyView.js";
import { dashSummary, PERIOD_SPAN } from "../src/lib/dashSummary.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const NOW = Date.now();
const H = 3600000;
let n = 0;
const cap = (platform, prompt, { at = NOW - H, cited = [], read = [], brands = [], queries = [], profileId } = {}) => ({
  captureId: `c${++n}`, platform, userPrompt: prompt, capturedAt: at, searched: queries.length > 0,
  sources: [...cited.map((d) => ({ domain: d, url: `https://${d}/a`, outcome: "cited" })), ...read.map((d) => ({ domain: d, url: `https://${d}/b`, outcome: "read" }))],
  brandMentions: brands.map((b) => ({ brand: b, count: 1 })),
  fanout: { search: queries.map((q) => ({ query: q })) },
  ...(profileId ? { geo: { profileId } } : {}),
});
const profiles = [{ id: "p1", name: "Shoes", brand: { name: "Zento", url: "https://zento.example" } }];
const recs = [
  cap("chatgpt", "best running shoes for flat feet", { cited: ["reviews.example", "zento.example"], brands: ["Zento", "Kovo"], queries: ["running shoes flat feet", "best stability shoes"], profileId: "p1" }),
  cap("gemini", "best running shoes for flat feet", { cited: ["reviews.example"], brands: ["Kovo"], queries: [], profileId: "p1" }),
  cap("chatgpt", "trail shoes for wet rocks", { cited: ["reviews.example", "forum.example"], read: ["shop.example"], brands: ["Kovo", "Nimbli"], queries: ["trail shoes grip wet", "vibram trail shoes", "wet rock shoes"], profileId: "p1" }),
  cap("gemini", "cheap gym shoes", { cited: ["shop.example"], brands: ["Nimbli"], queries: [], profileId: "p1" }),
  cap("gemini", "how to clean white sneakers", { at: NOW - 3 * H, cited: [], brands: [], queries: [], profileId: "p1" }),
  cap("chatgpt", "old prompt from ten days ago", { at: NOW - 10 * 24 * H, cited: ["reviews.example"], brands: ["Kovo"], queries: ["x"], profileId: "p1" }),
];
const rows = historyRows(recs, { profiles });
const base = { query: "", scope: { prompts: true, answers: true, fan: true }, engines: {}, kinds: {}, period: "7d", campaigns: "group" };

console.log("\nRows know the cited sites, the brands and your brand");
{
  const r = rows.find((x) => x.text === "best running shoes for flat feet");
  check("brand names kept, not just counted", r.brandNames.join() === "Zento,Kovo", r.brandNames.join());
  check("your brand comes from the campaign", r.ownName === "Zento" && r.ownDomain === "zento.example", `${r.ownName} ${r.ownDomain}`);
  check("an answer naming it is marked", r.namesYou === true);
  check("one that doesn't is marked too", rows.find((x) => x.text === "cheap gym shoes").namesYou === false);
  check("searches counted per engine", r.searchesBy.chatgpt === 2 && r.searchesBy.gemini === 0, JSON.stringify(r.searchesBy));
  const bare = historyRows([cap("chatgpt", "a prompt with no campaign", { brands: ["Kovo"] })]);
  check("no brand of yours known: neither yes nor no", bare[0].namesYou === null);
}

console.log("\nA site or a brand picks the prompts");
{
  const v = historyView(rows, base, { now: NOW });
  check("seven days leaves four prompts", v.list.length === 4, String(v.list.length));
  const bySite = historyView(rows, { ...base, site: "forum.example" }, { now: NOW });
  check("a site: only prompts whose answers cited it", bySite.list.map((r) => r.text).join() === "trail shoes for wet rocks", bySite.list.map((r) => r.text).join());
  const readOnly = historyView(rows, { ...base, site: "shop.example" }, { now: NOW });
  check("a page only read doesn't count as cited", readOnly.list.map((r) => r.text).join() === "cheap gym shoes", readOnly.list.map((r) => r.text).join());
  const byBrand = historyView(rows, { ...base, brand: "nimbli" }, { now: NOW });
  check("a brand: only prompts whose answers named it, any case", byBrand.list.length === 2, byBrand.list.map((r) => r.text).join(" | "));
}

console.log("\nThe summary");
{
  const v = historyView(rows, base, { now: NOW });
  const prev = historyView(rows, base, { now: NOW - PERIOD_SPAN["7d"] * 24 * H }).list;
  const s = dashSummary(v.list, prev);
  const k = Object.fromEntries(s.kpis.map((x) => [x.id, x]));
  check("prompts", k.prompts.value === 4, String(k.prompts.value));
  check("searches run, from the latest answers", k.searches.value === 5, String(k.searches.value));
  check("pages read", k.pages.value === 7, String(k.pages.value));
  check("answers naming you, as a share", k.you && k.you.value === 25 && k.you.unit === "%", JSON.stringify(k.you));
  check("change from the seven days before", k.prompts.delta === 3, String(k.prompts.delta));
  check("most cited site first, with how many prompts", s.sites[0].domain === "reviews.example" && s.sites[0].n === 2, JSON.stringify(s.sites[0]));
  check("your site is marked", s.sites.find((x) => x.domain === "zento.example")?.you === true);
  check("brands by how many answers named them", s.brands.map((b) => `${b.name}:${b.n}`).join() === "Kovo:2,Nimbli:2,Zento:1", s.brands.map((b) => `${b.name}:${b.n}`).join());
  check("your brand is marked", s.brands.find((b) => b.name === "Zento").you === true);
  check("engines with their prompts", s.engines.map((e) => `${e.id}:${e.n}`).join() === "chatgpt:2,gemini:3", s.engines.map((e) => `${e.id}:${e.n}`).join());
  const site = s.insights.find((x) => x.kind === "site");
  check("a sentence on the most cited site, and yours", site && /^reviews\.example was cited for 2 of 4 prompts/.test(site.text) && /Your site was cited for 1\./.test(site.text), site && site.text);
  const eng = s.insights.find((x) => x.kind === "engines");
  check("a sentence on which engine searched more", eng && eng.engine === "chatgpt" && eng.hi === 2.5 && eng.other === "gemini" && eng.lo === 0, JSON.stringify(eng));
  const none = dashSummary(historyRows([cap("chatgpt", "no campaign here", { cited: ["a.example"] })]));
  check("no brand of yours: the fourth number is the engines", none.kpis[3].id === "engines" && none.kpis[3].value === 1, JSON.stringify(none.kpis[3]));
  check("no change without a period before", none.kpis.every((x) => x.delta === null));
  check("one citation isn't worth a sentence", !none.insights.length);
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
