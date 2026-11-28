/*
 * same-answer-108.test.mjs — copies of one answer seen in the live runs of
 * 28 Nov 2026 (1.0.8): Gemini's page copy beside its stream copy (no turn id,
 * "c_" on one conversation id, texts that drift after the first lines), and
 * AI Mode answering both loads of one question.
 * Run: node test/same-answer-108.test.mjs
 */
import { sameAnswer, mergeAnswers } from "../src/lib/sameAnswer.js";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};
const t = 1795875245732;
const opening = "The best CRM for a small marketing agency depends on whether you want a pure sales pipeline";
const net = { captureId: "n", platform: "gemini", userPrompt: "best CRM for a small marketing agency", conversationId: "c_e3ec85e015fca7c7", turnId: "7256193b49", capturedAt: t, answerText: `${opening} to pair with your tools. | HubSpot | Free |`, sources: [{ url: "https://a.example", outcome: "cited" }], platformSpecific: { transport: "webchannel" } };
const copy = { captureId: "p", platform: "gemini", userPrompt: "best CRM for a small marketing agency", conversationId: "e3ec85e015fca7c7", turnId: null, capturedAt: t + 12698, answerText: `${opening} Cashify to pair with your tools.\n- HubSpot: Free`, sources: [], platformSpecific: { transport: "page-copy", pageCopy: true } };
check("a page copy is the stream's answer", sameAnswer(net, copy) && sameAnswer(copy, net));
check("…with no conversation id yet", sameAnswer(net, { ...copy, conversationId: null }));
check("…not another question", !sameAnswer(net, { ...copy, userPrompt: "best CRM for a dental clinic" }));
check("…not another conversation", !sameAnswer(net, { ...copy, conversationId: "ffff000011112222" }));
check("…not a different answer", !sameAnswer(net, { ...copy, answerText: "Here are top CRMs for agencies grouped by size and budget, starting with tools that suit small teams." }));
const m = mergeAnswers([net, copy]);
check("the stream's copy is kept", m.platformSpecific.transport === "webchannel" && m.sources.length === 1);

const am = (id, at, text) => ({ captureId: id, platform: "aimode", userPrompt: "best air conditioner brand for Indian summers", capturedAt: at, answerText: text, sources: [], platformSpecific: { turn: "first" } });
const a1 = am("a1", t, "LG and Voltas lead for Indian summers…"), a2 = am("a2", t + 2000, "For Indian summers, Voltas, LG and Daikin…");
check("AI Mode: two answers to one question 2 s apart are one", sameAnswer(a1, a2));
check("AI Mode: a minute later is another asking", !sameAnswer(a1, { ...a2, capturedAt: t + 120000 }));
check("AI Mode: a follow-up is its own answer", !sameAnswer(a1, { ...a2, platformSpecific: { turn: "followup" } }));

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
