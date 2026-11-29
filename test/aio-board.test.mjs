/*
 * aio-board.test.mjs — AI Overviews on the campaign board (1.0.8, approved
 * mockup of 28 Nov 2026): a search where Google showed no overview is "no
 * overview", counted as answered rather than missing and left out of
 * visibility; the engine is off until a campaign ticks it; full names reach
 * the board's brand rows.
 * Run: node test/aio-board.test.mjs
 */
import { campaignView, noOverview } from "../src/lib/campaignView.js";
import { ENGINES, defaultEngines, makeProfile } from "../src/lib/geo.js";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};

console.log("the engine");
check("AI Overviews is registered, beta", ENGINES.some((e) => e.id === "aio" && e.available && e.beta && e.label === "AI Overviews"));
check("on by default, like AI Mode", defaultEngines().some((e) => e.id === "aio") && defaultEngines().some((e) => e.id === "aimode"));
check("a campaign that ticks it keeps it", makeProfile({ name: "x", ownBrand: "Zento", engines: ["aio"] }).engines.join() === "aio");

const T = 1_800_000_000_000;
const profile = { id: "p1", brand: { name: "Zento" }, competitors: [{ name: "Kovo" }], engines: ["chatgpt", "aio"] };
const brands = [{ name: "Zento", isOwn: true }, { name: "Kovo" }];
const prompts = [{ id: "q1", text: "best headphones", tags: [] }, { id: "q2", text: "how to clean earbuds", tags: [] }];
const rec = (platform, promptId, extra) => ({
  captureId: `${platform}-${promptId}`, platform, capturedAt: T, geo: { profileId: "p1", runId: "r1", promptId, tags: [] }, searched: true,
  userPrompt: prompts.find((p) => p.id === promptId).text, answerText: "x", answerChars: 300,
  fanout: { search: [], shopping: [], image: [] }, sources: [], brandMentions: [], products: [], places: [], images: [], ads: [], platformSpecific: {}, ...extra,
});
const m = (brand, count, names) => ({ brand, count, firstIndex: 1, passages: [], ...(names ? { names } : {}) });
const recs = [
  rec("chatgpt", "q1", { brandMentions: [m("Zento", 2, [{ name: "Zento Pulse 2", count: 2 }]), m("Kovo", 1)] }),
  rec("aio", "q1", { brandMentions: [m("Kovo", 2, [{ name: "Kovo Air", count: 1 }]), m("Zento", 1, [{ name: "Zento Pulse 2", count: 1 }])], platformSpecific: { overview: "shown" } }),
  rec("chatgpt", "q2", { brandMentions: [m("Zento", 1)] }),
  rec("aio", "q2", { answerText: "", answerChars: 0, platformSpecific: { overview: "none" } }),
];
check("noOverview knows the record", noOverview(recs[3]) && !noOverview(recs[1]) && !noOverview(recs[2]));

const v = campaignView(recs, { profile, brands, prompts });
const e = v.overview.engines.find((x) => x.id === "aio");
console.log("the board");
check("AI Overviews: 1 overview of 2 searches", e && e.answered === 1 && e.sent === 2 && e.noOverviews === 1, JSON.stringify(e && { a: e.answered, s: e.sent, n: e.noOverviews }));
const q = v.quality ? v.quality.find((x) => x.engine === "aio") : null;
check("no overview is not missing", !q || q.missing === 0, JSON.stringify(q));
const p2 = v.prompts.find((p) => p.text === "how to clean earbuds");
const ix = v.engines.indexOf("aio");
check("its cell says no overview", p2 && p2.cells[ix] && p2.cells[ix].noOverview === true && p2.cells[ix].answered === false, JSON.stringify(p2 && p2.cells));
check("…and stays out of visibility (ChatGPT's answer alone)", p2 && p2.visibility === 100, String(p2 && p2.visibility));
const zr = v.brands.all.find((b) => b.name === "Zento");
check("full names on the board's brand row, summed", zr && zr.names && zr.names[0].name === "Zento Pulse 2" && zr.names[0].count === 3, JSON.stringify(zr && zr.names));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
