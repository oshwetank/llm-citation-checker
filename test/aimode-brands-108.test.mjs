/*
 * aimode-brands-108.test.mjs — AI Mode brand fixes from the live test of
 * 28 Nov 2026. Synthetic HTML of the shapes seen live:
 *  - a table's cells were run together ("Best ForKey Advantage"), so a table
 *    of five CRMs gave one brand: now a markdown table;
 *  - names Google links to their own site (<a href="https://nimbuspost.com/">)
 *    were plain text: now bold;
 *  - "- **Durability & Finish.** …" lead-in labels were brands: now labels;
 *  - "Asian Paints vs Berger Paints" answered with both in bold in one
 *    sentence found neither.
 * Run: node test/aimode-brands-108.test.mjs
 */
import { tablesToMarkdown, answerOf, tidy } from "../src/lib/aiModeStream.js";
import { detectBrands } from "../src/lib/brands.js";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const names = (t, prompt) => detectBrands(t, t, { sources: [], prompt }).brands.filter((b) => b.count > 0).map((b) => b.brand);

console.log("tables");
const table = `<table><tr><th>CRM Platform</th><th>Best For</th><th>Starting Price</th></tr>
<tr><td><a href="https://www.hubspot.com/">HubSpot</a></td><td>Inbound &amp; scale</td><td>Free</td></tr>
<tr><td><strong>Pipedrive</strong></td><td>Pure sales</td><td>~$14/seat</td></tr>
<tr><td>Zoho CRM</td><td>Budget | custom</td><td>Free</td></tr></table>`;
const md = tablesToMarkdown(table);
check("header row, separator, one row per <tr>", /\| CRM Platform \| Best For \| Starting Price \|\n\| --- \| --- \| --- \|\n\| HubSpot \|/.test(md), md);
check("a | inside a cell is escaped", /Budget \\| custom/.test(md));
check("a one-row table is left alone", tablesToMarkdown("<table><tr><td>a</td><td>b</td></tr></table>").startsWith("<table>"));

console.log("linked names and labels");
const html = `<div><span>For a small seller, </span><strong>start with an aggregator like </strong><strong><span><span><a href="https://www.shiprocket.in/">Shiprocket</a></span></span></strong> or <a href="https://nimbuspost.com/">NimbusPost</a>.</div>
<ul><li><strong>Durability &amp; Finish.</strong> Asian Paints holds an edge on fade resistance.</li>
<li><strong>Waterproofing &amp; Crack Protection.</strong> Berger bridges hairline cracks.</li>
<li>See <a href="https://www.google.com/search?q=x">more</a>.</li></ul>`;
const text = tidy(answerOf(html).text);
check("a name linked to its own site is bold", /\*\*Shiprocket\*\*/.test(text) && /\*\*NimbusPost\*\*/.test(text), text);
check("bold around a linked name isn't doubled", !/\*{4}/.test(text), text);
check("Google's own links stay plain", !/\*\*more\*\*/.test(text));
check("a full-stop lead-in label becomes a colon label", /\*\*Durability & Finish:\*\*/.test(text), text);
const got = names(text, "best courier for small sellers");
check("linked names found", got.includes("Shiprocket") && got.includes("NimbusPost"), got.join(", "));
check("lead-in labels are not brands", !got.some((n) => /Durability|Waterproofing/.test(n)), got.join(", "));

console.log("an X vs Y question");
const vs = "I would choose **Asian Paints** if you want the widest shade catalog, while **Berger Paints** is the better pick for waterproofing.\n- **Durability:** **Explore Depots** notes that Asian Paints holds an edge.\n";
const vsGot = names(vs, "Asian Paints vs Berger Paints which is better for exterior walls");
check("both compared brands found", vsGot.includes("Asian Paints") && vsGot.includes("Berger Paints"), vsGot.join(", "));
const em = "Pick a **Camera Phone** if photos matter, or a **Gaming Phone** for play: a gaming phone needs cooling.\n- **Samsung Galaxy S24:** great all-round.\n";
const emGot = names(em, "best camera phone or gaming phone");
// The X-vs-Y rule needs both names to be names, and a phrase from the
// question that the answer also writes in lowercase is the category.
check("category words the question asks about are not brands", !emGot.some((n) => /Camera Phone|Gaming Phone/.test(n)) && emGot.includes("Samsung"), emGot.join(", "));

console.log("complete names, sources quoted, short forms, table cells");
const full = (t, prompt, sources = [], products = []) => detectBrands(t, t, { sources, prompt, products }).brands;
const shoes = "Top picks are the **ASICS Gel-Kayano 32 Running Shoes** and the **Brooks Adrenaline GTS 26 Men's** for wide feet.\n- **ASICS GT-2000 14:** lighter running shoe. The Gel-Kayano 32 suits long runs.\nAlso consider Nike Structure 26 for heel strikers.\n";
const sb = full(shoes, "best running shoes for flat feet");
const nm = (b) => ((sb.find((x) => x.brand === b) || {}).names || []).map((n) => n.name);
check("full model names kept, category words cut", nm("ASICS").includes("ASICS Gel-Kayano 32") && nm("ASICS").includes("ASICS GT-2000 14"), JSON.stringify(sb.map((b) => [b.brand, b.names])));
check("a possessive ends the name", nm("Brooks").includes("Brooks Adrenaline GTS 26"), nm("Brooks").join(", "));
const gk = ((sb.find((x) => x.brand === "ASICS") || {}).names || []).find((n) => n.name === "ASICS Gel-Kayano 32");
check("the model without its maker adds to its count", gk && gk.count === 2, JSON.stringify(gk));
const paints = "I would choose **Asian Paints** for colour, while **Berger Paints** is cheaper.\n- **Value:** According to NoBroker, Berger generally costs less.\n- **Durability:** Explore Depots and NoBroker note that Berger WeatherCoat LongLife bridges cracks.\nAsian Paints Ace 20 L White is the budget option.\n";
const pb = full(paints, "Asian Paints vs Berger Paints which is better", [{ domain: "nobroker.in" }, { domain: "exploredepots.com" }]);
const pn = pb.map((b) => b.brand);
check("a cited site only ever quoted is not a brand", !pn.includes("NoBroker") && !pn.includes("Explore Depots"), pn.join(", "));
const berger = pb.find((b) => b.brand === "Berger Paints");
check("the short form counts for the full company name", berger && berger.count >= 3, JSON.stringify(berger));
check("full names under the short form", berger && (berger.names || []).some((n) => n.name === "Berger WeatherCoat LongLife"), JSON.stringify(berger && berger.names));
const ace = (pb.find((b) => b.brand === "Asian Paints") || {}).names || [];
check("sizes and colours are not part of the name", ace.some((n) => n.name === "Asian Paints Ace") && !ace.some((n) => /20|White/.test(n.name)), JSON.stringify(ace));
const tbl = "Couriers:\n| Courier Partner | Best For | Key Strength |\n| --- | --- | --- |\n| **Delhivery** | **All-round D2C & COD** | Widest network. |\n| **XpressBees** | **Budget & Metro Speed** | Cheap. |\nUse Delhivery or XpressBees.\n";
const tn = full(tbl, "best courier").map((b) => b.brand);
check("a bold use-case cell is not a product", !tn.includes("All-round") && tn.includes("Delhivery"), tn.join(", "));

console.log("AI Overviews live test (28 Nov 2026): labels, shops, sites, terms");
const ln = (t, prompt) => detectBrands(t, t, { sources: [], prompt }).brands.filter((b) => b.count > 0).map((b) => b.brand);
const capital = "Canberra is the capital.\n- **Location:** Inland in southeastern Australia.\n- **Origins:** Purpose-built as a compromise.\n- **Population:** About 485,000.\n";
check("section labels are not brands", !ln(capital, "what is the capital of australia").some((n) => /Location|Origins|Population/.test(n)), ln(capital, "what is the capital of australia").join(", "));
const purif = "Top picks: **Levoit Core Mini** and **Dyson Hushjet**.\n- **Check CADR & Room Size**: match the clean air delivery rate to your room size.\n- **Prioritize Sleep Mode Noise**: for bedrooms, pick a quiet sleep mode.\n";
const pg = ln(purif, "best air purifier for small room");
check("imperative and label phrases are not brands", !pg.some((n) => /Check|Room Size|Prioritize/.test(n)) && pg.some((n) => /Levoit/.test(n)), pg.join(", "));
const shop = "The **Motorola G86 Power** (around ₹17,835 on **Amazon.in**) stands out.\n- **Pricing:** Listed around ₹17,835 on **Amazon.in**.\n- **Samsung Galaxy F17:** around ₹16,019 via **EW Shopping**.\nFor comparisons, check out **91mobiles**, **Gadgets360**, and **Smartprix**.\n";
const sg = ln(shop, "best budget smartphone under 20000");
check("a shop named only as where to buy is not a brand", !sg.includes("Amazon.in") && !sg.includes("EW Shopping"), sg.join(", "));
check("review sites sent to for more are not brands", !sg.some((n) => /91mobiles|Gadgets360|Smartprix/.test(n)) && sg.includes("Motorola"), sg.join(", "));
const terms = "Pick couriers by return (RTO) rates and Cash on Delivery (COD) needs: **Delhivery** for reach, **Blue Dart** for speed, and **DTDC** for price.\n- **RTO & COD terms**: compare return-to-origin rates and COD settlement.\n";
const tg = ln(terms, "best courier service for ecommerce");
check("trade terms written short are not brands", !tg.some((n) => /^(?:RTO|COD)/.test(n)), tg.join(", "));
const ins = "Top Plans\n- **HDFC Life (Click 2 Protect Supreme Plus):** high claim settlement.\n- **Tata AIA (Sampoorna Raksha Promise):** whole-life cover.\n- **Axis Max Life (Smart Term Plan Plus):** flexible riders.\n- **SBI Life (eShield Next):** wide reach.\nReviews point to Max Life, HDFC Life, and Tata for claim settlement, and Tata AIA for riders.\n";
const ig = detectBrands(ins, ins, { sources: [], prompt: "best term insurance plan in india" }).brands.filter((b) => b.count > 0);
const igN = ig.map((b) => b.brand);
check("a word several names end with is not a brand", !igN.includes("Life"), igN.join(", "));
check("a brand written short counts for its full name", !igN.includes("Tata") && (ig.find((b) => b.brand === "Tata AIA") || {}).count >= 2, JSON.stringify(ig.map((b) => [b.brand, b.count])));
const bank = "Neither bank is universally better: **HDFC Bank** generally leads in travel rewards, while **ICICI Bank** often wins on cashback.\n- Cards like HDFC Millennia and Regalia suit frequent flyers.\n";
const bg = detectBrands(bank, bank, { sources: [], prompt: "hdfc vs icici credit card which is better" }).brands;
check("the two banks an 'hdfc vs icici' question compares", bg.some((b) => b.brand === "HDFC Bank") && bg.some((b) => b.brand === "ICICI Bank"), bg.map((b) => b.brand).join(", "));
const lap = "Top picks are the **ASUS ProArt P16** and **ASUS ROG Zephyrus G16**; between the ASUS ProArt P16 and ASUS ROG Zephyrus G16, pick the ProArt for colour.\n";
const asus = ((detectBrands(lap, lap, { sources: [], prompt: "best laptop for video editing" }).brands.find((b) => b.brand === "ASUS") || {}).names || []).map((n) => n.name);
check("'and' does not join two full names", !asus.some((n) => / and /.test(n)) && asus.includes("ASUS ProArt P16"), asus.join(" | "));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
