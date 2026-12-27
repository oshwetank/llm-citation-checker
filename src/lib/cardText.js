/*
 * cardText.js — a product card's facts, read off the answer's own words
 * (1.4.1). Google writes each card into the text it sends, but the cards the
 * adapters build came without them: AI Overviews' cards had no rating or
 * stores although the line read "**Trelli Terra 14**: ₹7,999.00 · Trelli &
 * more · 4.7 · (1.2K)", and AI Mode's had no price or stores under "Kestrel
 * Men's Challenger ATR 7⏎₹16,499.00⏎Mainline Market & more" (owner's
 * audit, 27 Dec 2026). Only what a card lacks is filled in.
 */
import { wordRe } from "./textMatch.js";

const PRICE = String.raw`(?:[₹$€£¥]|Rs\.?\s?|INR\s?)\s?[\d,]+(?:\.\d+)?`;

const key = (s) => String(s || "").toLowerCase()
  .replace(/\b(?:men|women|mens|womens|unisex|kids)(?:['’]s)?\b/g, " ")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** "1.2K" -> 1200, "(976)" -> 976. */
export function countOf(s) {
  const m = /^\(?\s*([\d.,]+)\s*([KkMm])?\s*\)?$/.exec(String(s || "").trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * (m[2] ? (/k/i.test(m[2]) ? 1e3 : 1e6) : 1));
}

/** "Mainline Market& more" -> "Mainline Market & more". */
export function spaceAndMore(text) {
  return String(text || "").replace(/(?<=[\p{L}\p{N}.)])&[ \t]*(more|others)\b/gu, " & $1");
}

/** The card's title names this product: every word of the name, in order. */
function names(line, k) {
  const l = key(line);
  if (!l || l.length > k.length + 60) return false;
  return (" " + l + " ").includes(" " + k + " ") || new RegExp(`(?:^| )${k.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(" (?:\\S+ ){0,2}")}(?: |$)`, "u").test(l);
}

/** A card's line in the text: { price, stores, rating, reviews } or null. */
export function cardFacts(text, name) {
  const k = key(name);
  if (!k) return null;
  const lines = String(text || "").replace(/\[\[cite:[^\]]*\]\]/g, "").split("\n");
  const priceRe = new RegExp(`^(${PRICE})(?:\\s*\\([^)]*\\))?`, "u");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\*\*/g, "").trim();
    if (/^\|/.test(line)) continue;
    // "Name: ₹7,999.00 · Trelli & more · 4.7 · (1.2K)", all on one line; a
    // second currency may follow the price ("₹13,126.25(€132.23)").
    const one = new RegExp(`^(.{2,140}?)\\s*[:·]\\s*(${PRICE})(?:\\s*\\([^)]*\\))?\\s*(?:·\\s*([^·\\n]{2,60}?)\\s*)?(?:·\\s*(\\d(?:\\.\\d)?)\\s*)?(?:·\\s*(\\([\\d.,]+[KkMm]?\\)))?\\s*$`, "u").exec(line);
    if (one && names(one[1], k)) return { price: one[2].replace(/\s+/g, ""), stores: one[3] ? spaceAndMore(one[3]).trim() : null, rating: one[4] ? Number(one[4]) : null, reviews: one[5] ? countOf(one[5]) : null };
    // "Kestrel Men's Cascade 7⏎₹16,499.00⏎Mainline Market & more",
    // or the price, an old price and the stores on one line ("₹17,774.00
    // ₹19,551 deals.example & more").
    const next = (lines[i + 1] || "").trim();
    const pm = priceRe.exec(next);
    if (!pm || !names(line, k) || /^[-*#]/.test(line)) continue;
    const out = { price: pm[1].replace(/\s+/g, ""), stores: null, rating: null, reviews: null };
    let rest = next.slice(pm[0].length).replace(new RegExp(`^(?:\\s*${PRICE})+`, "u"), "").replace(/^\s*·\s*/, "").trim();
    let at = i + 2;
    if (!rest) { const l2 = (lines[at] || "").trim(); if (l2 && l2.length <= 60 && !/^[-*#|]/.test(l2) && !/^\d/.test(l2)) { rest = l2; at++; } }
    if (rest && rest.length <= 60) out.stores = spaceAndMore(rest);
    const rate = /^(\d(?:\.\d)?)\s*(?:·\s*)?(\([\d.,]+[KkMm]?\))?$/.exec((lines[at] || "").trim());
    if (rate) { out.rating = Number(rate[1]); out.reviews = rate[2] ? countOf(rate[2]) : null; }
    return out;
  }
  return null;
}

/** The cards with what the text says of each filled in where they had nothing. */
export function fillCardsFromText(products, text) {
  return (products || []).map((p) => {
    const f = cardFacts(text, p && p.name);
    if (!f) return p;
    return {
      ...p,
      price: p.price || f.price || null,
      rating: p.rating ?? f.rating ?? null,
      ...(p.reviews == null && f.reviews != null ? { reviews: f.reviews } : {}),
      ...(!p.merchant && f.stores ? { merchant: f.stores } : {}),
    };
  });
}

/**
 * Mentions counted in the answer alone (1.4.1). The adapters give the
 * detector the answer plus every card's name, so a card can name a maker
 * the text doesn't, and each card counted its maker once more: AI Mode's
 * Kestrel ×4 for 3 in the text, the same for every brand with a card. A brand
 * only a card names keeps the count the detector gave it.
 */
export function countInAnswer(mentions, text) {
  const plain = String(text || "").replace(/\[\[cite:[^\]]*\]\]/g, "");
  return (mentions || []).map((m) => {
    if (!m || !m.brand || !(m.count > 0)) return m;
    // Any case ("Kestrel", "Kestrel"), but not the word in lower case ("noise
    // cancellation" for Noise) unless the brand writes itself so ("zento").
    const lower = m.brand === m.brand.toLowerCase();
    const n = [...plain.matchAll(wordRe(m.brand, "giu"))].filter((x) => lower || x[0] !== x[0].toLowerCase()).length;
    return n > 0 && n !== m.count ? { ...m, count: n } : m;
  });
}
