/*
 * productMentions.js — which PRODUCTS an answer mentioned, next to which
 * brands (1.1.0). Two places hold them: the full names the detector found
 * beside each brand (brandMentions[].names: "ASICS Gel-Kayano 32") and the
 * answer's product cards. A product both written and shown in a card is one
 * row. Names only: a brand that is its own product ("Kommo") stays a brand.
 */
import { sameBrand } from "./funnel-omitted.js";

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fold = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const word = (s, flags = "giu") => new RegExp(`(?<![\\p{L}\\p{N}])${esc(s)}(?![\\p{L}\\p{N}])`, flags);
// A card that is a heading of the answer ("My top 5 recommendations",
// "HubSpot vs Pipedrive: Quick comparison"), not a product.
const HEADING_RE = /\bvs\.?\b|\?\s*$|^(?:my |the )?(?:top|best)\b|\b(?:features|recommendations?|comparison|rates)\b/i;

const AUDIENCE_RE = /(^|\s)(?:Men|Women|Mens|Womens|Men['’]s|Women['’]s|Unisex|Kids)\s+/g;
const KIND_TAIL_RE = /\s+(?:Running(?:\s+Shoes?)?|Shoes?|Face Serum|Serum)$/i;
// A words-after-the-brand reading that names no product ("Berger Paints Equivalent").
const LABEL_TAIL_RE = /\s(?:Equivalent|Calculator|Experience|Listing|Store|Website|Alternative|Sportswear)$/i;

/** Text without citation marks, as the positions count it. */
const plain = (rec) => String((rec && rec.answerText) || "").replace(/\[\[cite:[^\]]*\]\]/g, "").replace(/\*\*/g, "");

/**
 * @returns {{rows: object[], byBrand: {brand: string, isYou: boolean, products: object[]}[], written: number, cardOnly: number}}
 * rows: written products by first appearance, then those only shown in a card.
 */
export function mentionedProducts(rec, { own } = {}) {
  const text = plain(rec);
  const rows = [];
  const add = (name, brand, count) => {
    const key = fold(name);
    if (!key || key === fold(brand)) return;
    if (rows.some((r) => r.key === key)) return;
    const model = fold(name).startsWith(fold(brand) + " ") ? name.slice(brand.length).trim() : name;
    let m = word(name).exec(text);
    // The model on its own counts only when it is one ("Gel-Kayano 32"), as the detector counts it.
    if (!m && (/\d/.test(model) || /\s/.test(model))) m = word(model).exec(text);
    rows.push({ key, name, brand, model, count: m ? count || 1 : 0, firstIndex: m ? m.index : null, card: null });
  };
  for (const b of (rec && rec.brandMentions) || []) {
    for (const n of (Array.isArray(b && b.names) ? b.names : [])) {
      if (!n || !n.name) continue;
      // Who it's cut for and what kind of thing it is are not the name: "Hoka
      // Men's Arahi 8", "ASICS Gel-Kayano 32 Running Shoes"; "Men" alone is none.
      const name = String(n.name).trim().replace(AUDIENCE_RE, "$1").replace(KIND_TAIL_RE, "").trim();
      if (!name || /^(?:men|women|kids|unisex)(?:['’]?s)?$/i.test(name) || LABEL_TAIL_RE.test(name)) continue;
      add(name, String(b.brand || ""), n.count);
    }
  }
  // "Havells Efficiencia" found only inside "Havells Efficiencia Neo" is that product.
  for (let i = rows.length - 1; i >= 0; i--) {
    const s = rows[i];
    const longer = rows.filter((r) => r !== s && r.key.startsWith(s.key + " "));
    if (!longer.length) continue;
    let left = [...text.matchAll(word(s.name))].length;
    for (const l of longer) left -= [...text.matchAll(word(l.name))].length;
    if (left <= 0) rows.splice(i, 1);
  }
  const cards = ((rec && rec.products) || []).map((p, i) => ({ p, n: i + 1 })).filter((c) => c.p && String(c.p.name || "").trim());
  const brands = ((rec && rec.brandMentions) || []).map((b) => String((b && b.brand) || "")).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const { p, n } of cards) {
    const name = String(p.name).trim();
    const maker = brands.find((b) => fold(name).startsWith(fold(b) + " ")) || brands.find((b) => word(b, "iu").test(name)) || p.brand || "";
    if (HEADING_RE.test(name) && !p.price) continue;
    const key = fold(name.replace(AUDIENCE_RE, "$1").replace(KIND_TAIL_RE, ""));
    const info = { n, title: name, price: p.price || "", rating: p.rating ?? null };
    const hit = rows.filter((r) => key === r.key || key.startsWith(r.key + " ") || r.key.startsWith(key + " ") || ` ${key} `.includes(` ${r.key} `))
      .sort((a, b) => b.key.length - a.key.length)[0];
    if (hit) { if (!hit.card) hit.card = info; hit.cards = (hit.cards || 0) + 1; continue; }
    if (key === fold(maker)) continue;
    const at = word(name).exec(text);
    rows.push({ key, name, brand: maker, model: name, count: at ? [...text.matchAll(word(name))].length : 0, firstIndex: at ? at.index : null, card: info, cards: 1 });
  }
  // "Adrenaline GTS 25" beside "Brooks Adrenaline GTS 25": the same product, its maker left out.
  for (let i = rows.length - 1; i >= 0; i--) {
    const s = rows[i];
    const full = rows.find((r) => r !== s && r.key.endsWith(" " + s.key));
    if (!full) continue;
    // Its mentions are already among the full name's when the maker's count read the bare model too.
    full.count = Math.max(full.count, s.count);
    if (full.firstIndex == null || (s.firstIndex != null && s.firstIndex < full.firstIndex)) full.firstIndex = s.firstIndex;
    if (!full.card && s.card) full.card = s.card;
    rows.splice(i, 1);
  }
  rows.sort((a, b) => (a.firstIndex ?? Infinity) - (b.firstIndex ?? Infinity) || ((a.card ? a.card.n : 999) - (b.card ? b.card.n : 999)));
  let pos = 0;
  for (const r of rows) {
    r.position = r.firstIndex == null ? 0 : ++pos;
    r.cardOnly = r.firstIndex == null && !!r.card;
    r.isYou = !!own && !!r.brand && sameBrand(own.name, r.brand);
  }
  // Neither in the text nor in a card: a name the detector built that can't be shown in the answer.
  const kept = rows.filter((r) => r.firstIndex != null || r.card);
  const byBrand = [];
  for (const r of kept) {
    const k = r.brand || "";
    let g = byBrand.find((x) => fold(x.brand) === fold(k));
    if (!g) byBrand.push((g = { brand: k, isYou: r.isYou, products: [] }));
    g.products.push(r);
  }
  return { rows: kept, byBrand, written: kept.filter((r) => r.firstIndex != null).length, cardOnly: kept.filter((r) => r.cardOnly).length };
}
