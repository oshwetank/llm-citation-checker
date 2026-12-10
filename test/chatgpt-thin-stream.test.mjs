/*
 * chatgpt-thin-stream.test.mjs — a ChatGPT answer whose stream carried no
 * sources still gets them, from the conversation (1.2.0).
 *
 * Live, 11 Dec 2026: an answer that searched the web and listed 12 pages
 * under "View sources" was stored with none. Its stream named the search
 * but sent no results and no cites, and as the stream's copy had been
 * stored, the conversation read (lib/chatgptConversation.js) never ran.
 * Now a stored ChatGPT copy that searched and kept no sources is "thin":
 * content-iso.js still reads the conversation, and the two copies are one
 * answer (lib/sameAnswer.js), merged with the conversation's sources.
 * Made-up answers.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sameAnswer, mergeAnswers, answerKey } from "../src/lib/sameAnswer.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const CONV = "6af70000-aaaa-bbbb-cccc-000000000077";
const PROMPT = "is the acme reader worth it";
const TEXT = "**Yes, the Acme Reader is worth it** for most people who read every week.\n\n## Why\n\nIt is light and the screen is easy on the eyes.";
const base = { platform: "chatgpt", conversationId: CONV, pageUrl: `https://chatgpt.com/c/${CONV}`, userPrompt: PROMPT, answerText: TEXT, answerChars: TEXT.length, searched: true };
// The stream also carries the search tool's messages, which the conversation hides: 2 of 4 ids in common.
const stream = { ...base, captureId: "s1", capturedAt: 1000, sources: [], platformSpecific: { messageIds: ["m-tool-1", "m-tool-2", "m-a1", "m-a2"] } };
const fromConv = { ...base, captureId: "c1", capturedAt: 21000, platformSpecific: { messageIds: ["m-a1", "m-a2", "m-a3", "m-a4"] }, sources: [
  { url: "https://readers.example/review", domain: "readers.example", outcome: "cited", type: "citation" },
  { url: "https://news.example/acme", domain: "news.example", outcome: "cited", type: "citation" },
  { url: "https://forum.example/t/1", domain: "forum.example", outcome: "fetched", type: "search_result" },
] };

console.log("one answer, two copies");
check("same key", answerKey(stream) === answerKey(fromConv));
check("the thin stream copy and the conversation copy are one answer", sameAnswer(stream, fromConv));
const m = mergeAnswers([stream, fromConv]);
check("the merged answer has the conversation's sources", m && m.sources.filter((s) => s.outcome === "cited").length === 2 && m.sources.length === 3, m && JSON.stringify(m.sources));
check("and keeps the first copy's id", m && m.captureId === "s1");
const other = { ...fromConv, captureId: "c2", answerText: "Here is a recipe for bread.\n\nMix flour and water.", answerChars: 40, platformSpecific: { messageIds: ["m-x1", "m-x2"] } };
check("a different reply in the same conversation stays apart", !sameAnswer(stream, other));

console.log("\nthe thin rule is wired on both sides");
const iso = readFileSync(path.join(HERE, "../src/content-iso.js"), "utf8");
const bg = readFileSync(path.join(HERE, "../src/background.js"), "utf8");
check("the worker says a searched ChatGPT copy with no sources is thin", /engine === "chatgpt"[\s\S]{0,200}d\.searched && !\(d\.sources \|\| \[\]\)\.length/.test(bg));
check("the page still reads the conversation for a thin copy", /s\.stored && !s\.thin[\s\S]{0,200}w\.thin = true/.test(iso));
check("and doesn't make a page copy of it", /if \(w\.thin\) return;\s*\n\s*const answer = domToMarkdown\(answerOnly\(bot\)\)/.test(iso));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
