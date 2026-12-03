/* name-use.test.mjs — a brand spelled like an ordinary word ("Boost",
 * "Ensure"): told by the answer's formatting and the engine's own data.
 * The lines are from a live campaign of 3 Dec 2026. Run: node test/name-use.test.mjs */
import { nameHits } from "../src/lib/nameUse.js";
import { brandPresence } from "../src/lib/geo.js";
import { brandsView } from "../src/lib/analyzeView.js";

let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const n = (text, name = "Boost", data = []) => nameHits(text, name, data).length;

console.log("the brand");
for (const t of [
  "Malt drinks (such as Harlowix, Camplon, or Boost) act as flavourings.",
  "- **Boost:** Another flavoured, fortified beverage.",
  "* **Bornvala & Boost:** Primarily malt-based mixes.",
  "| Feature | PedaNova | Boost |\n|---|---|---|",
  "While Bornvala and Boost are malt-based.",
  "Boost is a malt drink.",
  "Boost’s label lists sugar.",
  "**Boost**\nA malt drink.",
]) check(t.replace(/\n/g, " "), n(t) === 1, String(n(t)));

console.log("the word");
for (const t of [
  "### 3. Boost Curiosity Through Modeling and Involvement",
  "2. Boost Calories Without Relying on Junk Food",
  "* **Boost nutrient density naturally:** when portions stay small",
  "- **Boost dips and spreads:** Serve fruit slices",
  "Foods that boost appetite.",
  "## How to Boost Your Child's Growth",
]) check(t, n(t) === 0, String(n(t)));
check("Ensure your child…", n("Offer water. Ensure your child gets play.", "Ensure") === 0);
check("Ensure, the drink, in a list", n("Adult drinks such as Ensure differ.", "Ensure") === 1);

console.log("the engine's own data decides when the words are the same");
check("a card it sent names it", n("Boost Health Drink costs less.", "Boost", ["boost health drink 500 g"]) === 1);

console.log("other brands are untouched");
check("Harlowix Growth Plus opens a cell", n("| Harlowix Growth Plus | 400 kcal |", "Harlowix") === 1);
check("Camplon lists", n("Camplon lists 18 g.", "Camplon") === 1);
check("OnePlus, two capitals", n("OnePlus phones sell.", "OnePlus") === 1);

console.log("in the counts");
const verb = { answerText: "2. Boost Calories Without Junk Food\nAdd oil.", brandMentions: [{ brand: "Boost", count: 1, firstIndex: 3, passages: [] }], sources: [] };
const brand = { answerText: "PedaNova differs from Bornvala or Boost. Boost Calories first.", brandMentions: [], sources: [] };
const tracked = [{ name: "Boost" }, { name: "PedaNova", isOwn: true }];
check("the verb is not a mention, even when the detector said so", !brandPresence(verb, tracked)[0].present && brandPresence(verb, tracked)[0].mentions === 0);
check("the brand counts once, the verb beside it doesn't", brandPresence(brand, tracked)[0].mentions === 1, String(brandPresence(brand, tracked)[0].mentions));
check("another tracked brand is counted as before", brandPresence(brand, tracked)[1].mentions === 1);
check("Analyze leaves the verb out too", !brandsView(verb, { own: { name: "X", competitors: ["Boost"] }, knownBrands: [] }).rows.some((r) => r.name === "Boost"));
if (failures) process.exit(1);
