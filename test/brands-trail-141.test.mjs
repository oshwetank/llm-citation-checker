/* brands-trail-141.test.mjs — 1.4.1: a beginner shoe question asked on
 * five engines (owner's audit, 27 Dec 2026), with made-up brands.
 *   - a maker named with ordinary words ("Bright Path") is proven by the
 *     model written after it in a table or bold slot ("Corvo v9");
 *   - "certain Trelli Gel-Ridge models" names Trelli;
 *   - two models of one maker are one brand, not two.
 * Run: node test/brands-trail-141.test.mjs */
import { brandVerdict, evidenceOf, sortNames } from "../src/lib/brandVerdict.js";
import { detectBrands } from "../src/lib/brands.js";
let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const prompt = "best walking shoes for beginners";
const v = (name, text) => brandVerdict(name, { text, evidence: evidenceOf({}), tracked: [], prompt }).type;

console.log("a maker of ordinary words, proven by its model");
const table = "| Shoe | Why |\n|---|---|\n| **Kestrel Cascade 20** | Stable |\n| **Bright Path Corvo v9** | Plush, a great price |\nBright Path makes wide sizes, on a bright path.";
check("table cell + uncommon model word", v("Bright Path", table) === "brand", v("Bright Path", table));
check("bold + version code", v("Bright Path", "- **Bright Path X2** for rocky paths.\nTake a bright path.") === "brand");
check("not a model: a year after it", v("Bright Path", "| **Bright Path 2026** | a pick |\nTake a bright path.") === "no");
check("not a model: an ordinary word after it", v("Bright Path", "| **Bright Path Running** | a pick |\nTake a bright path.") === "no");
check("not in a name slot: plain prose stays unproven", v("Bright Path", "The Bright Path Corvo is out. Take a bright path.") === "no");

console.log("a maker named for its range");
const prose = "Top picks are **Kestrel Cascade 20** and **Orvo Speedline 7**. Budget options like certain Trelli Gel-Ridge models suit light trails.";
const names = detectBrands(prose, prose, { prompt }).brands.map((b) => b.brand);
check("\"certain Trelli Gel-Ridge models\" names Trelli", names.includes("Trelli"), names.join());
const models = "Some prefer certain Aerolite or Novaride for comfort. **Kestrel Cascade 20** is the pick, and **Orvo Speedline 7** too.";
const m2 = detectBrands(models, models, { prompt }).brands.map((b) => b.brand);
check("\"certain Aerolite or Novaride\" are still models, not brands", !m2.includes("Aerolite") && !m2.includes("Novaride"), m2.join());

console.log("models folded under their maker");
const answerText = "Also good: the **Kestrel Pulse** or **Kestrel Crag**, and **Orvo Speedline 7**.";
const rec = sortNames({ userPrompt: prompt, answerText, sources: [], fanout: { search: [{ query: "trail shoes Kestrel Orvo" }] },
  brandMentions: [{ brand: "Kestrel Pulse", count: 1, firstIndex: 18 }, { brand: "Kestrel Crag", count: 1, firstIndex: 40 }, { brand: "Orvo", count: 1, firstIndex: 70 }] }, []);
const got = rec.brandMentions.map((b) => `${b.brand}×${b.count}`).join(", ");
check("two Kestrel models are one Kestrel, counted twice", got === "Kestrel×2, Orvo×1", got);
check("the models are kept as its names", (rec.brandMentions[0].names || []).map((n) => n.name).join() === "Kestrel Pulse,Kestrel Crag");
const lone = sortNames({ userPrompt: prompt, answerText: "Try the **Kestrel Pulse** for mud.", sources: [], brandMentions: [{ brand: "Kestrel Pulse", count: 1 }] }, []);
check("one model, nothing else naming its maker: left as written", lone.brandMentions.map((b) => b.brand).join() === "Kestrel Pulse");
const said = sortNames({ userPrompt: prompt, answerText: "Try the **Kestrel Pulse** for mud.", sources: [], fanout: { search: [{ query: "Kestrel trail shoes review" }] }, brandMentions: [{ brand: "Kestrel Pulse", count: 1 }] }, []);
check("one model whose maker the engine searched for: folded", said.brandMentions.map((b) => b.brand).join() === "Kestrel");
const words = sortNames({ userPrompt: prompt, answerText: "**New Arrivals Club** and **New Wave Lab** both.", sources: [], brandMentions: [{ brand: "Zento Club", count: 1, relation: "own" }, { brand: "Orvo Lab", count: 1, tracked: true }] }, []);
check("own or tracked names are never folded", words.brandMentions.map((b) => b.brand).join() === "Zento Club,Orvo Lab");

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nALL PASSED");
