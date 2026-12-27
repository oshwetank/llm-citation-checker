/*
 * aiModeStream.js — reading Google AI Mode's answer (1.0.5, engine 5).
 *
 * AI Mode streams its answer as server-rendered HTML over GET /async/folwr
 * (a follow-up: /async/folif). The visible answer is in the HTML; the real
 * source URLs, titles and snippets, the inline citation pills and the
 * product cards are only in JSON "data islands" inside HTML comments shaped
 * <!--TAG|ids|ids|[json]-->. The TAG changes (seen "TgQPHd" and "Sv6Kpe"),
 * so any 5–8 letter tag is read. Regex only, no DOMParser: the service
 * worker has none. Measured on live payloads (live-harness audit/aimode,
 * 24 Nov 2026); the tests use synthetic payloads of the same shape.
 */
import { linksFromHtml } from "./answerLinks.js";

// Named entities Google writes (1.0.8: "YouTube&middot;Create a Pro Website" reached an answer).
const ENT = { "&quot;": '"', "&#39;": "'", "&apos;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&", "&nbsp;": " ",
  "&middot;": "·", "&bull;": "•", "&ndash;": "–", "&mdash;": "—", "&hellip;": "…",
  "&lsquo;": "‘", "&rsquo;": "’", "&ldquo;": "“", "&rdquo;": "”", "&trade;": "™",
  "&reg;": "®", "&copy;": "©", "&rarr;": "→", "&times;": "×" };
export const decodeEntities = (s) => String(s || "").replace(/&(?:quot|#39|apos|lt|gt|amp|nbsp|middot|bull|ndash|mdash|hellip|lsquo|rsquo|ldquo|rdquo|trade|reg|copy|rarr|times);/g, (m) => ENT[m]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
// Google's own hosts are never a source.
const GOOGLE = /^https?:\/\/([^/]*\.)?(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleapis\.com|youtube-nocookie\.com)(\/|$)/i;
export const isExternal = (u) => typeof u === "string" && /^https?:\/\//.test(u) && !GOOGLE.test(u);
const clean = (u) => String(u).replace(/#:~:text=.*$/, "");

/** Every data island: { tag, json }; unreadable ones are counted, not thrown. */
export function islands(html) {
  const out = [];
  let errors = 0;
  // 3 Dec 2026: two more fields before the JSON, and ids glued to the tag
  // ("TgQPHdBwl7te_1/We76zc|||eO2Zfd|[…]"): any number of fields is read.
  for (const m of String(html || "").matchAll(/<!--([A-Za-z0-9]{5,8})[^|<>]{0,40}(?:\|[^|<>[]*){2,8}\|(\[[\s\S]*?\])-->/g)) {
    if (m[2] === "[]") continue;
    try { out.push({ tag: m[1], json: JSON.parse(decodeEntities(m[2])) }); } catch (_) { errors++; }
  }
  return { islands: out, errors };
}

/** Sources, inline pills and product cards from the islands. */
export function readIslands(list) {
  const sources = new Map(), pills = new Set(), products = new Map(), brandSites = new Map();
  // Chips: chip uuid -> its pages in order. An entry is ["<uuid>", card] with
  // the card [title, snippet, favicon, siteROOT, [site], PAGE url, null, 0,
  // "<card no>", …] (the page URL is at 5, the site root at 3), or a repeat
  // ["<uuid>", ["<card no>"], null, 0, PAGE url, favicon, ""] of a card an
  // earlier chip showed: the number is the card's own (markup id
  // data-suuid="X1OVdc|<uuid>-<no>|"), unique within the answer.
  const chipPages = new Map(), byNo = new Map(), entries = [];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/;
  const walk = (a, depth = 0) => {
    if (!Array.isArray(a) || depth > 40) return;
    // A source card: [title, snippet|null, faviconUrl, siteRoot, [siteName], …url]
    if (typeof a[0] === "string" && a.length >= 6 && typeof a[2] === "string" && /favicon/i.test(a[2]) && Array.isArray(a[4])) {
      const url = a.slice(5).find(isExternal) || (isExternal(a[3]) ? a[3] : null);
      if (url) { const u = clean(url); if (!sources.has(u)) sources.set(u, { url: u, title: a[0], snippet: typeof a[1] === "string" ? a[1] : null, site: (a[4] && a[4][0]) || null }); }
    }
    // A site chip beside a name (1.2.1): [pageTitle, "", "hubspot.com",
    // faviconUrl, "", "<uuid>", …]. Google links the name it follows to that
    // site ("HubSpot" → hubspot.com, "WRITER" → writer.com), so it tells which
    // site is the brand's own. Seen in AI Mode and AI Overviews, 20 Dec 2026.
    if (typeof a[0] === "string" && a[1] === "" && typeof a[2] === "string" && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(a[2]) && typeof a[3] === "string" && /favicon/i.test(a[3]) && typeof a[5] === "string" && UUID.test(a[5])) {
      const d = a[2].toLowerCase();
      if (!brandSites.has(d)) brandSites.set(d, { domain: d, title: a[0] });
    }
    // An inline citation chip entry.
    if (typeof a[0] === "string" && UUID.test(a[0]) && Array.isArray(a[1]) && typeof a[1][0] === "string") {
      const c = a[1];
      if (/^\d+(?:_\d+)?$/.test(c[0])) entries.push({ id: a[0], no: c[0], own: isExternal(a[4]) ? clean(a[4]) : null });
      else if (c.length >= 6 && typeof c[2] === "string" && /favicon/i.test(c[2])) {
        const url = c.slice(5).find(isExternal) || (isExternal(c[3]) ? c[3] : null);
        if (url) {
          const u = clean(url);
          entries.push({ id: a[0], own: u });
          if (typeof c[8] === "string" && !byNo.has(c[8])) byNo.set(c[8], u);
        }
      }
    }
    // The results page's pill is flat (1.0.10): ["<uuid>", null, null, 0, favicon, site, n, url, …]
    if (typeof a[0] === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(a[0]) && a[1] == null && a.length >= 8) {
      const url = a.find((x) => isExternal(x) && !/favicon/i.test(x));
      if (url) pills.add(clean(url));
    }
    // A product card: [1, null, [title, shoppingImage, price, null, rating], …]
    if (a[0] === 1 && Array.isArray(a[2]) && typeof a[2][0] === "string" && typeof a[2][1] === "string" && /shopping\?q=tbn|encrypted-tbn/.test(a[2][1])) {
      if (!products.has(a[2][0])) products.set(a[2][0], { name: a[2][0], image: a[2][1], price: typeof a[2][2] === "string" ? a[2][2] : null, rating: typeof a[2][4] === "number" ? a[2][4] : null, merchants: [] });
    }
    for (const x of a) walk(x, depth + 1);
  };
  for (const i of list) walk(i.json);
  // In the order the page lists them: a card, or a repeat of one by number.
  for (const r of entries) {
    const u = r.own || byNo.get(r.no);
    if (!u) continue;
    pills.add(u);
    if (!chipPages.has(r.id)) chipPages.set(r.id, []);
    if (!chipPages.get(r.id).includes(u)) chipPages.get(r.id).push(u);
  }
  return { sources: [...sources.values()], pills: [...pills], products: [...products.values()], chips: chipPages, brandSites: [...brandSites.values()] };
}

/**
 * Each citation chip (<span data-suuid="nCd0md|<uuid>-|"> … its link and
 * button … </span>) that has pages is replaced, whole, by a placeholder per
 * page (\u0002n\u0003, n an index into `urls`): a placeholder survives the
 * text clean-up as the marker's URL would not, and the chip's label ("Site
 * (+2)") goes with the element. A chip with no external page is left alone.
 */
export function markChips(html, chips) {
  const h = String(html || "");
  const urls = [];
  if (!chips || !chips.size) return { html: h, urls };
  const open = /<span\b[^>]*\bdata-suuid="nCd0md\|([0-9a-f-]+)-\|"[^>]*>/g;
  let out = "", i = 0, m;
  while ((m = open.exec(h))) {
    const pages = chips.get(m[1]);
    if (!pages || !pages.length) continue;
    const tag = /<(\/?)span\b[^>]*>/g;
    tag.lastIndex = m.index + m[0].length;
    let depth = 1, t;
    while (depth && (t = tag.exec(h))) depth += t[1] ? -1 : 1;
    if (depth) continue;
    out += h.slice(i, m.index) + pages.map((u) => { let n = urls.indexOf(u); if (n < 0) n = urls.push(u) - 1; return `\u0002${n}\u0003`; }).join("");
    i = open.lastIndex = tag.lastIndex;
  }
  return { html: out + h.slice(i), urls };
}

/** A page address as the [[cite:…]] marker spells it: no space, bracket or angle. */
export const citeUrl = (u) => String(u).replace(/\s/g, "%20").replace(/\]/g, "%5D").replace(/</g, "%3C").replace(/>/g, "%3E");

/**
 * Placeholders back to [[cite:URL]], then each run of markers tidied: one
 * per page within a run, moved to the end of the sentence when the chip sat
 * before its full stop, and joined to the line before when the markup put it
 * on a line of its own.
 */
export function restoreMarks(text, urls = []) {
  let t = String(text || "").replace(/\u0002(\d+)\u0003/g, (m, n) => (urls[+n] ? `[[cite:${citeUrl(urls[+n])}]]` : ""));
  if (!t.includes("[[cite:")) return t;
  t = t.replace(/(?:\[\[cite:[^\]\s]+\]\])+/g, (run) => [...new Set(run.match(/\[\[cite:[^\]\s]+\]\]/g))].join(""));
  // On a line of its own: after the line before.
  t = t.replace(/[ \t]*\n[ \t]*((?:\[\[cite:[^\]\s]+\]\])+)[ \t]*(?=\n|$)/g, "$1");
  // Before the full stop it belongs after.
  t = t.replace(/((?:\[\[cite:[^\]\s]+\]\])+)([.!?])(?=\s|$)/g, "$2$1");
  // A space left before it.
  t = t.replace(/[ \t]+((?:\[\[cite:[^\]\s]+\]\])+)/g, "$1");
  return t;
}

/**
 * Product cards read from the HTML (live, 24 Nov 2026: the cards' islands
 * changed shape, and the name now sits right inside the link,
 * <a data-pid=… href="/search?ibp=oshop…"><!--…-->Name<!--…--></a>): the
 * name, then the first price and rating after it.
 */
export function productsFromHtml(html) {
  const h = String(html || "");
  const out = new Map();
  // The name is the first text in the link, after any comments (a hidden
  // block with its own text follows it before </a>).
  for (const m of h.matchAll(/<a\b[^>]*\bdata-pid="(\d+)"[^>]*>(?:\s*<!--[\s\S]*?-->)*\s*(?:<span[^>]*>)?\s*([^<]{2,120})/g)) {
    const name = decodeEntities(m[2]).replace(/\s+/g, " ").trim();
    if (!name || name.length > 120 || out.has(name)) continue;
    const after = decodeEntities(h.slice(m.index + m[0].length, m.index + m[0].length + 4000).replace(/<style[\s\S]*?<\/style>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    const price = (after.match(/[₹$€£¥]\s?[\d,]+(?:\.\d+)?/) || [null])[0];
    const rating = after.match(/(?:^|\s)([0-5]\.\d)(?:\s|$)/);
    out.set(name, { name, price, rating: rating ? Number(rating[1]) : null, image: null, merchants: [] });
  }
  return [...out.values()];
}

/** Shops named next to the product cards: ["https://shop.example","Shop"] pairs. */
export function merchantsIn(html) {
  const out = new Set();
  for (const m of decodeEntities(html).matchAll(/\["(https?:\/\/[^"]+)","([^"]{2,40})"\]/g)) if (isExternal(m[1])) out.add(m[2]);
  return [...out];
}

/** The HTML without the <div>s its own styles hide (.x{display:none}). */
export function stripHidden(html) {
  const hidden = new Set();
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    for (const r of m[1].matchAll(/\.([\w-]+)\s*\{[^}]*display\s*:\s*none/g)) hidden.add(r[1]);
  }
  if (!hidden.size) return html;
  let out = "", i = 0;
  const open = /<div\b[^>]*\bclass="([^"]*)"[^>]*>/g;
  for (;;) {
    open.lastIndex = i;
    let m;
    while ((m = open.exec(html)) && !m[1].split(/\s+/).some((c) => hidden.has(c))) { /* next */ }
    if (!m) { out += html.slice(i); break; }
    out += html.slice(i, m.index);
    // Its end: count nested <div>s.
    let depth = 1, j = m.index + m[0].length;
    const tag = /<(\/?)div\b[^>]*>/g;
    tag.lastIndex = j;
    let t;
    while (depth && (t = tag.exec(html))) depth += t[1] ? -1 : 1;
    i = depth ? html.length : tag.lastIndex;
  }
  return out;
}

/**
 * Tables as markdown tables (| a | b | with a --- row under the header), the
 * shape the brand reader knows. Before (live, 28 Nov 2026) the cells ran
 * together ("Best ForKey AdvantageStarting Price"), so a table of five CRMs
 * gave no names at all.
 */
export function tablesToMarkdown(html) {
  return String(html || "").replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (whole, body) => {
    const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) =>
      [...r[1].matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi)].map((c) => c[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().replace(/\|/g, "\\|")));
    let width = Math.max(0, ...rows.map((r) => r.length));
    if (width < 2 || rows.length < 2) return whole;
    // A side-by-side of products writes the row's label in every cell ("Stability
    // Tech 4D…" | "Stability Tech GuideRails…", 3 Dec 2026): each label was a
    // brand. Words every cell of a row opens with become the row's first cell.
    if (rows.length >= 3) {
      const shared = rows.slice(1).map((r) => {
        const cells = r.map((c) => c.split(" "));
        if (cells.length !== width) return 0;
        let n = 0;
        while (cells.every((c) => c.length > n + 1 && c[n] === cells[0][n])) n++;
        return n;
      });
      if (shared.filter(Boolean).length * 2 >= shared.length) {
        rows.forEach((r, i) => {
          const n = i ? shared[i - 1] : 0;
          const label = i ? r[0].split(" ").slice(0, n).join(" ") : "";
          if (n) r.forEach((c, j) => { r[j] = c.split(" ").slice(n).join(" "); });
          r.unshift(label);
        });
        width++;
      }
    }
    const line = (cells) => `| ${Array.from({ length: width }, (_, i) => cells[i] || "").join(" | ")} |`;
    return `\n${line(rows[0])}\n|${" --- |".repeat(width)}\n${rows.slice(1).map(line).join("\n")}\n\n`;
  });
}

/** The answer as light markdown, and the refine questions. */
export function answerOf(html, prompt = "") {
  // Blocks the page hides (a product card's details inside its link, in the
  // newer layout) are not text.
  let h = stripHidden(String(html || "")).replace(/<style[\s\S]*?<\/style>/g, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const refine = [...h.matchAll(/<h4[^>]*data-question-header[^>]*>([^<]+)</g)].map((m) => decodeEntities(m[1]).trim());
  // The prompt heading (h3 data-ignore-copy) and the feedback block (data-snt) by structure first.
  h = h.replace(/<h3[^>]*data-ignore-copy[^>]*>[\s\S]*?<\/h3>/g, "\n\u0001\n");
  const fb = h.search(/<[^>]+data-snt[^>]*>/);
  if (fb > 0) h = h.slice(0, fb);
  // A name Google links to its own site (<a href="https://nimbuspost.com/">
  // NimbusPost</a>, in prose, lists and tables) is a name: bold, so the
  // brand reader sees it. Live test of 28 Nov 2026: Shiprocket, NimbusPost,
  // HubSpot, Pipedrive were all linked and all missed. Google's own links
  // and empty source chips are left alone.
  h = h.replace(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>((?:<span[^>]*>)*)([^<]{2,60})((?:<\/span>)*)<\/a>/g,
    (m, href, pre, name, post) => (/^https?:\/\/(?:[\w-]+\.)*(?:google\.[a-z.]+|gstatic\.com|googleusercontent\.com)\//i.test(href) || !/\p{L}/u.test(name) ? m : `${pre}**${name.trim()}**${post}`));
  // Bold around a name already bolded is not bolded twice ("****X****").
  h = h.replace(/<strong[^>]*>(?!\*\*)([^<]{1,80})<\/strong>/g, "**$1**").replace(/<b>(?!\*\*)([^<]{1,80})<\/b>/g, "**$1**");
  h = tablesToMarkdown(h);
  h = h.replace(/(<a[^>]*data-pid="[^"]*"[^>]*>\s*<span[^>]*>)([^<]{2,80})/g, "$1**$2**");
  // The newer card link holds the name itself.
  h = h.replace(/(<a[^>]*data-pid="[^"]*"[^>]*>)\s*([^<*\s][^<*]{1,79}?)\s*(?=<)/g, "$1**$2**");
  h = h.replace(/<h1[^>]*>Shared<\/h1>/, "");
  // Google's headings are <div role="heading" aria-level="3">: read as plain lines
  // they ran into the paragraph after them (3 Dec 2026). Level 2 is the box's label.
  h = h.replace(/<(div|span)\b[^>]*\brole="heading"[^>]*\baria-level="[3-6]"[^>]*>/gi, "\n### <$1>");
  h = h.replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "\n- ").replace(/<h[1-6][^>]*>/gi, "\n### ");
  let text = decodeEntities(h.replace(/<[^>]+>/g, ""));
  text = text.replace(/Go to product viewer dialog for this item\./g, "").replace(/\[Highlight (?:start|end)\]/g, "")
    .replace(/[ \t]+/g, " ").replace(/^### *$/gm, "").replace(/\n\s*\n+/g, "\n").trim();
  // After the prompt heading (by structure, then the English label).
  const mark = text.lastIndexOf("\u0001");
  if (mark >= 0) text = text.slice(mark + 1);
  else { const head = text.match(/AI Mode reply for [^\n]+/); if (head) text = text.slice(text.indexOf(head[0]) + head[0].length); }
  const cut = text.search(/AI can make mistakes, so double-check responses/);
  if (cut > 0) text = text.slice(0, cut);
  text = text.replace(/\u0001/g, "").trim();
  // Google's "Quick results from the web" box above some answers (1.0.8,
  // "asics login"): site · address, page title, snippet, for each result.
  // Search results, not the answer: "Sign In" and "Login" became brands.
  text = text.replace(/^Quick results from the web:?[ \t]*\n(?:[^\n]*·[ \t]*https?:\/\/[^\n]*\n(?:(?![^\n]*·[ \t]*https?:\/\/)[^\n]*\n){0,2})+/m, "").trim();
  if (prompt && text.startsWith(prompt)) text = text.slice(prompt.length).trim();
  return { text, refine };
}

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * The answer read as a person reads it: a product card's loose lines (name,
 * price, shop, rating, reviews) as one line with the name in bold, words
 * the markup broke off joined back, the "Shared · N files" header gone.
 */
export function tidy(text, products = []) {
  let t = String(text || "").replace(/^\s*\d+ files?\s*\n/, "")
    // The page's own buttons and toasts.
    .replace(/Show all\s*Show less/g, "").replace(/Copied to clipboard\s*(?:Failed to copy to clipboard\.?\s*Try again)?/g, "")
    // A sale price run into the list price: "₹13,599.00₹16,999".
    .replace(/(\d)([₹$€£¥])/g, "$1 $2");
  for (const p of products) {
    const re = new RegExp(`^(?:\\*\\*)?${esc(p.name)}(?:\\*\\*)?\\n((?:[^\\n]{1,40}\\n){0,4}?)(?=- |\\*\\*|[A-Z][^\\n]{40,}|$)`, "m");
    t = t.replace(re, (m, rest) => {
      const bits = rest.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/& more$/, " & more"));
      return `**${p.name}**${bits.length ? `: ${bits.join(" · ")}` : ""}\n`;
    });
  }
  // A line that starts mid-sentence (lower case or punctuation) belongs to the one before.
  // The page's controls left at the end ("Copied", "Failed to copy", "Copy", "Share", "later.").
  const lines = t.split("\n");
  while (lines.length && /^\s*(?:later\.?|(?:Copied|Failed to copy|Copy|Share|Show all|Show less|Good response|Bad response)+\s*)$/i.test(lines[lines.length - 1].replace(/Copied|Failed to copy|Copy/g, (m) => m))) lines.pop();
  t = lines.join("\n");
  t = t.replace(/\n(?=[ \t]*[a-z.,;:)!?])/g, " ").replace(/:\*\*\n/g, ":** ").replace(/[ \t]+/g, " ").replace(/ ([.,;:!?])/g, "$1");
  // Citation chips' labels ("RunRepeat +3") on their own line: links, not text.
  // With the site in front too: "YouTube·Create a Pro Website +3" (1.0.8).
  t = t.replace(/(^|\n)[\s ]*[\p{L}\d][\p{L}\d .&'’ ·:|-]{1,80}?[\s ]*\+\d+[\s ]*(?=\n|$)/gu, "$1");
  // A bold name the markup put on its own line, mid-sentence.
  t = t.replace(/([\p{Ll},])[ \t]*\n[ \t]*(\*\*[^*\n]{1,80}\*\*[ \t]+\p{Ll})/gu, "$1 $2");
  // A bullet's lead-in label ends in a full stop in AI Mode ("- **Durability
  // & Finish.** Explore Depots…"): written with a colon, as the other
  // engines write it, it reads as a label and not as a name (28 Nov 2026:
  // "Waterproofing & Crack Protection" and "Tier-2 & Tier-3" were brands).
  t = t.replace(/^((?:[-*•]|\d+[.)])?[ \t]*)\*\*([^*\n]{2,60}?)\.\*\*/gm, "$1**$2:**");
  // Two bold runs that touch ("**a shipping aggregator like ****Shiprocket**")
  // are two: kept apart so the name is its own bold.
  t = t.replace(/\*\*\*\*/g, "** **");
  // "… prices. later." (a toast's tail joined on): gone.
  t = t.replace(/\s+later\.\s*$/, "");
  // A bullet with nothing in it, left where a card or a list's frame was.
  t = t.replace(/^[ \t]*[-*•–][ \t]*$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/\n[ \t]*\n(?=- )/g, "\n");
  return t.trim();
}

/** The question: q= of the request, else the heading. */
export function promptOf(url, html) {
  try { const q = new URL(url, "https://www.google.com").searchParams.get("q"); if (q && q.trim()) return q.trim(); } catch (_) { /* no URL */ }
  const m = String(html || "").match(/<h3[^>]*data-ignore-copy[^>]*>([\s\S]*?)<\/h3>/);
  if (m) return decodeEntities(m[1].replace(/<[^>]+>/g, "")).replace(/^AI Mode reply for /, "").trim();
  return "";
}

/* The places on an AI Mode answer's map (1.1.9). "24 hour pharmacy in Pune"
 * showed six rated pharmacies with Call / Directions, and the record had no
 * places, so the answer never read as local (intent lab, 9 Dec 2026: 0 of 6
 * Google local answers). Each place's data island names it beside its
 * Knowledge Graph id ([&quot;Wellness Forever …&quot;,&quot;/g/11c…&quot;),
 * and its Directions link that follows holds the address. Only a name with a
 * Directions link is a place on the map: an entity named in the text has no
 * such link. */
export function placesIn(html) {
  const h = String(html || "");
  const named = [...h.matchAll(/\|\[&quot;([^&]{2,120}?)&quot;,&quot;\/g\/[\w-]+&quot;/g)];
  const out = [];
  for (let i = 0; i < named.length; i++) {
    const name = decodeEntities(named[i][1].replace(/\\u0026/g, "&")).replace(/\s+/g, " ").trim();
    if (!name || out.some((p) => p.name.toLowerCase() === name.toLowerCase())) continue;
    // This place's card runs until the next different place is named.
    let end = h.length;
    for (let j = i + 1; j < named.length; j++) if (named[j][1] !== named[i][1]) { end = named[j].index; break; }
    const dir = h.slice(named[i].index, end).match(/href="(https:\/\/www\.google\.com\/maps\/dir\/\/([^"\/]+)[^"]*)"/);
    if (!dir) continue;
    let address = null;
    try { address = decodeURIComponent(dir[2].replace(/\+/g, " ")).replace(/\s+/g, " ").trim() || null; } catch (_) { /* keep null */ }
    out.push({ name, address, mapsUrl: decodeEntities(dir[1]) });
  }
  return out;
}

/** Everything in one answer payload. */
/**
 * The sites AI Mode shows while it searches (1.4.1): its "Searching" line
 * carries one favicon per site (faviconV2?url=https://trailmag.example…). A turn
 * with no source panel said "0 pages", though it had read six sites.
 * Only the "Searching" step's icons, so a source card's own favicon isn't
 * counted twice; each site once, as its home address.
 */
export function searchedSites(html) {
  const out = [];
  const h = String(html || "").replace(/&quot;/g, '"').replace(/\\u003d/g, "=").replace(/\\u0026/g, "&");
  const re = /\["Searching",null,\[((?:\["[^"]*"\],?)+)\]/g;
  let m;
  while ((m = re.exec(h))) {
    for (const f of m[1].matchAll(/faviconV2\?url=(https?:\/\/[^&"]+)/g)) {
      let site;
      try { site = new URL(f[1]).origin; } catch (_) { continue; }
      if (!out.includes(site) && !/\.(?:google|gstatic|googleusercontent)\.com$/i.test(new URL(site).hostname)) out.push(site);
    }
  }
  return out;
}

export function readAiMode(raw, url = "") {
  const html = String(raw || "");
  const { islands: list, errors } = islands(html);
  const isl = readIslands(list);
  // Cards the islands didn't give (the newer layout) come from the HTML.
  for (const p of productsFromHtml(html)) if (!isl.products.some((x) => x.name === p.name)) isl.products.push(p);
  const prompt = promptOf(url, html);
  const chipped = markChips(html, isl.chips);
  const { text, refine } = answerOf(chipped.html, prompt);
  const tags = {};
  for (const i of list) tags[i.tag] = (tags[i.tag] || 0) + 1;
  const merchants = merchantsIn(html);
  const places = placesIn(html);
  // Links the answer itself makes (1.2.0): between the prompt heading and the
  // feedback block, as answerOf reads the words.
  let region = String(html);
  const head = region.search(/<h3[^>]*data-ignore-copy/);
  if (head >= 0) region = region.slice(head);
  const fbAt = region.search(/<[^>]+data-snt[^>]*>/);
  if (fbAt > 0) region = region.slice(0, fbAt);
  const answerLinks = linksFromHtml(region);
  return { prompt, answerLinks, answerText: restoreMarks(tidy(text, isl.products), chipped.urls), refine, ...isl, merchants, places, searchedSites: searchedSites(html), islandCount: list.length, islandErrors: errors, islandTags: tags, gotoLinks: (html.match(/\/goto\?url=/g) || []).length, followUp: /\/async\/folif\b/.test(url) };
}
