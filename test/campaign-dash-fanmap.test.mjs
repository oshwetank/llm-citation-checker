/*
 * campaign-dash-fanmap.test.mjs — 1.0.9: Prompts & fan-outs, the Branded /
 * Informational switch, prompts that open Analyze, the cited-page popup and
 * Most-cited pages (dashRecords + dashModel).
 * Run: node test/campaign-dash-fanmap.test.mjs
 */
import { dashRecords, dashModel, DASH_DEFAULTS, DASH_PAGE_IDS } from "../src/lib/campaignDash.js";
import { DASH_TEMPLATE } from "../ui/campaignDashTemplate.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const brands = [{ name: "Zento", url: "https://zento.example", isOwn: true }, { name: "Kovo", url: "https://kovo.example" }];
const prompts = [
  { id: "q0", text: "Is Zento good for the gym?", tags: ["Brand"] },
  { id: "q1", text: "best earbuds for running", tags: ["Sport"] },
  { id: "q2", text: "how long do earbuds last", tags: ["Sport"] },
];
const runs = [{ id: "r0", startedAt: Date.UTC(2026, 10, 1) }];
let n = 0;
const rec = (engine, q, text, extra = {}) => ({
  captureId: "c" + ++n, platform: engine, userPrompt: q.text, capturedAt: 1000 + n, answerText: text, answerChars: text.length, searched: true,
  geo: { runId: "r0", promptId: q.id, tags: q.tags }, brandMentions: [], products: [], places: [], images: [], ads: [],
  sources: [{ domain: "rtings.com", url: "https://rtings.com/best", title: "Best earbuds", outcome: "cited" }], fanout: {}, ...extra,
});
const records = [];
for (const q of prompts) {
  const text = q.id === "q0" ? "Zento is a solid pick." : "Kovo and others make good earbuds.";
  const bm = q.id === "q0" ? [{ brand: "Zento", count: 1, firstIndex: 0 }] : [{ brand: "Kovo", count: 1, firstIndex: 0 }];
  records.push(rec("chatgpt", q, text, { brandMentions: bm, fanout: { search: [q.text + " 2026", q.text + " reddit"] } }));
  records.push(rec("gemini", q, text, { brandMentions: bm }));
}
records.push(rec("aimode", prompts[1], "Kovo again.", { brandMentions: [{ brand: "Kovo", count: 1, firstIndex: 0 }], sources: [{ domain: "rtings.com", url: "https://rtings.com/best", title: "Best earbuds", outcome: "cited" }, { domain: "x.example", url: "https://x.example/a", title: "x", outcome: "read" }] }));

const data = dashRecords(records, { brands, prompts, runs, engines: ["chatgpt", "gemini", "aimode"] });
const opened = [];
let patch = null;
const act = { set(p) { patch = p; }, toast() {}, openCapture(id) { opened.push(id); } };
const model = (st) => dashModel(JSON.parse(JSON.stringify(data)), Object.assign(DASH_DEFAULTS(), st), act);

console.log("prompt types come with the rows");
check("a prompt naming the own brand is branded", data.prompts[0].info === false);
check("prompts naming no brand are informational", data.prompts[1].info === true && data.prompts[2].info === true);
check("rows carry when they were captured", data.recs.every((r) => r.at > 0));

console.log("Prompts & fan-outs");
check("the page is in the menu after Engine searches", DASH_PAGE_IDS.indexOf("fanmap") === DASH_PAGE_IDS.indexOf("searches") + 1);
const fm = model({ page: "fanmap" });
check("every prompt is a row, one cell per engine in view", fm.is.fanmap && fm.fm.rows.length === 3 && fm.fm.rows.every((r) => r.cells.length === 3), fm.fm.rows.length);
const q1 = fm.fm.rows.find((r) => r.text === "best earbuds for running");
check("a publishing engine shows its count", q1.cells[0].t === "2" && q1.cells[0].num === true, JSON.stringify(q1.cells));
check("an engine that doesn't publish says Not shown, never 0", q1.cells[1].t === "Not shown" && q1.cells[2].t === "Not shown", JSON.stringify(q1.cells));
check("an engine with no answer shows a dash", model({ page: "fanmap", engines: ["chatgpt", "aimode"] }).fm.rows.find((r) => r.text === "how long do earbuds last").cells[1].t === "–");
check("the Type chip and the tag", q1.typeLabel === "Informational" && q1.tag === "Sport" && fm.fm.rows[0].typeLabel === "Branded");
check("filter: Branded", model({ page: "fanmap", fseg: "b" }).fm.rows.length === 1);
check("filter: Informational", model({ page: "fanmap", fseg: "i" }).fm.rows.length === 2);
check("the tabs count each type", fm.fm.tabs.map((t) => t.label).join() === "All · 3,Branded · 1,Informational · 2", fm.fm.tabs.map((t) => t.label).join());
check("a row opens to the searches per engine", model({ page: "fanmap", fopen: [1] }).fm.rows.find((r) => r.isOpen).det[0].queries.length === 2);
check("the KPIs read the publishing engine", fm.kpis[0].value === "6" && fm.kpis[1].value === "3", JSON.stringify(fm.kpis.map((k) => k.value)));
check("the note names the engines that don't publish", /Gemini and AI Mode don’t publish/.test(fm.fm.note), fm.fm.note);
check("paged", fm.fm.pg.label === "1–3 of 3");

console.log("Branded / Informational on the Overview");
const all = model({ page: "overview" });
check("the switch shows three tabs", all.seg.show && all.seg.tabs.length === 3 && all.seg.tabs[1].label === "Branded · 1" && all.seg.tabs[2].label === "Informational · 2", JSON.stringify(all.seg.tabs.map((t) => t.label)));
const br = model({ page: "overview", seg: "b" });
check("Branded is the same cards on branded prompts only", br.is.overview && !br.is.info && br.scopeLine === "2 answers · 1 prompts", br.scopeLine);
const inf = model({ page: "overview", seg: "i" });
check("Informational has its own cards", inf.is.info && !inf.is.overview);
check("its KPIs", inf.kpis.map((k) => k.label).join() === "Surfaced unprompted,Your site linked,Pages cited per answer,Informational prompts", inf.kpis.map((k) => k.label).join());
check("Surfaced unprompted counts answers naming the brand", inf.kpis[0].value === "0%" && inf.kpis[3].value === "2");
check("Domains the engines trust", inf.io.domTitle === "Domains the engines trust" && inf.io.domains[0].d === "rtings.com");
check("Surfaced, engine by engine", inf.io.engines.length === 3 && inf.io.engines[0].v === "0%");
check("Where the brand doesn't come up, by tag", inf.io.missTitle === "Where Zento doesn’t come up" && inf.io.tags[0].t === "Sport" && inf.io.tags[0].v === "0 of 5", JSON.stringify(inf.io.tags));
check("other pages have no switch", !model({ page: "gaps" }).seg.show);

console.log("prompts open Analyze");
const pr = model({ page: "prompts" });
const row = pr.pr.rows[0];
row.open();
check("the prompt opens its newest answer", opened.length === 1 && /^c\d+$/.test(opened[0]), opened.join());
patch = null; row.openAll({ stopPropagation() {} });
check("All engines opens the drawer", patch && patch.drawer != null, JSON.stringify(patch));
check("the template has the All engines button and no drawer-only prompt link", DASH_TEMPLATE.includes("{{r.openAll}}"));

console.log("cited pages");
const sa = model({ page: "sources" });
check("Most-cited pages lists each page once, by prompts", sa.mp.rows[0].url === "rtings.com/best" && sa.mp.rows[0].p === 3 && sa.mp.rows[0].n === 7, JSON.stringify(sa.mp.rows[0]));
patch = null; sa.mp.rows[0].openUrl();
check("a page opens the popup", patch && patch.urlPop === "rtings.com/best", JSON.stringify(patch));
const up = model({ page: "sources", urlPop: "rtings.com/best" }).up;
check("the popup names the page and its link", up.open && up.title === "Best earbuds" && up.href === "https://rtings.com/best" && up.url === "rtings.com/best");
check("KPIs per engine", up.kpis.map((k) => k.label + "=" + k.value).join() === "Prompts=3,ChatGPT=3,Gemini=3,AI Mode=1", up.kpis.map((k) => k.label + "=" + k.value).join());
check("every prompt it was cited on, with Type, tag and who cited it", up.rows.length === 3 && up.rows[0].typeLabel && up.rows[0].tag && up.rows.find((r) => r.text === "best earbuds for running").engs.length === 3);
check("a read-only engine is listed apart", model({ page: "sources", urlPop: "x.example/a" }).up.rows[0].hasRead === true);
check("the popup closes", (() => { patch = null; up.close(); return patch && patch.urlPop === null; })());
check("no popup when none is asked for", model({ page: "sources" }).up.open === false);
check("every cited URL hole is a button in the template", ["{{r.openUrl}}", "{{s.openUrl}}", "{{up.href}}"].every((h) => DASH_TEMPLATE.includes(h)));

console.log("wording");
check("Kind is Type, Site is Domain in the dashboard", !/<span>Kind<\/span>|Kind of answer|Most-cited sites|Sites the engines/.test(DASH_TEMPLATE) && DASH_TEMPLATE.includes("Most-cited domains"));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
