/*
 * aio.js — Google's AI Overview on an ordinary results page (1.0.9).
 *
 * content-iso.js reads the AI Overview block off the page once it has
 * finished writing and sends its HTML. It is the same kind of HTML as AI
 * Mode's answer (lib/aiModeStream.js reads both): the visible text, and JSON
 * data islands with the real source URLs (the page itself links only
 * /goto?url=… redirects). Measured on a live page, "best sneakers for men
 * under 2000" (hl=en, gl=in), 29 Nov 2026; the tests use a synthetic block
 * of the same shape.
 */
import { makeRecord, makeSource } from "../schema.js";
import { detectBrands, vendorFromProductName } from "../lib/brands.js";
import { readAiMode } from "../lib/aiModeStream.js";

export const ADAPTER_VERSION = "aio@0.1.0";
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (_) { return null; } };
const isRoot = (u) => { try { const x = new URL(u); return x.pathname === "/" && !x.search; } catch (_) { return false; } };

/**
 * The block without what isn't the answer: the source cards' list (the
 * first <ul> of data-src-id cards, sources then shopping links) and
 * each citation chip's label ("Reddit · r/SneakersIndia +1").
 */
export function answerHtml(html) {
  let h = String(html || "");
  const card = h.search(/<li\b[^>]*>\s*<div\b[^>]*\bdata-src-id=/);
  if (card > 0) {
    const ul = h.lastIndexOf("<ul", card);
    const cut = ul >= 0 && card - ul < 600 ? ul : card;
    // Keep the islands after it: they carry the sources.
    const tail = (h.slice(cut).match(/<!--[A-Za-z0-9]{5,8}\|[\s\S]*?-->/g) || []).join("");
    h = h.slice(0, cut) + tail;
  }
  return h.replace(/<button\b[^>]*\bdata-icl-uuid=[\s\S]*?<\/button>/g, "");
}

// "Campus Camp Clint (around ₹1,289–₹1,469)": the card's name is before the bracket.
const cardName = (n) => String(n || "").replace(/\s*\((?:around|about|approx\.?|from|under)\b[^)]*\)\s*$/i, "").trim();

export async function adapt({ captureId, raw, capturedAt, pageUrl, url }, options = {}) {
  const page = pageUrl || url || "";
  const r = readAiMode(answerHtml(raw), page);
  const pills = [...new Set(r.pills)];
  // A source card gives the site's root; its pill, on the same site, the page.
  const used = new Set();
  const sources = r.sources.map((s) => {
    let u = s.url;
    if (isRoot(u)) {
      const d = domainOf(u);
      const full = pills.find((p) => !used.has(p) && domainOf(p) === d);
      if (full) u = full;
    }
    used.add(u);
    return makeSource({
      url: u, domain: domainOf(u), title: s.title, snippet: s.snippet,
      outcome: "cited", type: "citation", platformSpecific: { site: s.site || null, inline: pills.includes(u) },
    });
  });
  const covered = new Set(sources.map((s) => s.domain));
  for (const u of pills) if (!used.has(u) && !(isRoot(u) && covered.has(domainOf(u)))) sources.push(makeSource({ url: u, domain: domainOf(u), outcome: "cited", type: "citation", platformSpecific: { inline: true } }));

  const byName = new Map();
  for (const p of r.products) {
    const name = cardName(p.name);
    if (!name) continue;
    const had = byName.get(name);
    byName.set(name, had ? { ...had, price: had.price || p.price, rating: had.rating ?? p.rating, image: had.image || p.image } : { ...p, name });
  }
  const products = [...byName.values()].map((p) => ({ name: p.name, price: p.price, rating: p.rating, brand: vendorFromProductName(p.name) || null, ...(p.image ? { images: [p.image] } : {}) }));

  const text = String(r.answerText || "").replace(/^AI Overview\s*\n/, "").trim();
  const cardText = products.map((p) => p.name).join("\n");
  const brandRes = detectBrands(text, `${text}\n${cardText}`, { sources, tracked: options.tracked, prompt: r.prompt });
  const brandMentions = (brandRes && brandRes.brands) || [];
  const low = text.toLowerCase();
  for (const b of [...new Set(products.map((p) => p.brand).filter(Boolean))]) {
    if (brandMentions.some((m) => m.brand && m.brand.toLowerCase() === b.toLowerCase())) continue;
    const re = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    const count = (text.match(re) || []).length;
    if (count) brandMentions.push({ brand: b, count, firstIndex: low.indexOf(b.toLowerCase()), via: "product-card" });
  }
  if (!text) return null;
  return makeRecord({
    captureId,
    platform: "aio",
    model: null,
    capturedAt: capturedAt || Date.now(),
    pageUrl: page || "https://www.google.com/search",
    userPrompt: r.prompt,
    answerText: text,
    answerChars: text.length,
    searched: sources.length > 0,
    sources,
    products,
    images: products.filter((p) => p.images).map((p) => ({ url: p.images[0], title: p.name, price: p.price || null })),
    fanout: { search: [], shopping: [], image: [] },
    brandMentions,
    entities: (brandRes && brandRes.entities) || [],
    platformSpecific: {
      adapterVersion: ADAPTER_VERSION,
      transport: "serp-dom",
      islandCount: r.islandCount,
      islandErrors: r.islandErrors,
      gotoLinks: r.gotoLinks,
    },
  });
}
