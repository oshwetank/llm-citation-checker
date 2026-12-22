/*
 * answer-check.test.mjs — what is true of every answer (1.4.0).
 *
 * From an owner's campaign (21 Dec 2026, 1,000 answers): 20 ChatGPT answers
 * were the question itself, counted as answered so the real one was never
 * waited for; Gemini's cards were listed up to four times; the exports named
 * a card's maker by the title's first word ("The"); engines that don't publish
 * their searches read "0 searches". On 1.3.0 this fails.
 */
import { readFileSync } from "node:fs";
import { adapt as chatgpt } from "../src/adapters/chatgpt.js";
import { adapt as gemini } from "../src/adapters/gemini.js";
import { isEcho, dropEcho, uniqueCards, hasAnswer } from "../src/lib/answerCheck.js";
import { turnAnswered, missingTurns, countCompletedForLeg } from "../src/lib/geo.js";
import { cardMaker, oneSpelling } from "../src/lib/brandNames.js";
import { campaignFacts, RAW } from "../src/lib/campaignXlsx.js";
import { campaignBoard } from "../src/lib/campaignBoard.js";
import { answerKind } from "../src/lib/analyzeView.js";
import { channelStream, uploadBody, PRODUCTS } from "./helpers/gemini-channel.mjs";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const Q = "best rain jacket for hiking";
const line = (id, role, text, channel) => `event: delta\ndata: ${JSON.stringify({ v: { message: { id, author: { role }, content: { content_type: "text", parts: [text] } } }, ...(channel ? { channel } : {}) })}\n\n`;
const cap = (...lines) => ({ captureId: "x", raw: lines.join("") + "data: [DONE]\n\n", url: "https://chatgpt.com/backend-api/f/conversation", pageUrl: "https://chatgpt.com/", capturedAt: 1,
  reqBody: JSON.stringify({ messages: [{ author: { role: "user" }, content: { parts: [Q] } }] }) });

console.log("\na question is not its answer");
{
  const only = await chatgpt(cap(line("u1", "user", Q)), {});
  check("a stream holding only the question has no answer", only.answerText === "" && only.answerChars === 0, JSON.stringify(only.answerText));
  check("and doesn't finish the campaign turn", !turnAnswered(only));
  const both = await chatgpt(cap(line("u1", "user", Q), line("a1", "assistant", "A Zento shell.")), {});
  check("an answer shorter than its question is still the answer", both.answerText === "A Zento shell." && turnAnswered(both), both.answerText);
  const rec = { platform: "chatgpt", userPrompt: Q, geo: { runId: "r", promptId: "p1" }, runId: "r", answerChars: 0 };
  check("such a turn is asked again", missingTurns({ id: "r", engines: ["chatgpt"], promptIds: ["p1"] }, [{ id: "p1" }], [rec]).count === 1 && countCompletedForLeg([rec], "r", "chatgpt", [Q]) === 0);
  check("whatever the engine or the spacing", isEcho("best  rain jacket\nfor hiking", Q) && !isEcho(Q + ".", Q) && !isEcho("", Q));
  check("a greeting answered with itself is an answer", !isEcho("Hello", "Hello"));
  const r = { answerText: Q, userPrompt: Q, answerChars: 27, brandMentions: [{ brand: "Rain" }] };
  check("dropEcho leaves the record without an answer or names", dropEcho(r) && r.answerChars === 0 && !r.brandMentions.length && !hasAnswer(r));
}

console.log("\none card is one card");
{
  const [z, k] = PRODUCTS;
  const rec = await gemini({ captureId: "g", raw: channelStream({ products: [z, k, k, z, z] }), reqBody: uploadBody(Q), pageUrl: "https://gemini.google.com/app/1", capturedAt: 1 }, {});
  check("Gemini's repeats are listed once, in the order shown", rec.products.map((p) => p.name).join("|") === `${z.name}|${k.name}`, rec.products.map((p) => p.name).join("|"));
  const c = uniqueCards([{ name: "Zento X9", price: "₹10", merchant: "A" }, { name: "zento  x9", price: "₹10", merchant: "A", rating: 4 }, { name: "Zento X9", price: "₹10", merchant: "B" }, { name: "Zento X9", price: "₹12", merchant: "A" }]);
  check("another store or price is another offer; a later copy fills gaps", c.length === 3 && c[0].rating === 4, JSON.stringify(c));
}

console.log("\nwhose card it is");
{
  const brands = [{ name: "zento" }];
  check("a tracked brand first", cardMaker({ name: "Zento X9", brand: "Other" }, { brands }) === "zento");
  check("then the maker the engine names", cardMaker({ name: "The Quiet Lamp", brand: "Lumi Home" }, { brands }) === "Lumi Home");
  check("the answer's fuller name beats a first word", cardMaker({ name: "Green Lantern Co Soap", brand: "Green" }, { brands, mentions: [{ brand: "Green Lantern Co" }] }) === "Green Lantern Co");
  check("never “The”; blank when nobody says", cardMaker({ name: "The Quiet Lamp" }, { brands }) === "" && cardMaker({ name: "The Quiet Lamp", brand: "The" }, { brands }) === "");
  const s = oneSpelling(["Lumi", "LUMI", "Lumi", "Émile", "Emile", "Émile"]);
  check("one spelling per name", s("LUMI") === "Lumi" && s("Emile") === "Émile" && s("") === "");
}

console.log("\nthe export");
{
  const g = (id, over) => ({ captureId: id, platform: "gemini", userPrompt: Q, answerText: "Take the Zento shell.", answerChars: 21, searched: true, sources: [{ url: "https://a.example/x", domain: "a.example", outcome: "cited" }], brandMentions: [], geo: { profileId: "p", runId: "r", promptId: "p1", tags: [] }, capturedAt: 1, platformSpecific: {}, ...over });
  const empty = g("e", { platform: "chatgpt", answerText: "", answerChars: 0 });
  const page = g("c", { platform: "chatgpt", sources: [], searched: false, platformSpecific: { pageCopy: true } });
  const recs = [g("a", { products: [{ name: "The Quiet Lamp", brand: "Lumi" }] }), empty];
  const b = { profile: { id: "p", brand: { name: "Zento" } }, prompts: [{ id: "p1", text: Q }], runs: [{ id: "r", startedAt: 1 }], brands: [{ name: "Zento", isOwn: true }] };
  const F = campaignFacts({ ...b, records: recs });
  const col = (k, c) => RAW.find((x) => x.key === k).cols.indexOf(c);
  check("a turn with no answer isn't a row", F.A.length === 1, String(F.A.length));
  check("nor in the board's rates", campaignBoard(recs, { ...b }).focus.mentions[0].value === campaignBoard([recs[0]], { ...b }).focus.mentions[0].value);
  check("searches an engine doesn't publish are blank, not 0", F.A[0][col("A", "Searched web")] === 1 && F.A[0][col("A", "Searches")] === null && F.A[0][col("A", "Web searches")] === null);
  check("the card's maker is named", F.P[0][col("P", "Brand")] === "Lumi", F.P[0][col("P", "Brand")]);
  const G = campaignFacts({ ...b, records: [page] });
  check("read off the page only: searches and cards unknown", G.A[0][col("A", "Searches")] === null && G.A[0][col("A", "Product cards")] === null && G.A[0][col("A", "Searched web")] === null);
  check("and not called “From memory”", answerKind(page).id !== "memory" && answerKind({ ...page, platformSpecific: {} }).id === "memory");
}

console.log("\nstored answers");
{
  const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
  const fn = (bg.match(/async function deriveAndStore[\s\S]*?\n}\n/) || [""])[0];
  check("every engine's record goes through both rules before it is stored", fn.indexOf("dropEcho(record)") > 0 && fn.indexOf("uniqueCards(record.products)") > 0 && fn.indexOf("dropEcho(record)") < fn.indexOf('db.put("derived"'));
  check("a ChatGPT copy with no text doesn't stop the page from fetching the answer", /d\.answerChars === 0\) stored = thin = false/.test(bg));
  check("and stored ones are read again on updating", bg.includes('REDETECT_KEY = "redetect140"'));
}

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
