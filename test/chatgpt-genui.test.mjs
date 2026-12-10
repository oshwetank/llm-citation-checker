/*
 * ChatGPT generative-UI answers (0.60.1).
 * Run: node test/chatgpt-genui.test.mjs
 *
 * Since October 2026 some ChatGPT answers stream as layout code (<row>,
 * <Entity>, <Cite>, <AsyncImage>, a follow-up form) and every text chunk is
 * sent twice: to the physical message and, with its "c" index, to the logical
 * answer. A real "best camera phone" answer came out with every chunk
 * doubled, no intro, the tags printed as text, 0 pages cited, 1 product of 3,
 * 1 image of 3, "Around"/"Triple"/"Edge" as brands and a News chip with no
 * news on screen. The fixture is made up (brands Zento, Kovo, Lumora) with
 * the same stream shapes.
 */
import { adapt, sameProduct } from "../src/adapters/chatgpt.js";
import { isGenUi, readGenUi } from "../src/lib/genui.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "chatgpt-genui-cards.txt");
const lines = readFileSync(FIX, "utf8").split(/\r?\n/);
const reqBody = (lines.find((l) => l.startsWith("# reqBody:")) || "").replace("# reqBody: ", "");
const raw = lines.filter((l) => !l.startsWith("# ")).join("\n");
const r = await adapt({ captureId: "genui", raw, reqBody, capturedAt: Date.now() });

let failures = 0;
function check(label, cond, detail = "") {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}  ${detail}`); }
}

const text = r.answerText || "";
console.log("answer text");
const intro = "If you want the best camera under";
check("the intro is there", text.includes(intro), JSON.stringify(text.slice(0, 120)));
check("the intro appears once", text.split(intro).length === 2);
check("each card title appears once", ["Zento Nova 8", "Kovo Edge 5 Pro", "Lumora Pix 3"].every((n) => text.split(`. ${n}`).length === 2), JSON.stringify(text.slice(0, 400)));
check("no layout code left", !/<\/?(?:row|box|title|text|Entity|Cite|AsyncImage|radio|checkbox|button|divider)\b/.test(text) && !/\{@body/.test(text), JSON.stringify(text.match(/<[^>]{0,40}>/)));
check("cards read as headings in order", /### 1\. Zento Nova 8[\s\S]*### 2\. Kovo Edge 5 Pro[\s\S]*### 3\. Lumora Pix 3/.test(text));
check("the follow-up form reads as its choices", text.includes("- ● Mostly photos") && text.includes("- ○ Mostly video") && text.includes("[Find my best camera phone]"));
check("cites become cite markers", /citeturn7search0/.test(text));

console.log("citations");
const cited = r.sources.filter((s) => s.outcome === "cited").map((s) => s.url).sort();
check("the two cited pages count as cited", JSON.stringify(cited) === JSON.stringify([
  "https://mobilelab.example/lumora-pix-3-review",
  "https://phonereview.example/best-camera-phones-30000",
]), JSON.stringify(cited));
check("a page read but not cited stays read", r.sources.some((s) => s.url === "https://mobilelab.example/kovo-edge-5-pro-review" && s.outcome === "fetched"));
check("no News chip: the news result wasn't cited", r.carousels && r.carousels.news === false, JSON.stringify(r.carousels));

console.log("products and images");
const names = r.products.map((p) => p.name);
check("all three cards are products, in the answer's order", JSON.stringify(names) === JSON.stringify(["Zento Nova 8", "Kovo Edge 5 Pro", "Lumora Pix 3"]), JSON.stringify(names));
const kovo = r.products.find((p) => p.name === "Kovo Edge 5 Pro") || {};
check("the card tied to a listing keeps the listing's store and rating", kovo.merchant === "Kovo Store + others" && kovo.rating === 4.4, JSON.stringify(kovo));
const zento = r.products.find((p) => p.name === "Zento Nova 8") || {};
check("a card without a listing keeps its price and says so", zento.price === "Around ₹27,999" && zento.listing === false && zento.renderAs === "answer-card", JSON.stringify(zento));
check("every card has its picture", r.products.every((p) => p.image));
const answerPics = (r.images || []).filter((i) => /static-rsc-4\/0a1b2c3d-/.test(i.url));
check("one picture per card, not every picture ChatGPT loaded", answerPics.length === 3, JSON.stringify((r.images || []).map((i) => i.url)));

check("each card picture keeps the page it came from", answerPics.length === 3 && answerPics.every((i) => /^https:\/\/shop1\.example\//.test(i.sourceUrl || "")), JSON.stringify(answerPics.map((i) => i.sourceUrl)));

console.log("brands");
const brandNames = (r.entities || r.brands || []).map((b) => b.text || b.name || b);
for (const bad of ["Around", "Triple", "Single", "Edge"]) check(`"${bad}" is not a brand`, !brandNames.includes(bad), JSON.stringify(brandNames));
check("Zento and Lumora are brands", brandNames.includes("Zento") && brandNames.includes("Lumora"), JSON.stringify(brandNames));

console.log("follow-up");
const fu = r.platformSpecific && r.platformSpecific.followUp;
check("the follow-up form's options are kept", fu && JSON.stringify(fu.options) === JSON.stringify(["Mostly photos", "Mostly video"]) && fu.button === "Find my best camera phone", JSON.stringify(fu));

// The second layout (0.60.2), from a "best foldable phone" answer: the product
// is a bold Entity line, the large title is a spec ("Snapdragon 8 Gen 5"), a
// badge sits on top, the price is in a grey note, and the form has two
// questions with ChatGPT's own defaults selected. 0.60.1 named every card
// after its spec, merged the two questions into one list and lost the
// defaults. Made-up fixture (Zento, Kovo, Lumora tablets), same shapes.
console.log("entity-line cards");
{
  const L = readFileSync(join(dirname(FIX), "chatgpt-genui-entity-cards.txt"), "utf8").split(/\r?\n/);
  const r2 = await adapt({
    captureId: "genui2",
    raw: L.filter((l) => !l.startsWith("# ")).join("\n"),
    reqBody: (L.find((l) => l.startsWith("# reqBody:")) || "").replace("# reqBody: ", ""),
    capturedAt: Date.now(),
  });
  const t2 = r2.answerText || "";
  const names2 = r2.products.map((p) => p.name);
  check("cards are named by their product, not their spec", JSON.stringify(names2) === JSON.stringify(["Zento Slate Pro", "Kovo Edge 5 Pro", "Lumora Tab 3"]), JSON.stringify(names2));
  check("the spec is the card's headline", r2.products[0].headline === "Octa X9 chip · 12GB RAM", JSON.stringify(r2.products[0]));
  check("the badge is kept", r2.products[0].badge === "Best for raw power" && r2.products[2].badge === "Best value");
  check("a price in a note is found", r2.products[0].price === "₹89,999", r2.products[0].price);
  check("each question keeps its own heading", /\*\*Which matters more\?\*\*\n\n- ○ Pen feel\n- ● Both equally/.test(t2), JSON.stringify(t2.slice(-220)));
  check("ChatGPT's selected choices are marked", t2.includes("- ● ₹50,000–₹1,00,000") && t2.includes("- ○ Under ₹50,000"));
  check("a cited news story is not a news carousel", r2.carousels && r2.carousels.news === false && r2.sources.some((s) => s.outcome === "cited" && /news/.test(s.url)), JSON.stringify(r2.carousels));
  check("no layout code left", !/<\/?(?:row|box|title|text|badge|Entity|Cite|AsyncImage|radio|button|divider)\b/.test(t2) && !/\{@body/.test(t2));
  const fu2 = r2.platformSpecific.followUp;
  check("the form's groups and button", fu2 && (fu2.groups || []).length === 2 && fu2.groups[1].selected === "Both equally" && fu2.button === "Find my tablet", JSON.stringify(fu2));
  const blocks = r2.platformSpecific.genUiBlocks || [];
  const kinds = blocks.map((b) => b.type).join(",");
  check("the answer is kept in order as text, cards and a form", kinds === "md,card,card,card,md,form", kinds);
  const c1 = blocks.find((b) => b.type === "card");
  check("a card block keeps its parts in order", c1 && c1.parts.map((p) => p.kind).join(",") === "badge,name,title,md,text", JSON.stringify(c1 && c1.parts));
  check("a card block carries its own picture", c1 && c1.image && /static-rsc-4\/0a1b2c3d-.*a001-1/.test(c1.image.url), JSON.stringify(c1 && c1.image));
}

console.log("genui.js");
check("plain markdown is not layout code", !isGenUi("**Best pick:** a phone. - one\n- two"));
// 1.2.0: an answer whose only markup is an image carousel (live, 11 Dec 2026).
check("an image carousel alone is layout code", isGenUi('**Yes.** Worth it.\n\n<AsyncImageGroup query={["Acme reader outdoors"]}/>\n\nMore text.'));
{
  const g = readGenUi('**Yes, the Acme Reader is worth it.** For most readers.\n\n<AsyncImageGroup query={["Acme reader outdoors","Acme reader night"]}/>\n\n## Why\n\nIt is light.');
  check("the carousel's tag leaves the answer text", g && !/<AsyncImageGroup|query=/.test(g.markdown) && /worth it/.test(g.markdown) && /It is light/.test(g.markdown), g && g.markdown);
}
const tiny = readGenUi('<title size="lg">1. <Entity value="Acme One"/></title>\n<button onClick={() => GenUI.issueNewTurn("go")}>Go</button>');
check("a button with an arrow function parses", !/onClick|=>|<\/?button/.test(tiny.markdown), JSON.stringify(tiny.markdown));

console.log("\nvalues a card binds by name, and one product per card (0.62.1)");
{
  // From the owner's "best earbuds under 4000" capture (not committed): a
  // card's price and store were "{turn168326product0.displayed_price}" and
  // "{…merchant}", their values under opGenui.modelDataBindings; the cards
  // came out without either, and each card's listing was a second product.
  const code = [
    '<row><Entity value="Zento Pods 4 Pro"/><title size="lg">{turn9product0.displayed_price}</title><text color="secondary" size="sm">Listed at {turn9product0.merchant}</text><text>Long battery.</text></row>',
    '<row><Entity value="Kovo Buds Air 8"/><title size="lg">{turn9product1?.displayed_price}</title><text>{turn9product7.merchant}</text></row>',
  ].join("\n");
  const g = readGenUi(code, { bindings: { turn9product0: { displayed_price: "₹3,999", merchant: "Phonekart + others" }, turn9product1: { displayed_price: "₹3,799" } } });
  check("bound values are filled in", /₹3,999/.test(g.markdown) && /Listed at Phonekart \+ others/.test(g.markdown) && /₹3,799/.test(g.markdown), g.markdown);
  check("and a binding with no value leaves no code behind", !/\{turn/.test(g.markdown), g.markdown);
  check("a card's price comes from its binding", g.cards[0].price === "₹3,999", JSON.stringify(g.cards.map((c) => c.price)));
  check("a card and its listing are one product", sameProduct("Kovo Buds Air 8", "Kovo Buds Air8 With 55db Anc, 11+6mm Dual Drivers, Ip55 Bluetooth"));
  check("but not when the listing is another model", !sameProduct("Zento Pods 4", "Zento Pods 4 Pro Earbuds") && sameProduct("Zento Pods 4", "Zento Pods 4 TWS Earbuds with 52dB ANC"));
  check("nor a different number", !sameProduct("Zento Pods 3", "Zento Pods 4 Earbuds"));
}

// 0.69.0: a card whose large title is only its price, the name in the
// medium title and the store in a small "Shop:" line (a real shopping answer
// for a made-up-here product named every card by its price). Made-up names.
console.log("\ncards that put the price in the large title");
{
  const card = (n, name, price, shop) => `  <row align=start gap={3}>\n    <AsyncImage query="${name}" aspectRatio="3:4" maxWidth="132px"/>\n    <box flex="1" gap={1}>\n      <title size="md">${n}. ${name}</title>\n      <title size="lg">${price}</title>\n      A made-up product for the test.\n\n      <text color="secondary" size="sm">Shop: ${shop}</text>\n    </box>\n  </row>`;
  const code = `<box gap={4}>\n${card(1, "Lumora Silk Weave One", "€239.00", "Weaver House")}\n${card(2, "Kovo Linen Throw", "$89", "Kovo Store")}\n</box>`;
  const g = readGenUi(code);
  check("the name is the title that isn't a price", g.cards.map((c) => c.name).join("|") === "Lumora Silk Weave One|Kovo Linen Throw", g.cards.map((c) => c.name).join("|"));
  check("the price is the price", g.cards.map((c) => c.price).join("|") === "€239.00|$89", g.cards.map((c) => c.price).join("|"));
  check("and the store comes from its Shop: line", g.cards.map((c) => c.merchant).join("|") === "Weaver House|Kovo Store", g.cards.map((c) => c.merchant).join("|"));
  check("a price is never the headline", g.cards.every((c) => !/[€$]/.test(c.headline)), g.cards.map((c) => c.headline).join("|"));
}

console.log("a form option the layout fills from its data (1.0.2)");
{
  // A live run of 22 Nov 2026 showed "- ○ {v}" three times under a question.
  const code = `<text>Rates start at 7.40%.</text>\n<radio-group label="Loan amount">\n  <radio value="a">Under 30 lakh</radio>\n  <radio value="{v}">{v}</radio>\n  <radio value="{v}">{v}</radio>\n</radio-group>\n<button onClick={() => issueNewTurn("Find my rates")}>Find my best home loan rates</button>`;
  const md = readGenUi(code).markdown;
  check("no \"{v}\" placeholder option", !/\{v\}/.test(md), JSON.stringify(md));
  check("the real option stays", /- ○ Under 30 lakh/.test(md), JSON.stringify(md));
}

console.log("a card whose <Entity> isn't self-closing (1.0.2)");
{
  // A live run of 22 Nov 2026: one such card threw in readCard and the whole
  // answer was lost ("Reading the reply failed").
  const code = `<text>Top picks for low heat damage.</text>\n<row align=start gap={3}>\n  <AsyncImage query="Zento Airflow hair dryer" aspectRatio="1:1" maxWidth="108px"/>\n  <box flex="1" gap={1}>\n    <text size="lg">**1. <Entity ref="turn1product0" value="Zento Airflow Pro">**</text>\n    <text color="secondary" size="xs">₹14,996</text>\n  </box>\n</row>`;
  let g = null, err = null;
  try { g = readGenUi(code); } catch (e) { err = e; }
  check("the answer is still read", !err, err && err.message);
  check("and the card is named", g && g.cards.some((c) => c.name === "Zento Airflow Pro"), g && JSON.stringify(g.cards.map((c) => c.name)));
}

console.log("\na card's link to the brand's own site (1.0.2)");
{
  // Live run, 22 Nov 2026: ChatGPT's UK accounting-software cards each ended
  // in an "Official … website" link; all were stripped as layout.
  const code = [
    `<row><box><title size="lg"><Entity value="QuickBooks" ref="turn0entity1"/></title>`,
    `<text size="sm">Best for growing teams that want bank feeds.</text>`,
    `<text color="secondary" size="xs"><Link url="https://quickbooks.intuit.com/uk/" title="Official QuickBooks website"/></text></box></row>`,
    "",
    `<text size="sm">Compare with <Link url="https://www.freeagent.com/" title="FreeAgent"/> if you bank with NatWest.</text>`,
  ].join("\n");
  const g = readGenUi(code);
  check("the card keeps its link", /\[Official QuickBooks website\]\(https:\/\/quickbooks\.intuit\.com\/uk\/\)/.test(g.markdown), g.markdown);
  check("a link in the text between cards is kept too", /\[FreeAgent\]\(https:\/\/www\.freeagent\.com\/\)/.test(g.markdown), g.markdown);
  check("no layout code is left", !/<\/?Link\b/.test(g.markdown), g.markdown);
  const bad = readGenUi(`<text><Link url="javascript:alert(1)" title="x"/></text>`);
  check("only web addresses become links", !/javascript:/.test(bad.markdown), bad.markdown);
}

console.log("\na section's heading card is not a product (1.0.2)");
{
  // Live run, 22 Nov 2026: 124 of 137 ChatGPT answers stored their section
  // heading card ("Best home espresso machines under ₹50,000", "My top 4
  // picks") as a product, ahead of the real cards.
  const code = [
    `<row><box><title size="lg">Best home espresso machines under ₹50,000</title><badge color="green">Top recommendations</badge></box></row>`,
    `<row><AsyncImage query="De'Longhi Dedica EC685"/><box><title size="lg"><Entity value="De'Longhi Dedica EC685" ref="turn0product1"/></title><text>₹22,900</text></box></row>`,
    `<row><box><title size="lg">My top 4 picks</title></box></row>`,
  ].join("\n");
  const g = readGenUi(code);
  check("only the real card is a card", g.cards.length === 1 && /Dedica/.test(g.cards[0].name), JSON.stringify(g.cards.map((c) => c.name)));
  check("the heading is still in the text", /Best home espresso machines under ₹50,000/.test(g.markdown), g.markdown);
  // A header row carries a Share button whatever its title says (live
  // campaign, 22 Nov 2026: "COD courier comparison" listed as a product).
  const h2 = readGenUi(`<row><box><title size="lg">COD courier comparison</title>\n<button label="Share" variant="ghost" size="sm"/></box></row>\n<row><box><title size="lg"><Entity value="Delhivery" ref="turn0entity1"/></title><text>Wide COD network.</text></box></row>`);
  check("a row with the section's Share button is a heading, not a card", h2.cards.length === 1 && h2.cards[0].name === "Delhivery", JSON.stringify(h2.cards.map((c) => c.name)));
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
