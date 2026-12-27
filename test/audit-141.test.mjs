/* audit-141.test.mjs — 1.4.1: what the owner's audit of one question on five
 * engines found wrong in the answers and their cards (27 Dec 2026). Made-up
 * brands and sites throughout. Run: node test/audit-141.test.mjs */
import { stripCardPlaceholders, geminiImages } from "../src/adapters/gemini.js";
import { stripChipTitles, pageCopyProducts, samePricedProduct } from "../src/adapters/chatgpt.js";
import { cardFacts, fillCardsFromText, spaceAndMore, countOf, countInAnswer } from "../src/lib/cardText.js";
import { searchedSites } from "../src/lib/aiModeStream.js";
import { panelStart } from "../src/lib/aioStream.js";
import { buildExportModel } from "../src/lib/exportDoc.js";
import { brandSegments, brandsView, pagesView } from "../src/lib/analyzeView.js";
import { answerReport } from "../src/lib/answerReport.js";
import { rawSummary } from "../src/lib/rawSummary.js";
import { brandSiteGuess } from "../src/lib/siteIcons.js";
let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };

console.log("Gemini: pictures in the answer");
const gText = "Pick the **Kestrel Ridge 7**.\n\n<Image alt=\"Kestrel Ridge 7 on rocky ground\" caption=\"Kestrel Ridge 7 on rock\" src=\"image_agent_tag_111\"/>\n\n---\n\n## Top picks";
const g = stripCardPlaceholders(gText);
check("the <Image> tag is taken out of the text", !/<Image|image_agent_tag/.test(g.text), JSON.stringify(g.text));
check("…and kept as an image card with its tag", g.cards.some((c) => c.kind === "image" && c.id === "image_agent_tag_111" && /Kestrel Ridge 7/.test(c.title)));
const payloads = [[null, [[[["https://img.example/ridge.jpg"], null, 400, 300], [["https://trailmag.example/ridge-review"], "Ridge 7 review", 7, null, null, "Trail Mag"], null, [["https://thumb.example/1"], null, 1, 1], null, null, null, ["http://googleusercontent.com/image_agent_tag_111", null, "Kestrel Ridge 7 shoe", null, null, 1]],
  [[["https://img.example/other.jpg"], null, 1, 1], [["https://other.example/x"], "Other", 7, null, null, "Other"], null, null, null, null, null, ["http://googleusercontent.com/image_agent_tag_222", null, "Unplaced", null, null, 1]]]]];
const ims = geminiImages(payloads, ["image_agent_tag_111"]);
check("the picture a tag stands for is found, with the page it came from", ims.length === 1 && ims[0].url === "https://img.example/ridge.jpg" && ims[0].pageUrl === "https://trailmag.example/ridge-review" && ims[0].attribution === "Trail Mag", JSON.stringify(ims));
check("pictures the answer didn't place are left out when it placed some", !ims.some((x) => /other/.test(x.url)));

console.log("the answer as shown");
const hr = buildExportModel({ platform: "gemini", answerText: "Intro.\n\n---\n\n## Next\nMore." }).bodyHtml;
check("\"---\" is a rule, not three dashes", /<hr>/.test(hr) && !/<p>---<\/p>/.test(hr), hr);
const ol = buildExportModel({ platform: "gemini", answerText: "1. **Orvo One**\n\nBudget pick\n\n2. **Orvo Two**\n\nUpgrade\n\n3. **Orvo Three**" }).bodyHtml;
check("a list split by paragraphs keeps its numbers", /<ol start="2">/.test(ol) && /<ol start="3">/.test(ol), ol);

console.log("ChatGPT page copy: source chips and the product list");
const copy = "2. **Trelli Fuji 7**\n\nBest upgrade\n**₹5,999**\n\nTrelli · 4.8/5 (100 reviews)\n\n- A trail option.\n- Grows with you.Trelli Store\n3. **Orvo Sky Trail**\n\nAffordable alternative\n**₹2,449**\n\nShopmart.example + others · 4.6/5 (1,118 reviews)\n\n- Budget pick.\nShop at Kestrel\n";
const clean = stripChipTitles(copy, ["Trelli Store", "Shop at Kestrel"]);
check("a chip glued to the end of a sentence is taken off", /Grows with you\.\n/.test(clean) && !/Trelli Store/.test(clean), JSON.stringify(clean));
check("a chip on a line of its own is taken off", !/Shop at Kestrel/.test(clean));
check("a chip title inside a sentence stays", stripChipTitles("Visit Trelli Store today.", ["Trelli Store"]) === "Visit Trelli Store today.");
const cards = pageCopyProducts(clean);
check("each priced item is a card", cards.length === 2 && cards[0].name === "Trelli Fuji 7" && cards[0].price === "₹5,999", JSON.stringify(cards));
check("…with its seller, rating, reviews and label", cards[1].merchant === "Shopmart.example" && cards[1].rating === 4.6 && cards[1].reviews === 1118 && cards[1].note === "Affordable alternative", JSON.stringify(cards[1]));
check("an item without a price is no card", pageCopyProducts("1. **Step one**\n\nDo this.").length === 0);

console.log("Google cards: facts from the answer's own lines");
const aio = "- **Trelli Terra 3**: ₹5,999.00 · Trelli & more · 4.7 · (395)\n- **Kestrel Peak 20**: ₹13,126.25(€132.23) · Skate.example & more · 4.5 · (1.2K)";
check("one line: price, stores, rating, reviews", JSON.stringify(cardFacts(aio, "Trelli Terra 3")) === JSON.stringify({ price: "₹5,999.00", stores: "Trelli & more", rating: 4.7, reviews: 395 }), JSON.stringify(cardFacts(aio, "Trelli Terra 3")));
check("a second currency after the price", (cardFacts(aio, "Kestrel Peak 20") || {}).reviews === 1200);
const aim = "### Best for Stability\nKestrel Men's Cascade 18\n₹17,774.00 ₹19,551 deals.example & more\n- **Use:** rocky\n### Best All-Rounder\nOrvo Men's Sense 5 Running Shoes\n₹20,999.00\nBustle Store& more\n";
const k = cardFacts(aim, "Kestrel Cascade 18"), o = cardFacts(aim, "Orvo Sense 5");
check("a card title with Men's in it is the same product", k && k.price === "₹17,774.00" && k.stores === "deals.example & more", JSON.stringify(k));
check("stores on the line after the price, spaced", o && o.price === "₹20,999.00" && o.stores === "Bustle Store & more", JSON.stringify(o));
const filled = fillCardsFromText([{ name: "Kestrel Cascade 18", price: null, rating: null }, { name: "Orvo Sense 5", price: "₹1", rating: 4 }], aim);
check("only what a card lacks is filled", filled[0].price === "₹17,774.00" && filled[0].merchant === "deals.example & more" && filled[1].price === "₹1" && filled[1].rating === 4, JSON.stringify(filled));
check("\"Marketplace& more\" is spaced", spaceAndMore("Mainline Market& more") === "Mainline Market & more" && spaceAndMore("R&D") === "R&D");
check("1.2K is 1200", countOf("(1.2K)") === 1200 && countOf("976") === 976);

const recount = countInAnswer([{ brand: "Kestrel", count: 4 }, { brand: "Noise", count: 2 }, { brand: "zento", count: 1 }, { brand: "Orvo", count: 1 }],
  "**Kestrel Cascade** is stable. KESTREL makes it. A Kestrel for rocks.\nNoise buds, with noise cancellation. Noise again.\nzento and Zento.");
check("a brand counted in the answer alone, not once more per card", recount[0].count === 3, JSON.stringify(recount[0]));
check("…not the word in lower case for a brand that is also a word", recount[1].count === 2, JSON.stringify(recount[1]));
check("…but a brand written in lower case counts in any case", recount[2].count === 2, JSON.stringify(recount[2]));
check("a brand only a card names keeps its count", recount[3].count === 1);

console.log("AI Mode: the sites it searched");
const searching = '<div>[[null,[&quot;Searching&quot;,null,[[&quot;https://encrypted-tbn0.gstatic.com/faviconV2?url\\u003dhttps://trailmag.example\\u0026client\\u003dAIM&quot;],[&quot;https://encrypted-tbn0.gstatic.com/faviconV2?url\\u003dhttps://www.runlab.example\\u0026client\\u003dAIM&quot;]]]]]</div><img src="https://encrypted-tbn0.gstatic.com/faviconV2?url=https://card-only.example">';
const sites = searchedSites(searching);
check("each site in the Searching line, once", sites.join() === "https://trailmag.example,https://www.runlab.example", sites.join());

console.log("AI Overviews: a chip inside the answer's list is not the source panel");
const panelHtml = '<div><ul><li>Pick the right sole for your paths: 3–4 mm lugs handle packed dirt and mixed paths well. <a aria-label="Kestrel Sports India" href="https://kestrel.example/c/trail"></a> Kestrel Sports India</li><li>Size for swelling: leave a thumb\'s width.</li></ul><p>On the forum thread, users agreed.</p><div><a aria-label="Trail shoes for beginners - Forum" href="https://forum.example/t/1"></a><span>Trail shoes for beginners - Forum</span> 22 Jun 2024 — snippet…</div></div>';
const at = panelStart(panelHtml);
check("the answer runs on past its list", at > panelHtml.indexOf("users agreed"), String(at));

console.log("Picked for: a brand's own lines");
const rows = "| Shoe | For | Notes |\n|---|---|---|\n| **Kestrel Cascade 20** | Rocky trails | Stable and durable |\n| **Orvo Peak 9** | Wide feet | Great value for money |\n";
check("a table row is its first cell's brand", brandSegments(rows, "Orvo", ["Kestrel", "Orvo"]).length === 1 && /Great value/.test(brandSegments(rows, "Orvo", ["Kestrel", "Orvo"])[0]) && !brandSegments(rows, "Kestrel", ["Kestrel", "Orvo"]).some((s) => /value/.test(s)));
const prose = "Also good: **Kestrel Pulse** or **Orvo Pulse** (good value), **Trelli Agra**, and budget options like certain Zento models.";
check("a sentence is cut where the next brand starts", brandSegments(prose, "Kestrel", ["Kestrel", "Orvo", "Trelli", "Zento"]).join() === "Kestrel Pulse.", JSON.stringify(brandSegments(prose, "Kestrel", ["Kestrel", "Orvo", "Trelli", "Zento"])));
check("…and at the clause after it", !/budget/.test(brandSegments(prose, "Trelli", ["Kestrel", "Orvo", "Trelli"]).join()), JSON.stringify(brandSegments(prose, "Trelli", ["Kestrel", "Orvo", "Trelli"])));
const head = "### Best for Wet Roads\nKestrel Men's Challenger 7\n₹16,499.00\n### Best Lightweight\nOrvo Sense 5\n";
const kv = brandsView({ answerText: head, brandMentions: [{ brand: "Kestrel", count: 1, firstIndex: 40 }, { brand: "Orvo", count: 1, firstIndex: 100 }], sources: [] }, {});
const kRow = kv.rows.find((r) => r.name === "Kestrel");
check("a card under a \"Best for …\" heading is picked for that", kRow && kRow.took.includes("Wet Roads") && !kRow.took.some((x) => /Orvo|Lightweight/.test(x)), JSON.stringify(kRow && kRow.took));

console.log("a maker's site with no brand of yours in view");
const pv = pagesView({ answerText: "Kestrel Cascade is a pick.", brandMentions: [{ brand: "Kestrel", count: 1, firstIndex: 0 }], sources: [{ url: "https://www.kestrel.example/trail", domain: "kestrel.example", title: "Kestrel trail shoes", outcome: "cited" }] }, {});
check("is a brand site, not a rival's", pv.rows[0] && pv.rows[0].kind === "Brand sites" && pv.kinds.some((k) => k.label === "Brand sites"), JSON.stringify(pv.rows[0] && pv.rows[0].kind));
const pvOwn = pagesView({ answerText: "Kestrel Cascade is a pick. Zento too.", brandMentions: [{ brand: "Kestrel", count: 1, firstIndex: 0 }, { brand: "Zento", count: 1, firstIndex: 28 }], sources: [{ url: "https://www.kestrel.example/trail", domain: "kestrel.example", title: "Kestrel trail shoes", outcome: "cited" }] }, { own: { name: "Zento", url: "zento.example" } });
check("…and a rival's once yours is", pvOwn.rows[0] && pvOwn.rows[0].kind === "Rival brand sites", JSON.stringify(pvOwn.rows[0] && pvOwn.rows[0].kind));

console.log("the report's engine line");
const rep = answerReport({ platform: "gemini", model: "gemini", userPrompt: "x", answerText: "Kestrel is fine.", brandMentions: [], sources: [] });
const eng = (rep.technical || []).find((r) => r[0] === "Engine");
check("a model that only repeats the engine isn't printed", eng && !/·/.test(eng[1]), JSON.stringify(eng));

console.log("Expert's Raw tab: what the capture made of the answer");
const raw = rawSummary({ platform: "gemini", model: "gemini", capturedAt: 0, platformSpecific: { cards: [{ kind: "image", title: "Ridge on rock", id: "image_agent_tag_1" }] },
  brandMentions: [{ brand: "Kestrel", count: 2, firstIndex: 5, names: [{ name: "Kestrel Pulse", count: 1 }, { name: "Kestrel Crag", count: 1 }] }],
  otherNames: [{ name: "Bright Path", type: "no", why: "ordinary words, no proof", count: 1 }],
  sources: [{ url: "https://trailmag.example/x", title: "Ridge review", domain: "trailmag.example", outcome: "cited" }],
  products: [{ name: "Kestrel Ridge 7", price: "₹5,999", rating: 4.7, reviews: 395, note: "Best budget pick", images: ["https://img.example/r.jpg"] }],
  images: [{ url: "https://img.example/r.jpg", title: "Ridge", attribution: "Trail Mag", pageUrl: "https://trailmag.example/x" }] });
check("brands with their counts and the models folded into them", raw.brands[0].name === "Kestrel" && raw.brands[0].count === 2 && raw.brands[0].names.join() === "Kestrel Pulse,Kestrel Crag", JSON.stringify(raw.brands));
check("names set aside, and why", raw.setAside[0].name === "Bright Path" && raw.setAside[0].why === "ordinary words, no proof");
check("a page's title", raw.sources[0].title === "Ridge review");
check("a card's rating, reviews, label and picture", raw.products[0].rating === 4.7 && raw.products[0].reviews === 395 && raw.products[0].label === "Best budget pick" && raw.products[0].image === "https://img.example/r.jpg", JSON.stringify(raw.products[0]));
check("each picture, not a count", Array.isArray(raw.images) && raw.images[0].from === "Trail Mag");
check("the answer's cards", raw.cards[0].kind === "image");
check("a model that only repeats the engine is none", raw.model === null);

console.log("ChatGPT cards: one product shown once, with its picture and maker");
check("a card and a listing with another title, same price, one model word: one product",
  samePricedProduct({ name: "Kestrel Kiprow Crag Ridge", price: "₹5,999" }, { name: "Men Kestrel Trail Running Shoes Crag Ridge", price: "₹5,999" }));
check("…another price: two products", !samePricedProduct({ name: "Kestrel Kiprow Crag Ridge", price: "₹5,999" }, { name: "Men Kestrel Trail Running Shoes Crag Ridge", price: "₹7,999" }));
check("…only the maker and ordinary words shared: two products", !samePricedProduct({ name: "Kestrel Running Shoes", price: "₹5,999" }, { name: "Kestrel Trail Running Shoes", price: "₹5,999" }));
const card = { platform: "chatgpt", answerText: "Picks", platformSpecific: { genUiBlocks: [{ type: "card", name: "Kestrel Crag Ridge", parts: [{ kind: "md", text: "Grippy" }] }] },
  products: [{ name: "Men Kestrel Trail Shoes Crag Ridge", image: "https://img.example/ridge.jpg", price: "₹5,999" }] };
const cardHtml = buildExportModel(card).bodyHtml;
check("a card sent without a picture shows its product's picture", cardHtml.includes('src="https://img.example/ridge.jpg"'), cardHtml.slice(0, 300));
check("…loaded at once, not lazily (a later page is printed too)", !/gu-pic"><img[^>]*loading="lazy"/.test(cardHtml));
const menRep = answerReport({ platform: "chatgpt", answerText: "Kestrel is fine.", brandMentions: [{ brand: "Kestrel", count: 1, firstIndex: 0 }], products: [{ name: "Men Kestrel Trail Running Shoes Crag Ridge", price: "₹5,999" }] }, {});
check("a card for men is made by its maker, not by \"Men\"", menRep.products[0].brand === "Kestrel", JSON.stringify(menRep.products[0]));

console.log("The answer report as a story: verdict, shares, logos, pictures");
check("a distinctive name is tried as its .com for its logo", brandSiteGuess("Kestrel") === "kestrel.com" && brandSiteGuess("Zento Velo") === "zentovelo.com", `${brandSiteGuess("Kestrel")} ${brandSiteGuess("Zento Velo")}`);
check("…a name with an ordinary word is not guessed", brandSiteGuess("Bright Path") === null && brandSiteGuess("Orv") === null);
const story = answerReport({ platform: "chatgpt", capturedAt: 0, answerText: "**Kestrel Ridge** is the pick. Kestrel again. Kestrel. **Zento Velo** too.",
  brandMentions: [{ brand: "Kestrel", count: 3, firstIndex: 2 }, { brand: "Zento Velo", count: 1, firstIndex: 50 }],
  sources: [{ url: "https://www.kestrel.example/ridge", domain: "kestrel.example", outcome: "cited", title: "Ridge" }, { url: "https://trailmag.example/x", domain: "trailmag.example", outcome: "fetched", title: "Review" }],
  products: [{ name: "Kestrel Ridge", price: "₹5,999", image: "https://img.example/r.jpg" }, { name: "Zento Velo 2", price: "₹6,999" }],
  images: [{ url: "https://img.example/r.jpg", title: "Ridge", pageUrl: "https://trailmag.example/x" }] }, {});
check("the verdict says who came first and how many cards they had", /named 2 brands and put Kestrel first, with 1 of 2 product cards/.test(story.verdict.join(" ")), story.verdict.join(" "));
check("each brand's share of the mentions", story.brands[0].share === 75 && story.brands[1].share === 25, story.brands.map((b) => b.share).join());
check("a logo from the brand's site in the answer, else its likely .com", story.brands[0].icon.domain === "kestrel.example" && story.brands[1].icon.domain === "zento.com", story.brands.map((b) => b.icon.domain).join());
check("what it did: pages read and cited", story.did.read === 2 && story.did.cited === 1 && story.did.citedDomains.join() === "kestrel.example");
check("where its information came from, by type", story.sourceMix.reduce((n, x) => n + x.read, 0) === 2);
check("the pictures it showed, and a card's picture", story.pictures[0].url === "https://img.example/r.jpg" && story.products[0].image === "https://img.example/r.jpg");

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nALL PASSED");
