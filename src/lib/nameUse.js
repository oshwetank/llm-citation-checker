/*
 * nameUse.js — is this written word the brand, or the ordinary word it is
 * spelled like (1.1.0)? "Boost" the drink and "Boost Calories Without Junk
 * Food", "Ensure" and "Ensure your child…". Told by how the answer formats
 * the word and by what the engine's own data names, with no list of brands:
 *
 *   - all in lower case: the ordinary word (as before);
 *   - a capital in the middle of a sentence: the brand, nothing else puts it there;
 *   - a capital that only opens a line, heading, bullet or sentence proves
 *     nothing, so what follows decides: a label's end ("**Boost:**", a table
 *     cell), a joined name ("Boost & Bornvala"), a possessive, or a verb that
 *     takes a subject ("Boost is…") make it the brand. A word it acts on ("Boost
 *     calories", "Boost nutrient density") makes it the verb;
 *   - unless the engine's data says otherwise: a product card, place or entity
 *     it sent that starts with the same words ("Boost Health Drink").
 */
import { wordRe } from "./textMatch.js";

const CAPITAL_WORD = /^\p{Lu}\p{Ll}+$/u;
// A verb in the third person, or one that takes the brand as its subject.
const SUBJECT_VERB = /^(?:is|are|was|were|has|had|have|can|may|might|will|would|should|does|did|also|and|or|vs\.?|versus|contains?|includes?|offers?|provides?|comes?|belongs?|remains?|tends?|uses?|costs?|appears?|targets?|focuses|features?|delivers?|makes?|positions?)$/i;

/** Names the engine's own data holds: product cards, places, entities. */
export function namedByData(rec) {
  const out = [];
  for (const k of ["products", "places"]) for (const p of (rec && rec[k]) || []) if (p && p.name) out.push(String(p.name));
  for (const e of (rec && rec.entities) || []) { const t = e && (e.text || e.name); if (t && /brand|product|company|organi/i.test(String(e.category || ""))) out.push(String(t)); }
  return out.map((s) => s.toLowerCase());
}

const ADDRESS_CHAR = /[./@_-]/; // a word inside a link is not prose
// Everyday words companies are named with. Only a question to ask: the
// formatting above answers it.
const EVERYDAY = new Set(("boost ensure complete secure protect restore renew refresh revive recover relax rest thrive target visa shell dove tide gap apple orange " +
  "nothing noise wild boat always bounce bounty brave bolt calm canvas capital charge chase clear cleanse click compass core crest crown dash dial discover dream drive " +
  "drop ease edge element elevate energy essential ever express fast fine first flash flex flow focus force form fresh fuel future glow gold good grace grand green grow guard " +
  "happy harvest health heal hero hint home honest hope house icon ideal impact insight iron joy jump just keep kind lean life lift light link live loom lush magic mark match " +
  "max mind mint move native nature neat next nest north notion nurture open origin pact pace peak perfect pilot plus point polar power prime pro progress pulse pure push " +
  "quest quick quiet rapid raw reach ready real reason reflex relay rise ritual rush safe sage sense shine shift simple slack smart snap solid soul spark spirit spring " +
  "square stable star start step stride strong style summit sun support sure swift switch true trust unity up upgrade verge vital vivid wave way well whole wonder zen zest zoom build " +
  "choose serve mix try use make start stop check compare consider add give take feed offer include avoid").split(" "));

/** Can this one-word name be the ordinary word here? Its everyday spelling is
 * a common word, or this answer writes it in lower case (not in an address). */
export function couldBeWord(name, text = "") {
  const nm = String(name || "").trim();
  if (!CAPITAL_WORD.test(nm)) return false;
  const low = nm.toLowerCase();
  if (EVERYDAY.has(low)) return true;
  return [...String(text).matchAll(wordRe(nm, "gi"))].some((m) => m[0] === low && !ADDRESS_CHAR.test(String(text).charAt(m.index - 1)) && !ADDRESS_CHAR.test(String(text).charAt(m.index + low.length)));
}

/** Is the word at `i` (of length `n`) in `text` used as a name? */
export function usedAsName(text, i, n, data = []) {
  const word = text.slice(i, i + n);
  if (word === word.toLowerCase()) return false;
  if (word === word.toUpperCase() && n > 1) return true;
  const lineStart = text.lastIndexOf("\n", i - 1) + 1;
  const nl = text.indexOf("\n", i);
  const line = text.slice(lineStart, nl < 0 ? text.length : nl);
  const before = text.slice(lineStart, i);
  const after = text.slice(i + n, nl < 0 ? text.length : nl);
  // The same words open a name the engine's data holds ("Boost Health Drink").
  const next = (after.match(/^[\s*_]+([\p{L}\p{N}][\p{L}\p{N}'’-]*)/u) || [])[1] || "";
  if (next && data.some((d) => d.startsWith(`${word} ${next}`.toLowerCase()))) return true;
  // A table cell of its own.
  if (/^\s*\|/.test(line) && /\|\s*[*_`]*$/.test(before) && /^[*_`]*\s*\|/.test(after)) return true;

  // What is left of the line before it, without list marks and markup.
  const lead = before.replace(/^\s*(?:#{1,6}\s*)?(?:>\s*)?(?:[-*•+]\s+|\d+[.)]\s*)?/, "").replace(/[*_`"“‘(\[]+/g, "").trim();
  const opens = !lead || /[.!?:]["”’)]?$/.test(lead) || /(?:—|–|\|)$/.test(lead);
  const tail = after.replace(/^[*_`]+/, "");
  if (!opens) {
    // "How to Boost Your Child's Growth": a title in capitals, the word after "to".
    const title = /^\s*#{1,6}\s/.test(line) || /^\s*\*\*[^*]+\*\*:?\s*$/.test(line);
    return !(title && /\b(?:to|can|could|will|that|help|helps|may|ways?)$/i.test(lead) && /^\s+\p{L}/u.test(tail));
  }
  // It opens the line or sentence: what follows decides.
  if (/^\s*$/.test(tail) || /^\s*(?:[:|)\]]|[—–]|['’]s\b|[®™])/u.test(tail)) return true;
  if (/^\s*(?:[,/&+])\s*[*_]*\p{Lu}/u.test(tail)) return true;
  if (/^\s+\d/.test(tail) || /^\s*\(/.test(tail)) return true;
  return SUBJECT_VERB.test(next) && !(/^(?:and|or)$/i.test(next) && !/^[\s*_]+(?:and|or)\s+[*_]*\p{Lu}/iu.test(tail.replace(/^[\s*_]*/, " ")));
}

/** Every place `name` is written as a name: [{ index, length }]. */
export function nameHits(text, name, data = []) {
  const t = String(text || ""), nm = String(name || "");
  if (!nm) return [];
  const upper = /[A-Z]/.test(nm), check = couldBeWord(nm, t);
  const out = [];
  for (const m of t.matchAll(wordRe(nm, "gi"))) {
    if (upper && m[0] === m[0].toLowerCase()) continue;
    if (check && !usedAsName(t, m.index, m[0].length, data)) continue;
    out.push({ index: m.index, length: m[0].length });
  }
  return out;
}
