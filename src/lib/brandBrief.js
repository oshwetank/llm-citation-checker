/*
 * brandBrief.js — the brand brief, before a campaign's first run (1.4.0).
 *
 * A campaign used to know a brand by the one name typed in setup, and its
 * rivals by whatever the user remembered to add. The brief asks for the rest
 * up front, from three places, and shows every finding with where it came
 * from before anything is saved:
 *   - the brand's own website (its title, site name and structured data);
 *   - one structured question asked in each engine the user picks, which
 *     replies with the brand's other names, product lines and rivals by
 *     category, as JSON;
 *   - each rival's website, read to check it exists and carries the name.
 * Engines invent brands, so a rival named by one engine alone starts
 * unticked unless its site checks out, and a name of three letters or fewer
 * starts unticked (an acronym matches too many words).
 *
 * Pure functions only: the panel fetches the sites, the worker asks the
 * engines; both hand the text here.
 */
import { namesBrand } from "./brandNames.js";

const normName = (s) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const glue = (s) => normName(s).replace(/\s+/g, "");
// "&", "and" and "n" between words are the same name ("Salt & Stone" = "Salt and Stone").
const key = (s) => normName(s).split(" ").filter((w) => w !== "and" && w !== "n").join("");
const MAX = 60;

/** A site's host without "www.", from what the user typed ("x.com", "https://www.x.com/in"). */
export function hostOf(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  try { return new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase().replace(/^www\./, ""); } catch (_) { return ""; }
}

/** The question asked in each engine. Plain words, one JSON object back. */
export function briefPrompt({ name, url } = {}) {
  const site = hostOf(url) || String(url || "").trim();
  return [
    `I'm setting up brand tracking for the brand "${String(name || "").trim()}" (website: ${site}).`,
    "Reply with only one JSON object and no other text, in exactly this shape:",
    '{"brand":"its official name","otherNames":["other names and short forms people write for it"],"productLines":["its main product lines or sub-brands"],"categories":[{"category":"a category it sells in","competitors":[{"name":"a competing brand","website":"example.com"}]}]}',
    "Use the market its website serves. Give up to 6 categories and up to 6 competitors in each.",
    "Only include brands you are sure exist, with their real websites.",
  ].join("\n");
}

const clean = (v) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!s || s.length > MAX || /https?:|www\./i.test(s) || !/[\p{L}\p{N}]/u.test(s)) return "";
  return s;
};
const list = (v, cap = 12) => {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(v) ? v : []) {
    const s = clean(typeof x === "object" && x ? x.name : x);
    const k = glue(s);
    if (s && !seen.has(k)) { seen.add(k); out.push(s); }
    if (out.length >= cap) break;
  }
  return out;
};

/** The JSON object out of an engine's reply: fences, prose around it and trailing commas allowed. Null if none. */
export function parseBriefReply(text) {
  const t = String(text || "").replace(/\[\[cite:[^\]]*\]\]/g, "");
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  const body = t.slice(a, b + 1);
  let o = null;
  for (const s of [body, body.replace(/,\s*([}\]])/g, "$1").replace(/[“”]/g, '"')]) {
    try { o = JSON.parse(s); break; } catch (_) {}
  }
  if (!o || typeof o !== "object") return null;
  const categories = [];
  for (const c of Array.isArray(o.categories) ? o.categories.slice(0, 8) : []) {
    if (!c || typeof c !== "object") continue;
    const category = clean(c.category) || "Other";
    const competitors = [];
    for (const r of Array.isArray(c.competitors) ? c.competitors.slice(0, 10) : []) {
      const name = clean(r && typeof r === "object" ? r.name : r);
      if (!name) continue;
      competitors.push({ name, url: hostOf(r && r.website) });
    }
    if (competitors.length) categories.push({ category, competitors });
  }
  const out = { brand: clean(o.brand), otherNames: list(o.otherNames), productLines: list(o.productLines, 10), categories };
  return out.brand || out.otherNames.length || categories.length ? out : null;
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return m ? (m[2] ?? m[3] ?? "") : "";
};
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#x27;/gi, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).trim();

/** What a site says its own name is: title, og:site_name, application-name, JSON-LD names. */
export function siteFacts(html, url = "") {
  const h = String(html || "").slice(0, 600000);
  const names = [];
  const add = (s) => { const c = clean(decode(s)); if (c) names.push(c); };
  const title = decode((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  let description = "";
  for (const m of h.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    const content = attr(tag, "content");
    if (key === "og:site_name" || key === "application-name" || key === "apple-mobile-web-app-title") add(content);
    if (!description && (key === "description" || key === "og:description")) description = decode(content).slice(0, 300);
  }
  const walk = (o, depth = 0) => {
    if (!o || typeof o !== "object" || depth > 5) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, depth + 1)); return; }
    const type = [].concat(o["@type"] || []).join(" ");
    if (/Organization|Brand|WebSite|Store|Corporation/i.test(type)) {
      add(o.name);
      [].concat(o.alternateName || []).forEach(add);
    }
    if (o.brand && typeof o.brand === "object" && !Array.isArray(o.brand)) add(o.brand.name);
    if (o["@graph"]) walk(o["@graph"], depth + 1);
  };
  for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1])); } catch (_) {}
  }
  // The part of the title that is the site's name: the piece whose letters
  // share the domain's ("Cedar House India | Soaps" on cedarhouse.in).
  const label = glue(hostOf(url).split(".")[0] || "");
  for (const seg of title.split(/\s+[|–—\-:·•]\s+|\s*[|–—·•]\s*/)) {
    const g = glue(seg);
    if (label.length >= 4 && g.length >= 3 && (g.includes(label) || label.includes(g)) && seg.split(/\s+/).length <= 5) add(seg);
  }
  const seen = new Set();
  return { title, description, names: names.filter((n) => { const k = glue(n); if (seen.has(k)) return false; seen.add(k); return true; }) };
}

/** Does a rival's site carry its name (title, site name or structured data)? */
export function siteNames(html, url, name) {
  const f = siteFacts(html, url);
  const label = glue(hostOf(url).split(".")[0] || "");
  return namesBrand([f.title, ...f.names].join(" · "), name) || (label.length >= 4 && glue(name).includes(label));
}

/** A name that matches too many ordinary words to count on its own. */
export const isAmbiguous = (n) => glue(n).length <= 3;

/**
 * Everything found, merged, each finding with its sources.
 * site: siteFacts() of the brand's site, or null; replies: [{ engine, data: parseBriefReply() }].
 * Returns { names, lines, rivals } — names [{ name, sources, on }], lines
 * [{ name, sources }], rivals [{ name, url, category, sources, on }].
 */
export function mergeBrief({ brand = {}, site = null, replies = [] } = {}) {
  const own = { name: brand.name || "", aliases: brand.aliases || [] };
  const ownKeys = new Set([own.name, ...own.aliases].map(key).filter(Boolean));
  const isOwn = (n) => ownKeys.has(key(n)) || namesBrand(n, own) && glue(n).length <= glue(own.name).length + 1;
  const names = new Map();
  const addName = (n, src) => {
    const k = key(n);
    if (!k || ownKeys.has(k)) return;
    if (!names.has(k)) names.set(k, { name: n, sources: [] });
    const e = names.get(k);
    if (!e.sources.includes(src)) e.sources.push(src);
  };
  for (const n of (site && site.names) || []) addName(n, "site");
  const lines = new Map();
  const rivals = new Map();
  for (const { engine, data } of replies) {
    if (!data) continue;
    if (data.brand) addName(data.brand, engine);
    for (const n of data.otherNames || []) addName(n, engine);
    for (const n of data.productLines || []) {
      const k = key(n);
      if (!lines.has(k)) lines.set(k, { name: n, sources: [] });
      if (!lines.get(k).sources.includes(engine)) lines.get(k).sources.push(engine);
    }
    for (const c of data.categories || []) {
      for (const r of c.competitors || []) {
        if (isOwn(r.name)) continue;
        const k = key(r.name);
        if (!rivals.has(k)) rivals.set(k, { name: r.name, url: r.url || "", category: c.category, sources: [] });
        const e = rivals.get(k);
        if (!e.url && r.url) e.url = r.url;
        if (!e.sources.includes(engine)) e.sources.push(engine);
      }
    }
  }
  // A product line is not another name for the brand.
  for (const k of lines.keys()) names.delete(k);
  const nameList = [...names.values()].map((e) => ({ ...e, on: !isAmbiguous(e.name) }));
  const rivalList = [...rivals.values()]
    .map((e) => ({ ...e, on: e.sources.length >= 2 }))
    .sort((a, b) => b.sources.length - a.sources.length || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return { names: nameList, lines: [...lines.values()], rivals: rivalList };
}
