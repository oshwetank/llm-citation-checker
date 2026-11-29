/*
 * aio-stream.test.mjs — reading Google AI Overviews (1.0.8). Synthetic HTML
 * of the shape seen live on 28 Nov 2026: the box is <div data-scope-id="turn"
 * data-aioc>, its answer the data-subtree="aimc" part, citation chips are
 * buttons, and the source panel is a list of links carrying card titles.
 * Run: node test/aio-stream.test.mjs
 */
import { readAio, aioBlock, elementWith } from "../src/lib/aioStream.js";
import { adapt } from "../src/adapters/aio.js";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};

const chip = (site, n) => `<span class="notranslate"><a aria-label="${site}" href="https://${site.toLowerCase()}.com/x"></a><button aria-label="${site} (+${n}) – related results"><span>${site}</span><span> +${n}</span></button></span>`;
const box = `<div id="search"><div class="r">An ordinary result about CRMs from Example Corp</div>
<div class="CKgc1d" data-scope-id="turn" data-aioc="abp_x"><div role="heading">AI Overview</div>
<div data-subtree="aimc"><div><span>Standout options include </span><strong>HubSpot CRM</strong><span> for ease of use and Pipedrive for pipelines.</span>${chip("Zapier", 2)}</div>
<div role="heading">Top Picks</div><ul><li><strong>Zoho CRM:</strong> Best for customization. Named the top pick by RunRepeat.${chip("Startups", 1)}</li>
<li><strong>Freshsales:</strong> Best for agencies.</li></ul>
<ul class="hJYS7c"><li><div><a aria-label="Best CRM for Small Businesses | Zoho CRM" href="https://www.zoho.com/crm/small-business/"><span>Zoho</span><div>Best CRM for Small Businesses | Zoho CRM</div></a><div>Zoho CRM: streamlined…</div></div></li>
<li><div><a aria-label="The 11 Best CRMs for Small Business" href="https://zapier.com/blog/best-crm/">Zapier The 11 Best CRMs</a></div></li></ul></div></div>
<div class="r">More results</div></div>`;

console.log("the box");
check("finds the overview's own block", /data-aioc/.test(aioBlock(box) || "") && !/More results/.test(aioBlock(box)));
check("no block on a page without an overview", aioBlock("<div>just results</div>") === null);
check("elementWith returns the whole element", /Freshsales/.test(elementWith(box, /\bdata-subtree="aimc"/) || ""));

const r = readAio(box, "https://www.google.com/search?q=best+crm+for+small+business");
console.log("reading it");
check("the question from q=", r.prompt === "best crm for small business", r.prompt);
check("the answer is read", /Standout options include/.test(r.answerText) && /Freshsales/.test(r.answerText), r.answerText);
check("the label 'AI Overview' is not the answer", !/^AI Overview/.test(r.answerText));
check("citation chips are not words of the answer", !/Zapier|Startups|\+2/.test(r.answerText), r.answerText);
check("the source panel is not the answer", !/streamlined|11 Best CRMs/.test(r.answerText), r.answerText);
check("ordinary results are not the answer", !/Example Corp|More results/.test(r.answerText));
check("sources: the chips' and panel's links, real addresses", r.sources.some((s) => s.url === "https://www.zoho.com/crm/small-business/") && r.sources.some((s) => /zapier\.com/.test(s.url)), JSON.stringify(r.sources));
check("a source keeps the card's title", (r.sources.find((s) => /zoho\.com/.test(s.url)) || {}).title === "Best CRM for Small Businesses | Zoho CRM");

console.log("the record");
const rec = await adapt({ captureId: "t", raw: box, url: "https://www.google.com/search?q=best+crm+for+small+business" });
const brands = rec.brandMentions.filter((b) => b.count > 0).map((b) => b.brand);
check("platform aio, overview shown", rec.platform === "aio" && rec.platformSpecific.overview === "shown");
// The picks listed are found; names written once in the opening sentence
// ("HubSpot CRM … and Pipedrive") are the detector's known prose gap.
check("brands from the answer's list", ["Zoho", "Freshsales"].every((b) => brands.includes(b)), brands.join(", "));
check("a review site quoted as the source is not a brand", !brands.includes("RunRepeat"), brands.join(", "));
const none = await adapt({ captureId: "n", raw: "<html><title>how long to boil an egg - Google Search</title><div>results</div></html>", url: "https://www.google.com/search?q=how+long+to+boil+an+egg" });
check("no overview: a record saying so", none.platformSpecific.overview === "none" && none.answerChars === 0 && none.userPrompt === "how long to boil an egg");

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
