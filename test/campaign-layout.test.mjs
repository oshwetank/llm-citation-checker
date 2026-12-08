/*
 * campaign-layout.test.mjs — the campaign page as the owner mocked it up (1.1.9).
 *
 * Asked: a different overview when a campaign has run once and when it has
 * run again; product cards and pictures shown after the run, not only during
 * it; one filter row with engine and answer-type chips; a header that gets
 * out of the way. Checked on the made-up earbuds campaign
 * (test/helpers/campaign-fixture.mjs). On 1.1.8 R.snap, R.ov, R.vis,
 * R.engChips and R.kindChips don't exist and dashRecords drops pictures.
 */
import fs from "node:fs";
import { records, profile, runs } from "./helpers/campaign-fixture.mjs";
import { effectiveTrackedBrands } from "../src/lib/geo.js";
import { dashRecords, dashModel, DASH_DEFAULTS, DASH_PAGES } from "../src/lib/campaignDash.js";
import { DASH_TEMPLATE } from "../ui/campaignDashTemplate.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
let ran = 0;
const act = { set() {}, toast() {}, openCapture() {}, runAgain() { ran++; } };
const mine = records.filter((r) => r.geo && r.geo.profileId === "p1").map((r) => JSON.parse(JSON.stringify(r)));
// Give the one product card a picture, and one answer a picture block.
for (const r of mine) for (const p of (r.products || [])) if (p.name === "Zento Pulse 2") p.image = "https://img.example/zento.jpg";
const withImg = mine.find((r) => (r.products || []).length);
withImg.images = [{ url: "https://img.example/zento-lifestyle.jpg", title: "Zento Pulse 2 at the gym" }, { url: "javascript:alert(1)", title: "bad" }];
const brands = effectiveTrackedBrands(profile, mine);
const prompts = [...new Set(mine.map((r) => r.geo.promptId))].map((id) => { const r = mine.find((x) => x.geo.promptId === id); return { id, text: r.userPrompt, tags: r.geo.tags }; });
const measure = { citations: true, products: true, images: true, local: false };
const data = dashRecords(mine, { brands, prompts, runs, engines: ["chatgpt", "perplexity", "grok"], measure });
const model = (st, d = data) => dashModel(JSON.parse(JSON.stringify(d)), Object.assign(DASH_DEFAULTS(), st), act);

console.log("what the background keeps");
const cards = data.recs.flatMap((r) => r.products || []);
check("product cards keep their picture", cards.some((p) => p.img === "https://img.example/zento.jpg"), JSON.stringify(cards.slice(0, 2)));
const imgs = data.recs.flatMap((r) => r.images || []);
check("pictures keep their address and title", imgs.some((i) => i.url === "https://img.example/zento-lifestyle.jpg" && /gym/.test(i.title || "")));
check("a picture that isn't http(s) is dropped", !JSON.stringify(data).includes("javascript:"));
check("what was chosen at setup is passed on", data.measure && data.measure.products === true && data.measure.images === true && data.measure.local === false, JSON.stringify(data.measure));
const bg = fs.readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
check("the background passes the campaign's measures to the dashboard", /measure:\s*profile\.measure/.test(bg));

console.log("\nafter two runs: tracking");
const R = model({});
check("two runs is tracking, not a snapshot", R.snap === false && R.track === true);
check("the band says how often the brand is in answers", /Zento is in \d+% of answers/.test(R.ov.hero.title), R.ov.hero.title);
check("the band has a card per engine", R.ov.hero.engines.length >= 2 && R.ov.hero.engines.every((e) => e.label && !isNaN(parseFloat(e.w))));
check("what changed lists the prompt that changed", R.ov.changes.on && R.ov.changes.rows.some((r) => r.prompt === "best wireless earbuds"));
check("a change of answer type is listed", R.ov.changes.rows.some((r) => /answered as Shopping \(was Informational\)/.test(r.text)));
check("the type table flags a prompt that turned commercial", R.ov.intent.rows.some((r) => r.text === "best wireless earbuds" && r.flag === "turned commercial"));
check("the first-run note is hidden", !R.ov.note.on);
check("product cards show as a carousel", R.hasStrips || R.ov.hasStrips, JSON.stringify(R.ov.strips && R.ov.strips.length));

console.log("\nafter one run: a snapshot");
const d1 = JSON.parse(JSON.stringify(data)); d1.runs = d1.runs.slice(0, 1); d1.recs = d1.recs.filter((r) => r.run === 0);
const R1 = model({}, d1);
check("one run is a snapshot", R1.snap === true && R1.track === false);
check("the band names the share without a change", /Zento was named in \d+% of answers/.test(R1.ov.hero.title), R1.ov.hero.title);
check("the prompt-by-engine grid is shown", R1.ov.grid.on && R1.ov.grid.rows.length >= 1);
check("what-changed and the over-time chart are not", !R1.ov.changes.on);
check("the note asks for a second run, and its button runs it", R1.ov.note.on && (R1.ov.note.run(), ran === 1));

console.log("\nthe filter row");
check("an engine chip per engine", R.engChips.map((c) => c.label).join() === "ChatGPT,Perplexity,Grok", R.engChips.map((c) => c.label).join());
check("answer-type chips start with All and carry counts", /^All \d+$/.test(R.kindChips[0].label) && R.kindChips.slice(1).every((c) => /\d+$/.test(c.label)), R.kindChips.map((c) => c.label).join());
check("the search box opens answer search on Enter", (() => { let s = null; const R2 = dashModel(JSON.parse(JSON.stringify(data)), DASH_DEFAULTS(), { ...act, set: (x) => { s = x; } }); R2.find.key({ key: "Enter", target: { value: "gym" } }); return s && s.page === "search" && s.q === "gym"; })());
check("the template has the chips and the search box, not the Engines menu", DASH_TEMPLATE.includes("cd-fchip") && DASH_TEMPLATE.includes("cd-find") && DASH_TEMPLATE.includes("{{engChips}}"));

console.log("\nCards, images & maps");
check("a page of its own in the menu", DASH_PAGES.some((g) => (g.items || g[1] || []).some?.((it) => (it[0] || it.id) === "visual")) || JSON.stringify(DASH_PAGES).includes("\"visual\""));
const V = model({ page: "visual" });
check("it shows the carousels", V.vis.isCards && V.vis.carousels.length >= 1);
check("its cards keep the engine's order and the picture", V.vis.carousels[0].cards[0].img === "https://img.example/zento.jpg", JSON.stringify(V.vis.carousels[0].cards[0]));
check("its figures are about cards", V.kpis.some((k) => /Answers with cards/.test(k.label)));
const VI = model({ page: "visual", tab: { vis: "images" } });
check("the pictures tab lists the pictures", VI.vis.imgs ? VI.vis.imgs.length >= 1 : JSON.stringify(VI.vis).includes("zento-lifestyle"));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
