/*
 * aioStream.js — Google AI Overviews (the box on an ordinary results page),
 * 1.0.8. Probe of 28 Nov 2026 (live-harness/audit/aio/FINDINGS.md): the box
 * arrives either inside the /search document itself or, later, in
 * GET /async/folsrch (text/plain, HTML inside). Either way it is one
 * <div data-scope-id="turn" data-aioc=…> holding the answer and its source
 * panel, the same markup family as AI Mode, so AI Mode's readers are reused
 * on that block only (read over the whole page they took in the results).
 * Unlike AI Mode the box links its sources' real addresses.
 */
import { islands, readIslands, productsFromHtml, merchantsIn, answerOf, tidy, decodeEntities, isExternal, markChips, restoreMarks } from "./aiModeStream.js";

/** The overview's own block, or null when the page shows none. */
export function aioBlock(html) {
  const h = String(html || "");
  const open = /<div\b[^>]*\bdata-scope-id="turn"[^>]*>/g;
  let m;
  while ((m = open.exec(h))) {
    // AI Overviews mark the turn with data-aioc; skip any other turn block.
    if (!/data-aioc=/.test(m[0]) && !/data-aioc=/.test(h.slice(m.index, m.index + 600))) continue;
    let depth = 1;
    const tag = /<(\/?)div\b[^>]*>/g;
    tag.lastIndex = m.index + m[0].length;
    let t;
    while (depth && (t = tag.exec(h))) depth += t[1] ? -1 : 1;
    return h.slice(m.index, depth ? h.length : tag.lastIndex);
  }
  return null;
}

/** The whole element whose opening tag matches `attr`, by counting its tag. */
export function elementWith(html, attr) {
  const h = String(html || "");
  const open = new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*${attr.source}[^>]*>`, "i");
  const m = h.match(open);
  if (!m) return null;
  const name = m[1].toLowerCase();
  const tag = new RegExp(`<(\\/?)${name}\\b[^>]*>`, "gi");
  tag.lastIndex = m.index + m[0].length;
  let depth = 1, t;
  while (depth && (t = tag.exec(h))) depth += t[1] ? -1 : (/\/>$/.test(t[0]) ? 0 : 1);
  return h.slice(m.index, depth ? h.length : tag.lastIndex);
}

/** The nearest <tag> before `at` that is still open there, or -1. */
function openBefore(h, tag, at) {
  let i = at;
  while ((i = h.lastIndexOf(`<${tag}`, i - 1)) >= 0) {
    if (!/[\s>]/.test(h.charAt(i + tag.length + 1))) continue;
    const opens = (h.slice(i, at).match(new RegExp(`<${tag}[\\s>]`, "g")) || []).length;
    const closes = (h.slice(i, at).match(new RegExp(`</${tag}>`, "g")) || []).length;
    if (opens > closes) return i;
    if (at - i > 200000) break;
  }
  return -1;
}

/** Where the source panel's list starts in `html`, or -1. */
export function panelStart(html) {
  const h = String(html || "");
  const strip = (s) => decodeEntities(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  // The cards linked only through Google's /goto (live, 29 Nov 2026,
  // 1.0.10): each list item opens a data-src-id card.
  const card = h.search(/<li\b[^>]*>\s*<div\b[^>]*\bdata-src-id=/);
  if (card > 0) {
    const ul = h.lastIndexOf("<ul", card);
    return ul >= 0 && card - ul < 600 ? ul : card;
  }
  for (const m of h.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
    const aria = (m[0].match(/\baria-label="([^"]{12,})"/) || [])[1];
    const href = (m[0].match(/\bhref="([^"]+)"/) || [])[1];
    if (!aria || !href || !isExternal(decodeEntities(href))) continue;
    // A chip at the end of an answer's list item ("Match lugs to your
    // paths: … wet days. Ridgeway Sports") follows that item's
    // words; a panel card's link opens its item. Taken for the panel, it
    // cut the answer at "its last heading" (1.4.1).
    const li = openBefore(h, "li", m.index);
    if (li >= 0 && strip(h.slice(li, m.index).replace(/^<li\b[^>]*>/, "")).length > 60) continue;
    const title = decodeEntities(aria).replace(/\s+/g, " ").trim();
    // The card's link is an empty overlay; its title follows as text.
    const near = strip(m[1] + " " + h.slice(m.index + m[0].length, m.index + m[0].length + 4000));
    if (!near.includes(title.slice(0, 40))) continue;
    // The list it is in, when it is in one still open there; not a list the
    // answer closed before it (the tips above the panel, 1.4.1).
    const ul = openBefore(h, "ul", m.index);
    return ul >= 0 ? ul : m.index;
  }
  return -1;
}

/** "Can't generate an AI overview right now", and the like. */
export const AIO_UNAVAILABLE_RE = /(?:can.t generate an AI overview|AI overview is not available|An AI Overview is not available for this search)/i;

const stripMarks = (t) => String(t || "").replace(/\[\[cite:[^\]]*\]\]/g, "").trim();

/** The question: q= of the address (the async call carries it too). */
function promptFrom(url, html) {
  try { const q = new URL(url, "https://www.google.com").searchParams.get("q"); if (q && q.trim()) return q.trim(); } catch (_) { /* no URL */ }
  const t = String(html || "").match(/<title>([^<]*?)(?: - Google Search)?<\/title>/);
  return t ? decodeEntities(t[1]).trim() : "";
}

/** The box's links to other sites: { url, title } once per address. */
function boxLinks(block) {
  const out = new Map();
  for (const m of block.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = decodeEntities(m[1]);
    if (!isExternal(url)) continue;
    const aria = (m[0].match(/aria-label="([^"]*)"/) || [])[1];
    const text = decodeEntities(m[2].replace(/<style[\s\S]*?<\/style>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    // A panel card's link names the card in aria-label (its text adds the
    // site's name); a chip's names only the site.
    const title = (aria && aria.length >= 12 ? decodeEntities(aria) : "") || text || (aria ? decodeEntities(aria) : "");
    const key = url.replace(/#.*$/, "");
    const prev = out.get(key);
    if (!prev || title.length > prev.title.length) out.set(key, { url: key, title });
  }
  return [...out.values()];
}

export function readAio(raw, url = "") {
  const html = String(raw || "");
  const prompt = promptFrom(url, html);
  const found = aioBlock(html);
  // 1.1.9: a box with no answer part (data-subtree="aimc") holds no overview,
  // whatever else Google put in it (ads, product carousels): read whole, it
  // was saved as one.
  const block = found && /\bdata-subtree="aimc"/.test(found) ? found : null;
  const asyncCall = /\/async\/folsrch\b/.test(url);
  if (!block) {
    return { present: false, unavailable: AIO_UNAVAILABLE_RE.test(html), prompt, answerText: "", sources: [], pills: [], products: [], places: [], refine: [], merchants: [], islandCount: 0, islandErrors: 0, transport: asyncCall ? "folsrch" : "document" };
  }
  const { islands: list, errors } = islands(block);
  const isl = readIslands(list);
  for (const p of productsFromHtml(block)) if (!isl.products.some((x) => x.name === p.name)) isl.products.push(p);
  // The answer is the box's data-subtree="aimc" part; after it comes the
  // source panel (cards with titles and snippets), which is not the answer.
  // Citation chips are buttons ("Zapier (+2) – related results") and were
  // read as words of the sentence they follow (live test, 28 Nov 2026).
  // Each citation chip becomes one placeholder per page it stands for (the
  // chip's own label goes with it), put back as [[cite:URL]] at the end.
  const chipped = markChips(block, isl.chips);
  let region = (elementWith(chipped.html, /\bdata-subtree="aimc"/) || "").replace(/<button\b[\s\S]*?<\/button>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  // The panel sits inside the same part: a list whose items are links to
  // other sites carrying the card's title (aria-label="Best CRM for Small
  // Businesses | Zoho CRM"). The answer ends where that list starts.
  // A card's link repeats its title as its text; a chip's link is empty
  // (<a aria-label="Henstooth Homestead" …></a>), an answer's names a site.
  const panel = panelStart(region);
  if (panel > 0) region = region.slice(0, panel);
  let { text, refine } = answerOf(region, prompt);
  // The box's own label and footer are not the answer.
  text = text.replace(/^\s*(?:#+\s*)?AI Overview\s*\n/, "");
  // Ads shown with the overview start at their label (1.1.9).
  const foot = text.search(/AI responses may include mistakes|Dive deeper in AI Mode|Show more\s*$|^\s*(?:Sponsored(?: results| products)?|Ads)\s*$/m);
  if (foot >= 0) text = text.slice(0, foot);
  // Cards inside the answer (live, 28 Nov 2026): a map card ("Google" /
  // "Geetha Dental Clinic" / "OMKARA, 8, 1, Ganesh Mandir Rd, …, Karnataka
  // 560004") is a place, not prose — its address gave five "brands"; a
  // video card ("YouTube · Lowe's Home Improvement", "· 1 year ago") and the
  // "0 files" tail are the page's.
  const places = [];
  const lines = tidy(text, isl.products).replace(/^\s*AI Overview\s*/, "").split("\n");
  const isAddress = (l) => (l.match(/,/g) || []).length >= 2 && /(?:\b\d{5,6}\b|\b[A-Z]{2}\s+\d{5}\b)\s*$/.test(l.trim());
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (isAddress(l)) {
      // The place's name is the line before; "Google" before that is the card's label.
      const name = kept.length && kept[kept.length - 1].trim().length <= 80 ? kept.pop().trim() : null;
      if (kept.length && /^Google$/.test(kept[kept.length - 1].trim())) kept.pop();
      if (name && !/^Google$/.test(name)) places.push({ name, address: l });
      continue;
    }
    if (/^(?:YouTube|TikTok|Instagram|Facebook|Reddit|Vimeo)\s*·/.test(l) || /^·\s*\d+\s+(?:years?|months?|weeks?|days?|hours?|minutes?)\s+ago$/.test(l) || /^\d+ files?$/.test(l) || /^\d+(?::\d+)+$/.test(l)) continue;
    kept.push(lines[i]);
  }
  const answerText = restoreMarks(kept.join("\n"), chipped.urls).trim();
  // An answer part with no words of its own is no overview either (1.1.9).
  if (!stripMarks(answerText)) {
    return { present: false, unavailable: AIO_UNAVAILABLE_RE.test(html), prompt, answerText: "", sources: [], pills: [], products: [], places: [], refine: [], merchants: [], islandCount: 0, islandErrors: 0, transport: asyncCall ? "folsrch" : "document" };
  }
  // Sources: the islands' cards first (they carry snippets), then any link
  // in the box they missed. Shopping links (/search?ibp=oshop) are cards.
  const sources = [...isl.sources];
  for (const l of boxLinks(block)) {
    if (sources.some((s) => s.url.replace(/#.*$/, "") === l.url)) continue;
    sources.push({ url: l.url, title: l.title || null, snippet: null, site: null });
  }
  return {
    present: true, unavailable: false, prompt, answerText, refine, sources, pills: isl.pills, products: isl.products, places, brandSites: isl.brandSites || [],
    merchants: merchantsIn(block), islandCount: list.length, islandErrors: errors, transport: asyncCall ? "folsrch" : "document",
  };
}
