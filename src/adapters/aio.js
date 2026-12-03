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
import { detectBrands, vendorFromProductName } from "../lib/brands.js";
import { readAio } from "../lib/aioStream.js";

export const ADAPTER_VERSION = "aio@0.1.0";
/** A card's "name: price · shop · rating" line, kept to its name. */
export const cardTrailersOff = (t) => String(t || "").replace(/^(\s*\*\*[^*\n]{2,120}\*\*):[^\n]*(?:[₹$€£¥]|\d\.\d)[^\n]*$/gm, "$1");
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (_) { return null; } };

export async function adapt({ captureId, raw, capturedAt, pageUrl, url }, options = {}) {
  const r = readAio(raw, url || pageUrl || "");
  const pills = new Set(r.pills);
  const sources = r.sources.map((s) => makeSource({
    url: s.url, domain: domainOf(s.url), title: s.title, snippet: s.snippet,
    outcome: "cited", type: "citation", platformSpecific: { site: s.site || null, inline: pills.has(s.url) },
  }));
  const products = r.products.map((p) => ({ name: p.name, price: p.price, rating: p.rating, brand: vendorFromProductName(p.name) || null, ...(p.image ? { images: [p.image] } : {}) }));
  const text = r.answerText || "";
  const cardText = products.map((p) => p.name).join("\n");
  const places = (r.places || []).map((p) => ({ name: p.name, address: p.address || null }));
  // A product card's line ("**Saucony Guide 19**: ₹30,537.00 · amazon.in ·
  // 4.4") names the shop it's listed at: not a brand of the answer.
  const forBrands = cardTrailersOff(text);
  const brandRes = text ? detectBrands(forBrands, `${forBrands}\n${cardText}`, { sources, tracked: options.tracked, prompt: r.prompt, products, places }) : { brands: [], entities: [] };
  const brandMentions = (brandRes && brandRes.brands) || [];
  const low = text.toLowerCase();
  for (const b of [...new Set(products.map((p) => p.brand).filter(Boolean))]) {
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
    answerText: text,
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
      overview: r.present ? "shown" : r.unavailable ? "unavailable" : "none",
      islands: r.islandCount,
      islandErrors: r.islandErrors,
      merchants: r.merchants.length ? r.merchants : undefined,
      fanoutNote: "fanout: AI Overviews don't show the searches they run.",
    },
  });
}
