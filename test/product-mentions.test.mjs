/* product-mentions.test.mjs — the products an answer mentions, and the
 * "no overview" label. Run: node test/product-mentions.test.mjs */
import { mentionedProducts } from "../src/lib/productMentions.js";
import { answerKind } from "../src/lib/analyzeView.js";
import { islands, tablesToMarkdown } from "../src/lib/aiModeStream.js";
import { withoutShops } from "../src/adapters/aio.js";
import { vendorFromProductName } from "../src/lib/brands.js";
let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const rec = {
  answerText: "Try the **ASICS Gel-Kayano 32** first. Havells Efficiencia Neo is quiet. Brooks is fine. The Gel-Kayano 32 is firm.",
  brandMentions: [
    { brand: "ASICS", count: 1, names: [{ name: "ASICS Gel-Kayano 32", count: 2 }] },
    { brand: "Havells", count: 1, names: [{ name: "Havells Efficiencia", count: 1 }, { name: "Havells Efficiencia Neo", count: 1 }] },
    { brand: "Brooks", count: 1, names: [{ name: "Brooks", count: 1 }] },
  ],
  products: [
    { name: "ASICS Gel-Kayano 32 Running Shoes", price: "₹14,999" }, { name: "ASICS Gel-Kayano 32 Black", price: "₹15,999" },
    { name: "Brooks Adrenaline GTS 24", price: "₹12,000" }, { name: "My top 5 recommendations" },
  ],
};
const r = mentionedProducts(rec, { own: { name: "ASICS" } });
const names = r.rows.map((x) => x.name);
check("written products in the answer's order", names[0] === "ASICS Gel-Kayano 32" && names[1] === "Havells Efficiencia Neo", names.join("|"));
check("a short form found only inside the longer one is not a second product", !names.includes("Havells Efficiencia"));
check("a brand's own name is not a product", !names.includes("Brooks"));
check("two cards of one product are one row", r.rows[0].cards === 2 && r.rows[0].card.price === "₹14,999");
check("count kept", r.rows[0].count === 2);
check("card-only product kept, unranked, under its maker", r.rows.some((x) => x.name === "Brooks Adrenaline GTS 24" && x.cardOnly && x.position === 0 && x.brand === "Brooks"));
check("a heading card is not a product", !names.some((n) => /top 5/.test(n)));
check("own products marked", r.rows[0].isYou && !r.rows[1].isYou);
check("grouped by brand", r.byBrand.map((g) => g.brand).join() === "ASICS,Havells,Brooks");
check("empty record", mentionedProducts({}).rows.length === 0);
const none = { platform: "aio", answerChars: 0, answerText: "", sources: [], platformSpecific: { overview: "none" } };
check("AIO with no overview says so", answerKind(none).label === "No overview shown" && answerKind(none).id === "noanswer");
check("AIO notice says unavailable", answerKind({ ...none, platformSpecific: { overview: "unavailable" } }).label === "Overview unavailable");
check("another engine's empty answer is still No answer", answerKind({ ...none, platform: "grok" }).label === "No answer");
check("a shown overview is an answer", answerKind({ ...none, answerChars: 9, answerText: "some text", sources: [{}], platformSpecific: { overview: "shown" } }).id === "info");
for (const c of ['<!--TgQPHd|1|2|[&quot;x&quot;]-->', '<!--TgQPHd||||[&quot;x&quot;]-->', '<!--TgQPHdBwl7te_1/We76zc|||eO2Zfd|[&quot;x&quot;]-->']) check("data island read: " + c.slice(0, 24), islands(c).islands.length === 1);
const t = tablesToMarkdown("<table><tr><th>A 1</th><th>B 2</th></tr><tr><td>Drop 8 mm</td><td>Drop 10 mm</td></tr><tr><td>Feel Soft</td><td>Feel Firm</td></tr></table>");
check("a label repeated in every cell becomes the row's first cell", t.includes("| Drop | 8 mm | 10 mm |") && t.includes("|  | A 1 | B 2 |"), t);
check("an ordinary table is left alone", tablesToMarkdown("<table><tr><th>X</th><th>Y</th></tr><tr><td>Zoho</td><td>fast</td></tr><tr><td>HubSpot</td><td>free</td></tr></table>").includes("| Zoho | fast |"));
const shopText = ["**Nike Pegasus 41**: ₹10,205 · SCS Sports · 4.6", "**Dot & Key Serum**: ₹424 · Dot & Key & more", ""].join("\n");
const left = withoutShops([{ brand: "Nike" }, { brand: "SCS Sports" }, { brand: "Dot & Key" }], shopText, [{ name: "Nike Pegasus 41" }, { name: "Dot & Key Serum" }], []).map((b) => b.brand).join();
check("a card's shop is not a brand, unless it makes the product", left === "Nike,Dot & Key", left);
check("an article alone is not a maker", vendorFromProductName("La Roche-Posay Serum") === "La Roche-Posay" && vendorFromProductName("The Derma Co Serum") === "The Derma Co");
const pm = mentionedProducts({ answerText: "Brooks Adrenaline GTS 25 is good. Adrenaline GTS 25 again.", brandMentions: [{ brand: "Adrenaline", names: [{ name: "Adrenaline GTS 25", count: 2 }] }], products: [{ name: "Brooks Adrenaline GTS 25", price: "1" }] });
check("the model without its maker is the same product", pm.rows.length === 1, JSON.stringify(pm.rows.map((x) => x.name)));
if (failures) process.exit(1);
