/*
 * analyze-108.test.mjs — 1.0.8, from the running-shoe campaign checked live on
 * 29 Nov 2026 (ChatGPT, AI Mode, AI Overviews) and the approved mockup
 * https://claude.ai/artifact/RMAc5iiaugbWxPU5SJPEgi:
 *   - cited pages split by platform and by content, one page counted once;
 *   - a two-word maker ("New Balance") is not filed under its first word;
 *   - shops in a card's seller slot, page buttons, foams, review sites and
 *     "'s" are not brands; "PUMA India" and "OneASICS" fold into the maker;
 *   - AI Mode's "Quick results from the web" box and &middot; stay out of the answer.
 * Run: node test/analyze-108.test.mjs
 */
import { platformOf, contentKindOf, pageKindOf } from "../src/lib/pageKind.js";
import { pagesView, knownVendors, brandsView } from "../src/lib/analyzeView.js";
import { detectBrands } from "../src/lib/brands.js";
import { decodeEntities, tidy } from "../src/lib/aiModeStream.js";
import fs from "node:fs";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const brandsOf = (text, prompt, extra = {}) => detectBrands(text, text, { prompt, sources: [], products: [], ...extra }).brands.filter((b) => b.count > 0).map((b) => b.brand);

console.log("where a cited page lives");
check("YouTube is video", platformOf("youtube.com", "https://www.youtube.com/watch?v=x") === "Video");
check("Reddit is a forum", platformOf("reddit.com", "https://www.reddit.com/r/smallbusiness/comments/1/x") === "Forums & Q&A");
check("Instagram is social", platformOf("instagram.com", "https://www.instagram.com/p/x") === "Social");
check("a rival's own site", platformOf("wix.com", "https://www.wix.com/business/website", { brands: ["Wix", "Squarespace"] }) === "Rival brand sites");
check("your site", platformOf("asics.co.in", "https://www.asics.co.in/", { ownBrand: "ASICS", ownUrl: "asics.co.in" }) === "Your site");
check("a company's blog", platformOf("zapier.com", "https://zapier.com/blog/best-website-builder-for-small-business/") === "Company blogs");
check("a known review site", platformOf("runrepeat.com", "https://runrepeat.com/guides/x") === "Review & comparison sites");
check("an unknown site publishing a best-of list is a review site", pageKindOf("experte.com", "https://www.experte.com/website-builder", "14 Best Website Builders for 2026 - Tested & Ranked").platform === "Review & comparison sites");

console.log("\nwhat kind of page it is");
check("a best-of list", contentKindOf("https://zapier.com/blog/x/", "The 9 Best Website Builders for Small Business") === "Best-of list");
check("a numbered list", contentKindOf("https://youtube.com/watch?v=1", "5 Website Builders That Are Surprisingly Good Now") === "Best-of list");
check("a comparison", contentKindOf("https://x.com/a", "Nike Vs ASICS: Running Shoe Comparison") === "Comparison");
check("a thread", contentKindOf("https://www.reddit.com/r/a/comments/1/b", "Website building recommendations?", "Forums & Q&A") === "Discussion thread");
check("a how-to guide", contentKindOf("https://youtube.com/watch?v=2", "Running Shoe Checklist for Flat Footed Runners") === "How-to guide");
check("a brand's home page", contentKindOf("https://www.squarespace.com/", "Website Builder – Easily Create Your Own Website", "Rival brand sites") === "Home page");
check("a product page", contentKindOf("https://www.amazon.in/dp/B0X", "ASICS Gel-Kayano 33") === "Product page");

console.log("\none cited page counted once");
const site = (domain, url, title) => ({ domain, url, title, outcome: "cited" });
const rec = {
  platform: "aimode", searched: true, answerText: "Wix and Squarespace lead.", brandMentions: [{ brand: "Wix", count: 1, firstIndex: 0 }, { brand: "Squarespace", count: 1, firstIndex: 8 }],
  products: [], sources: [
    site("youtube.com", "https://www.youtube.com/watch?v=a", "The Best Website Builder of 2026"),
    site("zapier.com", "https://zapier.com/blog/best-website-builder-for-small-business/", "The 9 Best Website Builders for Small Business"),
    site("wix.com", "https://www.wix.com/business/website", "Create a Small Business Website"),
    // AI Mode sends each site again as its bare home page.
    site("youtube.com", "https://www.youtube.com/", ""), site("zapier.com", "https://zapier.com/", ""), site("wix.com", "https://www.wix.com/", ""),
  ],
};
const pv = pagesView(rec, { knownBrands: [] });
check("3 cited pages, not 6", pv.rows.length === 3 && pv.sourceCount === 3, `${pv.rows.length} of ${pv.sourceCount}`);
// No brand of yours here, so wix.com is a brand's site, not a rival's (1.4.1).
check("split by platform", pv.platforms.map((x) => `${x.label} ${x.n}`).join(", ") === "Brand sites 1, Company blogs 1, Video 1", pv.platforms.map((x) => `${x.label} ${x.n}`).join(", "));
check("and by content", pv.contents.map((x) => `${x.label} ${x.n}`).join(", ") === "Best-of list 2, Product page 1", pv.contents.map((x) => `${x.label} ${x.n}`).join(", "));

console.log("\na maker of two words");
const nb = {
  platform: "chatgpt", answerText: "### New Balance Fresh Foam X 860 v14\n\n*Best for wider feet*\n\nGood stability. **Brooks Adrenaline GTS 25** is the other pick.",
  brandMentions: [{ brand: "New Balance", count: 1, firstIndex: 4 }, { brand: "Brooks", count: 1, firstIndex: 80 }],
  products: [{ name: "New Balance Fresh Foam X 860 v14" }, { name: "Men's ASICS GT-1000 14 Running Shoes" }], sources: [],
};
check("its products' maker is New Balance", knownVendors(nb).includes("New Balance") && !knownVendors(nb).includes("New") && !knownVendors(nb).includes("Men's"), knownVendors(nb).join(", "));
check("so Analyze lists New Balance, not New", brandsView(nb, { knownBrands: knownVendors(nb) }).rows.some((r) => r.name === "New Balance"));

console.log("\nnot brands (today's real answers, test/fixtures/running-shoes-108.json)");
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/running-shoes-108.json", import.meta.url), "utf8"));
const run = (platform, re) => { const r = FX.find((x) => x.platform === platform && re.test(x.prompt)); return detectBrands(r.text, r.text, { prompt: r.prompt, sources: r.sources, products: r.products, places: r.places }).brands.filter((x) => x.count > 0); };
const names = (list) => list.map((x) => x.brand);
const flat = run("chatgpt", /flat feet/);
check("shops in a card's seller slot (SCS Sports, Nykaa Man, Dawntown)", !names(flat).some((b) => /SCS Sports|Nykaa Man|Dawntown/.test(b)) && names(flat).includes("Brooks") && names(flat).includes("New Balance"), names(flat).join(", "));
const beg = run("chatgpt", /beginners/);
check("a label word (**Weight:**)", !names(beg).includes("Weight") && names(beg).includes("ASICS"), names(beg).join(", "));
const mar = run("aimode", /marathon/);
check("a foam (FF Turbo Plus, FF Blast Plus)", !names(mar).some((b) => /^FF /.test(b)) && names(mar).includes("ASICS") && names(mar).includes("Nike"), names(mar).join(", "));
const asics = mar.find((x) => x.brand === "ASICS");
check("who a shoe is cut for is not part of its name", asics && (asics.names || []).every((n) => !/\bMen\b/.test(n.name)), JSON.stringify(asics && asics.names));
const login = run("aio", /login/);
check("the brand's own scheme folds into it (OneASICS Membership)", names(login).join() === "ASICS", names(login).join(", "));
const aiob = run("aio", /beginners/);
check("a review site with 's (RunRepeat's)", !names(aiob).some((b) => /RunRepeat/.test(b)) && names(aiob).includes("PUMA"), names(aiob).join(", "));
const aiom = run("aio", /marathon/);
check("a review site (Marathon Handbook)", !names(aiom).includes("Marathon Handbook") && names(aiom).includes("ASICS"), names(aiom).join(", "));
const b6 = detectBrands("**McVitie's** Digestive and **Patanjali** Doodh Biscuit are the lightest. **Britannia** NutriChoice has more fibre.", "", { prompt: "healthy biscuits" }).brands.map((x) => x.brand);
check("but a name that ends in 's stays whole", !b6.includes("McVitie"), b6.join(", "));
// The other engines (1.0.8, second pass).
const gem = run("gemini", /flat feet/);
check("Gemini: a heading split at & is not two brands; cards written as lines give their makers", !names(gem).some((b) => /Cushioning|Plush|Support/.test(b)) && ["ASICS", "Nike", "Brooks"].every((b) => names(gem).includes(b)), names(gem).join(", "));
check("…a brand first seen in lowercase takes the answer's capitalised spelling", names(gem).includes("Saucony") && !names(gem).includes("saucony"), names(gem).join(", "));
const grok = run("grok", /flat feet/);
check("Grok: banks named only as bank-offer examples are not brands", !names(grok).some((b) => /ICICI|Axis/.test(b)) && names(grok).includes("ASICS"), names(grok).join(", "));
const ppx = run("perplexity", /flat feet/);
check("Perplexity: ASICS models sharing the maker's name make ASICS the brand", names(ppx).includes("ASICS") && !names(ppx).some((b) => /^ASICS Gel|^Jadeite$/.test(b)), names(ppx).join(", "));
check("…and a product line written with its version (\"Saucony Guide 18/19\") is its maker's", names(ppx).includes("Saucony") && !names(ppx).includes("Saucony Guide"), names(ppx).join(", "));
check("Grok: models written after \"certain\" (\"certain Nimbus or Novablast\") are not brands", !names(grok).some((b) => /^(?:Nimbus|Novablast)$/.test(b)), names(grok).join(", "));
const sized = detectBrands("**Dulux Weathershield Max** is the pick. A **Weathershield Max** 1 Litre can covers 12 sq m; **Dulux Promise** is cheaper.", "", { prompt: "dulux exterior paint price" }).brands.map((x) => x.brand);
check("a pack size is not a version (\"Weathershield Max 1 Litre\" stays whole)", !sized.includes("Weathershield"), sized.join(", "));

console.log("\nAI Mode's text");
check("&middot; is a middle dot", decodeEntities("YouTube&middot;Create") === "YouTube·Create");
check("a source chip with its site in front is left out", !/Create a Pro Website/.test(tidy("Wix leads.\n YouTube·Create a Pro Website +3\nTop builders")));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
