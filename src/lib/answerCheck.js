/*
 * answerCheck.js — what holds for every answer, whatever the industry or the
 * engine (1.4.0).
 *
 * An owner's campaign export (21 Dec 2026, 1,000 answers) counted 20 ChatGPT
 * "answers" that were the question itself, and listed 4,462 Gemini product
 * cards of which 2,334 were the same card again. Both were found by checking
 * one part of the data against another, never by knowing the subject:
 *   - an answer is not its own question;
 *   - the same card (name, price, store) in one answer is one card.
 * No word list, price limit or site list belongs in this file.
 */
const squash = (s) => String(s || "").normalize("NFC").replace(/\[\[cite:[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();

/**
 * Is the answer only the question again? Letter for letter (spaces aside), and
 * two words or more: "hello" answered with "Hello!" is an answer.
 */
export function isEcho(answer, prompt) {
  const a = squash(answer), p = squash(prompt);
  return !!a && a === p && a.includes(" ");
}

/** Takes an echoed question out of a record, which then has no answer. Returns whether it did. */
export function dropEcho(rec) {
  if (!rec || !isEcho(rec.answerText, rec.userPrompt)) return false;
  rec.answerText = "";
  rec.answerChars = 0;
  rec.brandMentions = [];
  if (rec.platformSpecific && typeof rec.platformSpecific.wordCount === "number") rec.platformSpecific.wordCount = 0;
  if (rec._extraction && Array.isArray(rec._extraction.notes)) rec._extraction.notes.push("answer: only the question came back, so there is no answer yet");
  return true;
}

const EMPTY = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
const cardKey = (p) => [p && p.name, p && p.price, p && p.merchant].map((x) => squash(x).toLowerCase()).join("\u0001");

/**
 * Each card once, in the order first shown. The same product at another store
 * or another price is another offer and stays. What only a later copy holds
 * (a rating, a picture) is kept.
 */
export function uniqueCards(products) {
  const out = [];
  const at = new Map();
  for (const p of products || []) {
    if (!p || !squash(p.name)) { if (p) out.push(p); continue; }
    const k = cardKey(p);
    if (!at.has(k)) { at.set(k, out.length); out.push(p); continue; }
    const i = at.get(k);
    const add = Object.fromEntries(Object.entries(p).filter(([f, v]) => !EMPTY(v) && EMPTY(out[i][f])));
    if (Object.keys(add).length) out[i] = { ...out[i], ...add };
  }
  return out;
}

/**
 * Does the record hold an answer to count? Text, or cards, places or pictures
 * shown without text. A search Google showed no overview for is a finding of
 * its own and stays. A record that doesn't say how long its answer is (a
 * summary row) isn't known to be empty.
 */
export function hasAnswer(r) {
  if (!r) return false;
  if (r.platform === "aio" && r.platformSpecific && r.platformSpecific.overview) return true;
  if (typeof r.answerChars !== "number") return true;
  return r.answerChars > 0 || ["products", "places", "images"].some((k) => (r[k] || []).length > 0);
}

/**
 * Was this answer only read off the page (its network copy never came)? Its
 * words are right, but the page doesn't say what was searched, which pages
 * were read or which cards are products: those are unknown, not zero.
 */
export const pageOnly = (r) => !!(r && r.platformSpecific && r.platformSpecific.pageCopy);
