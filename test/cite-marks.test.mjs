/*
 * cite-marks.test.mjs — which sentence a page was cited for, kept in the
 * stored answer as [[cite:URL]] right after the sentence (the shape
 * Perplexity and Grok already use) for Google AI Overviews, AI Mode and
 * Gemini's WebChannel. Synthetic payloads in the live shapes:
 *  - AI Overviews / AI Mode: a chip is <span data-suuid="nCd0md|<uuid>-|">
 *    holding a link and a button; the data islands hold the chip's pages as
 *    ["<uuid>", [title, snippet, favicon, SITE ROOT, [site], PAGE url, null,
 *    0, "<card no>", …]], and a later chip repeats an earlier card as
 *    ["<uuid>", ["<card no>"], null, 0, PAGE url, favicon, ""].
 *  - Gemini: .2.7.1.4.4.5.3.2 groups (sentence, offsets, page, passage).
 * Run: node test/cite-marks.test.mjs
 */
import { readAio } from "../src/lib/aioStream.js";
import { readAiMode, readIslands, islands, markChips, restoreMarks } from "../src/lib/aiModeStream.js";
import { adapt as adaptAio } from "../src/adapters/aio.js";
import { adapt as adaptMode } from "../src/adapters/aimode.js";
import { adapt as adaptGemini } from "../src/adapters/gemini.js";
import { placeCites, readGeminiChannel } from "../src/lib/geminiChannel.js";
import { msg } from "./helpers/gemini-channel.mjs";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const MARK = /\[\[cite:[^\]\s]+\]\]/g;
const marksOf = (t) => (String(t).match(MARK) || []).map((m) => m.slice(7, -2));
const plain = (t) => String(t).replace(MARK, "");

const U1 = "11111111-aaaa-4bbb-8ccc-000000000001";
const U2 = "22222222-aaaa-4bbb-8ccc-000000000002";
const U3 = "33333333-aaaa-4bbb-8ccc-000000000003";
const P = { a: "https://www.alpha.example/guide/crm", b: "https://beta.example/posts/pricing?x=1&y=2", c: "https://gamma.example/faq" };
const fav = (s) => `https://encrypted-tbn0.gstatic.com/faviconV2?url=${s}&client=AIM&size=32`;
const card = (uuid, no, title, root, site, page) => [uuid, [title, `${title}: the passage shown.`, fav(root), root, [site], page, null, 0, String(no), null, [1]]];
const repeat = (uuid, no, page) => [uuid, [String(no)], null, 0, page, fav("https://x.example"), ""];
const isl = (arr) => `<!--TgQPHd|||kB0Yic|${JSON.stringify([arr]).replace(/"/g, "&quot;")}-->`;
const chip = (uuid, label, extra = "") => `<span jsuid="x" class="WBgIic Wg1cdb notranslate" data-suuid="nCd0md|${uuid}-|"><span class="NMq1me"><span aria-hidden="true">&nbsp;</span><span><a class="PMDqCb" aria-label="${label}" href="https://decoy.example/${label}"></a><button data-icl-uuid="${uuid}" aria-label="${label} (+2) – related results"><div><img src="x"/></div><span>${label}</span><span> +2</span></button>${extra}</span></span></span>`;

// The answer: chip 1 (two pages) after the first sentence, chip 2 (a repeat
// of chip 1's second card, and a new page) before the full stop of the
// second, chip 3 with no external page (a shopping card) after the third.
const islandsHtml = [
  isl(card(U1, 1, "Alpha guide", "https://www.alpha.example", "Alpha", P.a)),
  isl(card(U1, 2, "Beta pricing", "https://beta.example", "Beta", P.b)),
  isl(repeat(U2, 2, P.b)),
  isl(card(U2, 3, "Gamma FAQ", "https://gamma.example", "Gamma", P.c)),
  isl(["x", null]),
  isl(card(U3, 4, "A shopping card", "https://www.google.com", "Google", "https://www.google.com/search?q=x&ibp=oshop")),
].join("");
const answerHtml = `<div data-subtree="aimc"><div><span>Pick a CRM by team size.</span>${chip(U1, "Alpha")}</div><div><span>Pricing varies a lot by seat count</span>${chip(U2, "Beta")}<span>.</span></div><div><span>Shopping cards are not sources.</span>${chip(U3, "Google")}</div><div><span>No citation here.</span></div></div>`;
const aioBox = `<div class="CKgc1d" data-scope-id="turn" data-aioc="abp_x"><div role="heading">AI Overview</div>${answerHtml}${islandsHtml}</div>`;

console.log("\nislands: which pages stand behind a chip");
{
  const { islands: list } = islands(aioBox);
  const r = readIslands(list);
  check("the page URL, not the site root, is the source", r.sources.some((s) => s.url === P.a) && !r.sources.some((s) => s.url === "https://www.alpha.example"), JSON.stringify(r.sources.map((s) => s.url)));
  check("the snippet shown is kept", (r.sources.find((s) => s.url === P.a) || {}).snippet === "Alpha guide: the passage shown.");
  check("chip 1's pages in order", r.chips.get(U1).join() === [P.a, P.b].join(), JSON.stringify([...r.chips]));
  check("chip 2: a repeat by card number resolves to the earlier card, then its own new page", r.chips.get(U2).join() === [P.b, P.c].join(), JSON.stringify(r.chips.get(U2)));
  check("a shopping card (Google's own page) is no chip page", !r.chips.has(U3));
  check("pills are pages, never site roots", r.pills.every((u) => !/^https?:\/\/[^/]+\/?$/.test(u)), r.pills.join());
  const m = markChips(answerHtml, r.chips);
  check("a chip with pages is replaced whole (label gone); one without pages stays", !/Alpha|Beta/.test(m.html) && /Google/.test(m.html) && m.urls.join() === [P.a, P.b, P.c].join(), m.html.slice(0, 200));
  check("restoreMarks: one per page, before-the-stop moved after it, runs deduped",
    restoreMarks("a\u00020\u0003\u00021\u0003.\nb\u00020\u0003\u00020\u0003", [P.a, P.b]) === `a.[[cite:${P.a}]][[cite:${P.b}]]\nb[[cite:${P.a}]]`);
  check("restoreMarks: a run alone on its line joins the line before",
    restoreMarks("Done.\n\u00020\u0003\nNext.", [P.a]) === `Done.[[cite:${P.a}]]\nNext.`);
}

console.log("\nAI Overviews");
{
  const r = readAio(aioBox, "https://www.google.com/search?q=best+crm");
  const lines = r.answerText.split("\n");
  check("a marker for every page behind the chip, after the sentence", lines[0] === `Pick a CRM by team size.[[cite:${P.a}]][[cite:${P.b}]]`, JSON.stringify(lines[0]));
  check("a chip before the full stop: the marker goes after it; a repeated card is resolved; no duplicates in the chip", lines[1] === `Pricing varies a lot by seat count.[[cite:${P.b}]][[cite:${P.c}]]`, JSON.stringify(lines[1]));
  check("a chip with no page of its own is left as it was", marksOf(r.answerText).length === 4, r.answerText);
  check("the text without markers is the plain answer", plain(r.answerText).replace(/\s+/g, " ").includes("Pick a CRM by team size. Pricing varies a lot by seat count. Shopping cards are not sources."), plain(r.answerText));
  check("no chip label leaks", !/Alpha|Beta|\+2|related results/.test(r.answerText), r.answerText);
  const rec = await adaptAio({ captureId: "t", raw: aioBox, url: "https://www.google.com/search?q=best+crm" });
  check("answerChars counts the words only", rec.answerChars === plain(rec.answerText).length && rec.answerChars < rec.answerText.length);
  const byUrl = (u) => rec.sources.find((s) => s.url === u);
  check("sources cited inline are flagged, with their passage", [P.a, P.b, P.c].every((u) => byUrl(u) && byUrl(u).platformSpecific.inline === true) && byUrl(P.a).snippet === "Alpha guide: the passage shown.", JSON.stringify(rec.sources.map((s) => [s.url, s.platformSpecific])));
  check("no site root became a source", !rec.sources.some((s) => /^https:\/\/[^/]+\/?$/.test(s.url)));
  check("a cited site's own URL inside a marker is not a brand mention", !rec.brandMentions.some((b) => /^(alpha|beta|gamma)$/i.test(b.brand)), JSON.stringify(rec.brandMentions));
}

console.log("\nAI Mode");
{
  const html = `<h3 data-ignore-copy="">AI Mode reply for best crm</h3>${answerHtml}${islandsHtml}`;
  const r = readAiMode(html, "https://www.google.com/async/folwr?q=best+crm");
  const lines = r.answerText.split("\n");
  check("markers after the sentence, repeats resolved, label gone", lines[0] === `Pick a CRM by team size.[[cite:${P.a}]][[cite:${P.b}]]` && lines[1] === `Pricing varies a lot by seat count.[[cite:${P.b}]][[cite:${P.c}]]`, JSON.stringify(lines.slice(0, 2)));
  check("the text with the markers cut is the text without chips", !/Alpha|Beta|\+2/.test(plain(r.answerText)));
  const rec = await adaptMode({ captureId: "t", raw: html, url: "https://www.google.com/async/folwr?q=best+crm" });
  check("answerChars excludes markers", rec.answerChars === plain(rec.answerText).length);
  check("inline sources, page URLs, passages", [P.a, P.b, P.c].every((u) => { const s = rec.sources.find((x) => x.url === u); return s && s.platformSpecific.inline && s.snippet; }), JSON.stringify(rec.sources.map((s) => s.url)));
  check("no chip page: nothing changes (no markers, no sources)", (await adaptMode({ captureId: "t", raw: `<h3 data-ignore-copy>AI Mode reply for x</h3><div>A fairly long answer sentence with nothing cited at all.</div>`, url: "https://www.google.com/async/folwr?q=x" })).answerText.indexOf("[[cite") < 0);
}

console.log("\nGemini WebChannel");
{
  const S1 = "Pick a **CRM** by team size.";
  const S2 = "Pricing varies a lot by seat count.";
  const S3 = "Start with a free tier.";
  const ANSWER = `${S1} Then compare pricing.\n\n* ${S2}\n* ${S3}`;
  const grp = (sentence, s, e, url, title, passage, site) => msg([1, msg([1, sentence], [4, msg([1, msg([1, s], [2, e])])])], [2, msg([1, 1])], [3, msg([1, url], [2, title], [4, passage], [7, site])]);
  const A = "https://alpha.example/crm", B = "https://beta.example/pricing", C = "https://gamma.example/free";
  const make = (groups, answer = ANSWER) => {
    const pages = [A, B, C].map((u) => msg([1, "https://favicon.example/x"], [2, u], [3, `Page ${u.slice(8, 13)}`]));
    const candidate = msg([1, "rc_1"], [2, msg([1, answer])], [3, msg(...groups.map((g) => [2, g]))], [38, msg([2, msg([2, "Searched the web"], ...pages.map((p) => [8, p]))])]);
    const resp = msg([2, msg([1, "c_1"], [2, "r_1"])], [5, candidate], [43, "3.6 Flash"]);
    const payload = msg([2, msg([7, msg([1, msg([2, msg([1, "r_1"])], [4, msg([4, resp])])])])]);
    const frame = JSON.stringify([[10, [Buffer.from(payload).toString("base64")]]]);
    return `${frame.length}\n${frame}`;
  };
  const groups = [
    grp(S1, 0, 28, `${A}#:~:text=Pick%20a%20CRM`, "Alpha CRM guide", "Pick a CRM by team size, then seats.", "Alpha"),
    grp(S1, 0, 28, `${B}#:~:text=Pricing`, "Beta pricing", "Pricing is per seat.", "Beta"),
    grp(S2, 52, 87, `${B}#:~:text=Pricing%20is`, "Beta pricing", "Pricing is per seat per month.", "Beta"),
    grp(S3, 90, 113, `${C}#:~:text=free`, "Gamma free tier", "A free tier covers two users.", "Gamma"),
  ];
  const raw = make(groups);
  const rd = readGeminiChannel(raw);
  check("every group is read", rd && rd.cites.length === 4 && rd.cites[0].url === A && rd.cites[0].passage === "Pick a CRM by team size, then seats." && rd.cites[0].site === "Alpha" && rd.cites[0].end === 28, JSON.stringify(rd && rd.cites[0]));
  const rec = await adaptGemini({ captureId: "g", raw, pageUrl: "https://gemini.google.com/app", capturedAt: 1 });
  check("markers sit after their sentence, text fragment cut, a sentence with two pages gets two", rec.answerText.startsWith(`${S1}[[cite:${A}]][[cite:${B}]] Then compare pricing.`), JSON.stringify(rec.answerText.slice(0, 160)));
  check("list items are marked at their sentence end", rec.answerText.includes(`* ${S2}[[cite:${B}]]\n`) && rec.answerText.includes(`* ${S3}[[cite:${C}]]`), JSON.stringify(rec.answerText));
  check("without markers the answer is unchanged", plain(rec.answerText) === ANSWER);
  check("answerChars excludes markers", rec.answerChars === ANSWER.length);
  const sb = (u) => rec.sources.find((s) => s.url === u);
  check("source snippet is the passage; site name kept; other passages listed", sb(B).snippet === "Pricing is per seat." && sb(B).platformSpecific.site === "Beta" && sb(B).platformSpecific.passages.length === 2 && sb(B).platformSpecific.inline === true, JSON.stringify(sb(B)));
  check("every source is still captured", rec.sources.length === 3);
  // 1.2.0: Gemini's own "View sources" lists only the pages a chip cites.
  const one = await adaptGemini({ captureId: "g1", raw: make([groups[0]]), pageUrl: "https://gemini.google.com/app", capturedAt: 1 });
  const oc = (u) => (one.sources.find((s) => s.url.startsWith(u)) || {}).outcome;
  check("a searched page no chip cites is read, not cited", oc(A) === "cited" && oc(B) === "fetched" && oc(C) === "fetched", JSON.stringify(one.sources.map((s) => [s.url, s.outcome])));

  console.log("  placeCites fallbacks");
  const noAst = placeCites("Pick a CRM by team size.", [{ sentence: S1, start: 0, end: 28, url: A }]);
  check("asterisk and spacing differences: found by a loose match", noAst.text === `Pick a CRM by team size.[[cite:${A}]]`, noAst.text);
  const byOffset = placeCites("Totally different words here. Next one.", [{ sentence: "Gone from the text entirely", start: 0, end: 29, url: A }]);
  check("not found by text, offsets not matching the sentence's ending: skipped, counted", byOffset.text === "Totally different words here. Next one." && byOffset.missed === 1, JSON.stringify(byOffset));
  const drift = placeCites("Intro line.\nKeep the pack dry.", [{ sentence: "Keep the pack **dry**.", start: 12, end: 33, url: A }]);
  check("offsets drifting by a few characters still end the sentence", drift.text === `Intro line.\nKeep the pack dry.[[cite:${A}]]`, drift.text);
  const twice = placeCites("Same line. Other. Same line.", [{ sentence: "Same line.", start: 18, end: 28, url: A }]);
  check("a repeated sentence: the occurrence nearest its start", twice.text === `Same line. Other. Same line.[[cite:${A}]]`, twice.text);
  check("no groups: the text is returned as it was", placeCites("x y z", []).text === "x y z");
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
