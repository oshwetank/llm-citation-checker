/*
 * source-chip-text.test.mjs — a source's chip is not words of the answer
 * (10 Dec 2026, reported), in a real browser.
 *
 * Reported: in the answer view, a brand was lit on the source link at the
 * end of a paragraph, and counted as a mention. When the network copy is
 * missed, content-iso.js copies the answer off the page, and that copy read
 * the source pills ("About Amazon India+1", "Press Center"), ChatGPT's
 * source cards under the answer ("www.wired.comWhat's the Best Kindle…")
 * and Gemini's inline chips ("OrbitRemit Blog + 1") as answer text. Seen on
 * real chats: "About Amazon" and "Stripe" (ChatGPT) and "Equentis" (Gemini)
 * became brands the answer never named.
 *
 * Checks, on markup shaped like the live pages (10 Dec 2026), with the
 * page-copy functions read out of content-iso.js: the chip and card labels
 * are left out of the copied text; the answer's words, and a link the
 * answer itself wrote ("Check Amazon India listing"), stay; the brand
 * reader finds no brand in a chip label. Fails on the old code, which had
 * no answerOnly / geminiWords step.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(path.resolve(HERE, "..", "src", "content-iso.js"), "utf8").replace(/\r\n/g, "\n");

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

// One const arrow function out of content-iso.js, up to its closing line at
// the same indent.
const grab = (name, indent) => {
  const start = SRC.indexOf(`${indent}const ${name} = (`);
  if (start < 0) return null;
  const end = SRC.indexOf(`\n${indent}};\n`, start);
  return end < 0 ? null : SRC.slice(start, end + indent.length + 4);
};
const parts = { domToMarkdown: grab("domToMarkdown", "  "), clean: grab("clean", "    "), answerOnly: grab("answerOnly", "    "), geminiWords: grab("geminiWords", "    ") };
check("content-iso.js has the page-copy steps (domToMarkdown, clean, answerOnly, geminiWords)", Object.values(parts).every(Boolean), Object.entries(parts).filter(([, v]) => !v).map(([k]) => k).join(", "));
if (!parts.domToMarkdown || !parts.clean) {
  console.log(`\nsource-chip-text: ${failures} check(s) failed`);
  process.exit(1);
}
// Before the fix the copy was domToMarkdown(clean(answer)) for ChatGPT and
// domToMarkdown(answer) for Gemini: run that, so the checks below show what
// the old copy got wrong rather than stopping here.
if (!parts.answerOnly) parts.answerOnly = "const answerOnly = (el) => clean(el);";
if (!parts.geminiWords) parts.geminiWords = "const geminiWords = (b) => b;";

let chromium;
try {
  const req = await import("node:module").then((m) => m.createRequire(import.meta.url));
  let pw = null;
  for (const c of ["playwright", "/opt/node22/lib/node_modules/playwright/index.js"]) {
    try { pw = req(c); break; } catch (_) { /* next */ }
  }
  if (!pw) throw new Error("playwright not resolvable");
  chromium = pw.chromium;
} catch (err) {
  console.log("\nsource-chip-text: CANNOT RUN — playwright is not installed.");
  console.log(`This guards a reported false brand mention, so it fails rather than skips. Reason: ${err.message}`);
  process.exit(1);
}

// chatgpt.com's answer as of 10 Dec 2026: a paragraph ending in a source
// pill (a popover with a badge and the site's icon), a link the answer wrote
// itself, and the list of source cards under the answer. (The live page
// has divs in the pill, which script may put in a <p> but HTML parsing
// would move out, so the markup here uses spans.)
const CHATGPT = `<div data-response-body="r1">
  <p data-d-component="text">The Zento Reader is sold in India through the maker's store, and prices start at ₹9,999.
    <span data-d-component="popover-trigger"><span data-d-component="badge"><span data-d-component="favicon"><img src="data:," alt=""></span>About Kovomart India+1</span></span></p>
  <p data-d-component="text">The maker confirmed the date in a statement.
    <span data-d-component="popover-trigger"><span data-d-component="badge"><span data-d-component="favicon"></span>Press Center</span></span></p>
  <p data-d-component="text"><span data-d-component="popover-trigger"><a data-d-component="link" href="https://www.kovomart.in/zento-reader">Check Kovomart listing</a></span></p>
  <ul class="flex flex-col gap-6 mt-6">
    <li><a href="https://www.wiredish.com/best-readers" aria-label="Best readers">www.wiredish.comWhat's the Best Reader of 2026</a></li>
    <li><a href="https://stripely.com/upi" aria-label="What is UPI">stripely.comWhat is Unified Payments Interface</a></li>
  </ul>
</div>`;
// gemini.google.com's answer as of 10 Dec 2026: an inline chip at the end
// of a paragraph.
const GEMINI = `<message-content><div class="markdown">
  <p>The app sends a collect request to the payment network, which routes it to your bank.<sources-carousel-inline><source-inline-chip><div class="source-inline-chip-container luminous-sources hide-from-message-action"><button aria-label="source"><div class="source-label-container"><span class="source-title">Orbitremix Blog</span><span>+ 1</span></div></button></div></source-inline-chip></sources-carousel-inline></p>
  <p>Banks settle the money through the network.<sources-carousel-inline><source-inline-chip><div class="source-inline-chip-container hide-from-message-action"><button><span class="source-title">Equentisa</span></button></div></source-inline-chip></sources-carousel-inline></p>
</div></message-content>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><body><div id="c">${CHATGPT}</div><div id="g">${GEMINI}</div></body>`);
  const out = await page.evaluate(({ parts }) => {
    const f = new Function(`${parts.domToMarkdown}\n${parts.clean}\n${parts.answerOnly}\n${parts.geminiWords}\nreturn { domToMarkdown, clean, answerOnly, geminiWords };`)();
    const c = document.querySelector("#c [data-response-body]");
    const g = document.querySelector("#g message-content");
    return {
      chatgpt: f.domToMarkdown(f.answerOnly(c)),
      gemini: f.domToMarkdown(f.geminiWords(g)),
      cardsLeft: c.querySelectorAll("ul li").length,
    };
  }, { parts });

  console.log("ChatGPT page copy");
  check("the pill label is not copied as text", !/About Kovomart India|\+1/.test(out.chatgpt), JSON.stringify(out.chatgpt));
  check("a pill without a count is not copied either", !/Press Center/.test(out.chatgpt), JSON.stringify(out.chatgpt));
  check("the source cards under the answer are not copied", !/wiredish|stripely/i.test(out.chatgpt), JSON.stringify(out.chatgpt));
  check("the answer's words stay", /prices start at ₹9,999\./.test(out.chatgpt) && /confirmed the date in a statement\./.test(out.chatgpt), JSON.stringify(out.chatgpt));
  check("a link the answer wrote itself stays", /Check Kovomart listing/.test(out.chatgpt), JSON.stringify(out.chatgpt));
  check("the page itself is not changed (the cards are still there for the links)", out.cardsLeft === 2, out.cardsLeft);

  console.log("Gemini page copy");
  check("the chip labels are not copied as text", !/Orbitremix|Equentisa|\+ 1/.test(out.gemini), JSON.stringify(out.gemini));
  check("the answer's words stay", /routes it to your bank\./.test(out.gemini) && /through the network\./.test(out.gemini), JSON.stringify(out.gemini));

  console.log("Brands read from the copy");
  const { detectBrands } = await import(path.resolve(HERE, "..", "src", "lib", "brands.js").replace(/\\/g, "/").replace(/^([A-Za-z]):/, "file:///$1:"));
  const names = (t) => detectBrands(t, t, {}).brands.map((b) => b.brand);
  const cg = names(out.chatgpt), gm = names(out.gemini);
  check("no brand from a ChatGPT pill or card", !cg.some((n) => /About Kovomart|Press Center|Wiredish|Stripely/i.test(n)), cg.join(", "));
  check("no brand from a Gemini chip", !gm.some((n) => /Orbitremix|Equentisa/i.test(n)), gm.join(", "));
} finally {
  await browser.close();
}

console.log(failures ? `\nsource-chip-text: ${failures} check(s) failed` : "\nsource-chip-text: all checks passed");
process.exit(failures ? 1 : 0);
