/*
 * aio-overview.test.mjs — Google's AI Overview on an ordinary results page
 * (1.0.9): the block the page sends is read into a record of its own
 * engine, "aio". Synthetic block in the live shape (test/helpers/aio-block.mjs).
 * Run: node test/aio-overview.test.mjs
 */
import { readFileSync } from "node:fs";
import { islands, readAiMode } from "../src/lib/aiModeStream.js";
import { adapt, answerHtml } from "../src/adapters/aio.js";
import { aioBlock } from "./helpers/aio-block.mjs";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const PAGE = "https://www.google.com/search?q=best+sneakers+for+men+under+2000&hl=en&gl=in";

console.log("\nThe results page's data islands");
{
  const list = islands(aioBlock()).islands;
  check("an island with the extra field (TAG|||ids|[json]) is read", list.length === 4, String(list.length));
  check("AI Mode's own shape (TAG|ids|ids|[json]) still is", islands('<!--TgQPHd|a|b|[["x"]]-->').islands.length === 1);
  const r = readAiMode(aioBlock(), PAGE);
  check("the flat citation pill gives the page's real URL", r.pills.includes("https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/"), JSON.stringify(r.pills));
}

console.log("\nThe answer");
{
  const cut = answerHtml(aioBlock());
  check("the source list is cut off", !/data-src-id/.test(cut) && /Rivet offers solid value/.test(cut));
  check("its islands are kept", islands(cut).islands.length === 4);
  check("the citation chip's label goes", !/\+1/.test(cut.replace(/<!--[\s\S]*?-->/g, "")));
  const rec = await adapt({ captureId: "o1", raw: aioBlock(), pageUrl: PAGE, url: PAGE, capturedAt: 9 });
  const t = rec.answerText;
  check("an AI Overview record with the question from q=", rec.platform === "aio" && rec.userPrompt === "best sneakers for men under 2000", JSON.stringify([rec.platform, rec.userPrompt]));
  check("the answer's text, bold kept", /^Good sneakers for men under ₹2,000 include the \*\*Rivet Low\*\*/.test(t), t.slice(0, 120));
  check("ends at its last sentence: no chip label, no source cards, no footer", /Rivet offers solid value\.$/.test(t) && !/Threadly ·|Stride Store \||Go to product viewer|AI can make mistakes|Hidden text/.test(t), t.slice(-200));
}

console.log("\nSources and products");
{
  const rec = await adapt({ captureId: "o2", raw: aioBlock(), pageUrl: PAGE, url: PAGE });
  const urls = rec.sources.map((s) => s.url);
  check("two sources, the cited one with its full URL", urls.length === 2 && urls[0] === "https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/" && urls[1] === "https://shop.stride.example", JSON.stringify(urls));
  check("titles and snippets from the cards", rec.sources[0].title === "Best budget pair? : r/Kicks - Threadly" && /Rivet Low/.test(rec.sources[0].snippet || ""));
  check("the chip's source is marked inline", rec.sources[0].platformSpecific.inline === true && rec.sources[1].platformSpecific.inline === false);
  check("never a /goto or Google URL", !urls.some((u) => /goto|google\./.test(u)));
  check("a pill that is only the site's root adds no second source", rec.sources.filter((s) => s.domain === "threadly.example").length === 1);
  check("product names without \"(around ₹…)\", with price", rec.products.map((p) => p.name).join() === "Rivet Low,Pacer Mesh" && rec.products[0].price === "₹1,289.00", JSON.stringify(rec.products));
  const names = rec.brandMentions.map((b) => b.brand);
  check("brands from the answer", names.some((n) => /Rivet/.test(n)) && names.some((n) => /Pacer/.test(n)), JSON.stringify(names));
}

console.log("\nEdge cases");
{
  check("a block with no text is no record", (await adapt({ captureId: "o3", raw: '<div id="m-x-content"></div>', pageUrl: PAGE })) === null);
  const bare = await adapt({ captureId: "o4", raw: aioBlock({ chip: false, sourceList: false }), pageUrl: PAGE });
  check("no sources on the block: an answer all the same", bare && bare.answerChars > 50 && bare.sources.length === 0 && bare.searched === false);
}

console.log("\nWiring");
{
  const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
  const m = bg.match(/function platformFromUrl\(url\) \{[\s\S]*?\n\}/);
  const platformFromUrl = new Function(`${m[0]}; return platformFromUrl;`)();
  check("an ordinary results page is the AI Overview engine", platformFromUrl(PAGE) === "aio");
  check("AI Mode's page stays AI Mode", platformFromUrl("https://www.google.com/search?q=x&udm=50") === "aimode" && platformFromUrl("https://www.google.com/search?udm=50&q=x") === "aimode");
  check("AI Mode's answer requests stay AI Mode", platformFromUrl("https://www.google.com/async/folwr?q=x") === "aimode");
  check("the adapter is registered", /\baio: adaptAio\b/.test(bg));
  const iso = readFileSync(new URL("../src/content-iso.js", import.meta.url), "utf8");
  check("the page script reads the overview on an ordinary results page", /watchAiOverview\(\)/.test(iso) && /m-x-content/.test(iso));
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
