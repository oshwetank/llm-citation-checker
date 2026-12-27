/*
 * aio.js — Google AI Overviews, engine 6 (1.0.8, not yet offered in the app:
 * the engine picker waits for the owner's approval of its mockup).
 *
 * The capture is the overview box's HTML as the results page built it
 * (<div data-scope-id="turn" data-aioc>…), or a raw /search document or
 * /async/folsrch payload holding it; lib/aioStream.js reads either. A page
 * with no overview is a record too: "no overview shown" is the finding.
 */
import { makeRecord, makeSource } from "../schema.js";
import { fillCardsFromText, spaceAndMore, countInAnswer } from "../lib/cardText.js";
import { detectBrands, vendorFromProductName } from "../lib/brands.js";
import { readAio } from "../lib/aioStream.js";
import { stripCiteMarkers } from "../lib/deep.js";

export const ADAPTER_VERSION = "aio@0.1.0";
/** A card's "name: price · shop · rating" line, kept to its name. */
export const cardTrailersOff = (t) => String(t || "").replace(/^(\s*\*\*[^*\n]{2,120}\*\*):[^\n]*(?:[₹$€£¥]|\d\.\d)[^\n]*$/gm, "$1");
/**
 * Shops the answer's cards are listed at ("**Nike Pegasus 41**: ₹10,205 · SCS
 * Sports · 4.6"). Bold in the prose ("on **Tata CLiQ Fashion**") they were
 * counted as brands (3 Dec 2026). A shop that also makes one of the cards'
 * products (Dot & Key), or that the user tracks, stays.
 */
export function withoutShops(brands, text, products = [], tracked = []) {
  const key = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const shops = new Set();
  for (const m of String(text || "").matchAll(/^\s*\*\*[^*\n]{2,160}\*\*:[^\n]*[₹$€£¥][^\n]*$/gm)) {
    for (const bit of m[0].split("·").slice(1)) {
      const s = key(bit.replace(/&\s*more\s*$/i, ""));
      if (s.length >= 3 && /\p{L}/u.test(s)) shops.add(s);
    }
  }
  if (!shops.size) return brands;
  const keep = (tracked || []).map((t) => key(t && t.name ? t.name : t)).filter(Boolean);
  return brands.filter((b) => {
    const k = key(b.brand);
    return !shops.has(k) || keep.includes(k) || products.some((p) => key(p.name).startsWith(k));
  });
}
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (_) { return null; } };
const isRoot = (u) => { try { const x = new URL(u); return x.pathname === "/" && !x.search; } catch (_) { return false; } };
const cardName = (n) => String(n || "").replace(/\s*\((?:around|about|approx\.?|from|under)\b[^)]*\)\s*$/i, "").trim();

export async function adapt({ captureId, raw, capturedAt, pageUrl, url }, options = {}) {
  const r = readAio(raw, url || pageUrl || "");
  const pills = new Set(r.pills);
  // A source card read from an island (1.0.10: the page links only /goto
  // redirects) gives the site's root; the citation pill on the same site
  // gives the page itself.
  const used = new Set();
  const sources = r.sources.map((s) => {
    let u = s.url;
    if (isRoot(u)) {
      const full = [...pills].find((p) => !used.has(p) && !isRoot(p) && domainOf(p) === domainOf(u));
      if (full) u = full;
    }
    used.add(u);
    return makeSource({
      url: u, domain: domainOf(u), title: s.title, snippet: s.snippet,
      outcome: "cited", type: "citation", platformSpecific: { site: s.site || null, inline: pills.has(u) },
    });
  });
  // A page a chip cites that the box lists nowhere else still counts.
  for (const u of pills) if (!(isRoot(u) && sources.some((s) => domainOf(s.url) === domainOf(u))) && !sources.some((s) => s.url.replace(/#.*$/, "") === u.replace(/#.*$/, ""))) sources.push(makeSource({ url: u, domain: domainOf(u), outcome: "cited", type: "citation", platformSpecific: { inline: true } }));
  // The same card twice, once named "Campus Camp Clint (around ₹1,289–₹1,469)".
  const byName = new Map();
  for (const p of r.products) {
    const name = cardName(p.name);
    if (!name) continue;
    const had = byName.get(name);
    byName.set(name, had ? { ...had, price: had.price || p.price, rating: had.rating ?? p.rating, image: had.image || p.image } : { ...p, name });
  }
  const products = fillCardsFromText([...byName.values()].map((p) => ({ name: p.name, price: p.price, rating: p.rating, brand: vendorFromProductName(p.name) || null, ...(p.image ? { images: [p.image] } : {}) })), r.answerText || "");
  // The stored text keeps [[cite:URL]] after each cited sentence; everything
  // that reads the words (brands, counts, length) reads it without them.
  const marked = spaceAndMore(r.answerText || "");
  const text = stripCiteMarkers(marked);
  const cardText = products.map((p) => p.name).join("\n");
  const places = (r.places || []).map((p) => ({ name: p.name, address: p.address || null }));
  // A product card's line ("**Saucony Guide 19**: ₹30,537.00 · amazon.in ·
  // 4.4") names the shop it's listed at: not a brand of the answer.
  const forBrands = cardTrailersOff(text);
  const brandRes = text ? detectBrands(forBrands, `${forBrands}\n${cardText}`, { sources, tracked: options.tracked, prompt: r.prompt, products, places }) : { brands: [], entities: [] };
  const brandMentions = countInAnswer(withoutShops((brandRes && brandRes.brands) || [], text, products, options.tracked), forBrands);
  const low = text.toLowerCase();
  // "Gel-Kayano 33" beside the card "ASICS Gel-Kayano 33": a model, not a maker.
  const model = (b) => products.some((p) => p.brand !== b && String(p.name).toLowerCase().includes(` ${b.toLowerCase()} `.trimEnd()));
  for (const b of [...new Set(products.map((p) => p.brand).filter((b) => b && !model(b)))]) {
    if (brandMentions.some((m) => m.brand && m.brand.toLowerCase() === b.toLowerCase())) continue;
    const re = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    const count = (text.match(re) || []).length;
    if (count) brandMentions.push({ brand: b, count, firstIndex: low.indexOf(b.toLowerCase()), via: "product-card" });
  }
  return makeRecord({
    captureId,
    platform: "aio",
    model: null,
    capturedAt: capturedAt || Date.now(),
    pageUrl: pageUrl || (r.prompt ? `https://www.google.com/search?q=${encodeURIComponent(r.prompt)}` : "https://www.google.com/search"),
    userPrompt: r.prompt,
    answerText: marked,
    answerChars: text.length,
    searched: sources.length > 0,
    sources,
    products,
    places,
    images: r.products.filter((p) => p.image).map((p) => ({ url: p.image, title: p.name, price: p.price || null })),
    fanout: { search: [], shopping: [], image: [] },
    brandMentions,
    entities: (brandRes && brandRes.entities) || [],
    platformSpecific: {
      adapterVersion: ADAPTER_VERSION,
      transport: r.transport,
      origin: /data-cito-origin="own"/.test(String(raw)) ? "own" : undefined,
      overview: r.present ? "shown" : r.unavailable ? "unavailable" : "none",
      islands: r.islandCount,
      islandErrors: r.islandErrors,
      citeMarks: (marked.match(/\[\[cite:/g) || []).length || undefined,
      merchants: r.merchants.length ? r.merchants : undefined,
      brandSites: (r.brandSites || []).length ? r.brandSites : undefined,
      fanoutNote: "fanout: AI Overviews don't show the searches they run.",
    },
  });
}
