/*
 * aio-goto-layout.test.mjs — an AI Overview whose sources are linked only
 * through Google's /goto redirects (1.0.10), as on the owner's search "best
 * sneakers for men under 2000" (live, 29 Nov 2026). The real addresses are
 * in the box's data islands, whose header has one field more than AI Mode's
 * (TAG|||ids|[json]); the citation pill there is flat. Synthetic box of
 * that shape: test/helpers/aio-goto-block.mjs.
 * Run: node test/aio-goto-layout.test.mjs
 */
import { islands, readAiMode } from "../src/lib/aiModeStream.js";
import { readAio } from "../src/lib/aioStream.js";
import { adapt } from "../src/adapters/aio.js";
import { aioBlock } from "./helpers/aio-goto-block.mjs";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const PAGE = "https://www.google.com/search?q=best+sneakers+for+men+under+2000&hl=en&gl=in";

console.log("\nThe data islands");
{
  check("an island with the extra field (TAG|||ids|[json]) is read", islands(aioBlock()).islands.length === 4);
  check("AI Mode's shape (TAG|ids|ids|[json]) still is", islands('<!--TgQPHd|a|b|[["x"]]-->').islands.length === 1);
  check("the flat pill gives the page's real address", readAiMode(aioBlock(), PAGE).pills.includes("https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/"));
}

console.log("\nThe answer");
{
  const r = readAio(aioBlock(), PAGE);
  const t = r.answerText;
  check("starts at the answer, bold kept", /^Good sneakers for men under ₹2,000 include the \*\*Rivet Low\*\*/.test(t), t.slice(0, 100));
  check("ends at its last sentence: no source cards, no shopping links, no chip label", /Rivet offers solid value\.$/.test(t) && !/Threadly ·|Stride Store \||Go to product viewer|\+1/.test(t), t.slice(-160));
}

console.log("\nThe record");
{
  const rec = await adapt({ captureId: "g1", raw: aioBlock(), pageUrl: PAGE, url: PAGE });
  const urls = rec.sources.map((s) => s.url);
  check("an AI Overviews record with the question", rec.platform === "aio" && rec.userPrompt === "best sneakers for men under 2000");
  check("sources from the islands, the cited one with its full address", urls.length === 2 && urls[0] === "https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/" && urls[1] === "https://shop.stride.example", JSON.stringify(urls));
  check("never a /goto or Google address", !urls.some((u) => /goto|google\./.test(u)));
  check("the cited one is marked inline", rec.sources[0].platformSpecific.inline === true);
  check("each card once, without \"(around ₹…)\"", rec.products.map((p) => p.name).join() === "Rivet Low,Pacer Mesh" && rec.products[0].price === "₹1,289.00", JSON.stringify(rec.products.map((p) => [p.name, p.price])));
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
