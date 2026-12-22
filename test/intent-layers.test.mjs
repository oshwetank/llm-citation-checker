/*
 * intent-layers.test.mjs — answer intent (answerIntent.js) and the layered
 * analysis by intent (intentLayers.js), 1.2.0. Made-up answers, brands and sites.
 */
import { intentOf, TYPES } from "../src/lib/answerIntent.js";
import { intentLayers } from "../src/lib/intentLayers.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
const src = (d, outcome = "cited") => ({ url: `https://${d}/p`, domain: d, outcome });
const rec = (o) => ({ platform: "chatgpt", searched: true, sources: [], products: [], places: [], images: [], brandMentions: [], fanout: { search: [], shopping: [], image: [] }, ...o });

console.log("\nanswerIntent: the type of an answer");
{
  check("sixteen types", TYPES.length === 16);
  const def = intentOf(rec({ userPrompt: "what does zentoflow mean", answerText: "**Zentoflow** is a way of planning work in short loops.", searched: false }));
  check("a definition", def.primary === "definition", JSON.stringify(def.shares));
  const recipe = intentOf(rec({ userPrompt: "best kovo pancake recipe", answerText: "Ingredients\n- 200 g flour\n- 2 tbsp sugar\n- 250 ml milk\n- 1 tsp salt\n1. Mix the flour.\n2. Whisk the milk.\n3. Heat the pan.\n4. Pour the batter." }));
  check("a recipe", recipe.primary === "recipe", JSON.stringify(recipe.shares));
  const price = intentOf(rec({ userPrompt: "lumi lamp price", answerText: "Lumi lamps cost ₹1,200 to ₹3,400. The mini is ₹1,200, the desk ₹2,100 and the floor ₹3,400.", products: [{ name: "Lumi Mini" }, { name: "Lumi Desk" }, { name: "Lumi Floor" }], fanout: { search: [], shopping: ["lumi lamp"], image: [] } }));
  check("a price answer", price.primary === "price", JSON.stringify(price.shares));
  const local = intentOf(rec({ userPrompt: "best bakery in Fakeville", answerText: "Top picks:\n- **Crumb Corner Bakery**\n- **Rise Cafe**", places: [{ name: "Crumb Corner" }, { name: "Rise Cafe" }] }));
  check("a local answer", local.primary === "local", JSON.stringify(local.shares));
  const empty = intentOf({});
  check("an empty record is mixed, not an error", empty.primary === "mixed");
  check("reasons explain the score", recipe.reasons.some((r) => /units/.test(r)));
}

console.log("\nintentLayers: one campaign in layers");
{
  const brands = (...names) => names.map((b, i) => ({ brand: b, count: 1, firstIndex: i * 10 }));
  const records = [
    rec({ platform: "chatgpt", userPrompt: "best lumi lamp for reading", answerText: "The best picks:\n1. **Zento Glow**\n2. **Lumi Desk**\nPrices from ₹1,500.", brandMentions: brands("Zento", "Lumi"), sources: [src("shopkart.example"), src("reviewhub.example"), src("lumi.example", "fetched")], products: [{ name: "a" }, { name: "b" }, { name: "c" }], fanout: { search: ["best reading lamp buy online"], shopping: [], image: [] } }),
    rec({ platform: "gemini", userPrompt: "best lumi lamp for reading", answerText: "Top picks:\n1. **Zento Glow**\n2. **Orba Light**", brandMentions: brands("Zento", "Orba"), sources: [src("shopkart.example"), src("reviewhub.example")], products: [{ name: "a" }, { name: "b" }, { name: "c" }] }),
    rec({ platform: "chatgpt", userPrompt: "lumi lamp price", answerText: "Lumi lamps cost ₹1,200 to ₹3,400. Mini ₹1,200, desk ₹2,100, floor ₹3,400.", brandMentions: brands("Lumi"), sources: [src("lumi.example"), src("shopkart.example")], products: [{ name: "a" }, { name: "b" }, { name: "c" }], fanout: { search: [], shopping: ["lumi lamp"], image: [] } }),
    rec({ platform: "gemini", userPrompt: "what does lux mean", answerText: "**Lux** is the unit of how much light falls on a surface.", searched: false }),
  ];
  const L = intentLayers(records, { brand: "Lumi", url: "https://lumi.example", rivals: ["Zento", "Orba"] });
  check("every answer counted", L.answers === 4);
  check("types in order of size", L.order[0] === "bestof" && L.mix[0].answers === 2, JSON.stringify(L.mix));
  const b = L.byType.bestof;
  check("L2 visibility: brand named in 1 of 2 best-of answers", b.visibility.named === 1 && b.visibility.namedPct === 50, JSON.stringify(b.visibility));
  check("L2 position: second when named", b.visibility.avgPos === 2);
  check("L2 top rival named in both", b.visibility.topRival && b.visibility.topRival.brand === "Zento" && b.visibility.topRival.pct === 100);
  check("L3 sources: kinds of site, as shares of the cited pages", b.sources.kinds["Review sites"] === 50 && b.sources.kinds["Other"] === 50, JSON.stringify(b.sources.kinds));
  check("L3 top domains", b.sources.top[0].answers === 2);
  check("L4 formats: product cards in every best-of answer", b.formats.cards === 100);
  check("L5 commercial: the engine's search added a buying word", b.commercial.buyingSearchPct === 50 && b.commercial.words.includes("buy"), JSON.stringify(b.commercial));
  check("L6 funnel: own site read but not cited in best-of", b.funnel.read === 1 && b.funnel.cited === 0, JSON.stringify(b.funnel));
  check("L7 web: domain ↔ brand edges", b.web.some((e) => e.domain === "shopkart.example" && e.brand === "Zento" && e.answers === 2), JSON.stringify(b.web));
  check("findings are facts with numbers", L.findings.length > 0 && L.findings.every((f) => /\d/.test(f.text)), JSON.stringify(L.findings));
  check("findings give no advice", !L.findings.some((f) => /\b(should|must|try|consider|recommend)\b/i.test(f.text)));
  check("a rival far ahead is a finding", L.findings.some((f) => /Zento in 100% and Lumi in 50%/.test(f.text)), JSON.stringify(L.findings.map((f) => f.text)));
  check("own site read more than cited is a finding", L.findings.some((f) => f.layer === "funnel"));
  check("no records: an empty result, no error", intentLayers([], {}).answers === 0 && intentLayers(null).findings.length === 0);
  check("no brand set: visibility without positions", intentLayers(records, {}).byType.bestof.visibility.avgPos === null);
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
