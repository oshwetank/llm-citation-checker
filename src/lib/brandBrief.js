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
 * Engines invent brands and mix companies up, so nothing rests on one word:
 * a rival one engine alone names starts unticked unless its site checks out;
 * a name needs two sources, the brand's site, or to be visibly a form of the
 * brand's; and an engine that gives another website is left out altogether.
 *
 * The replies are setup, not answers (isBriefPrompt): the worker reads them,
 * deletes the captures, and keeps only the facts, for KEEP_DAYS or until the
 * last campaign of that brand is deleted. The next campaign for the brand
 * starts from them without asking again.
 *
 * Pure functions only: the panel fetches the sites, the worker asks the
 * engines; both hand the text here.
 */
import { isInitials, brandNames, isBrandName, namesBrand } from "./brandNames.js";
import { related, rejectKey } from "./nameSuggest.js";
import { allCommon } from "./brandVerdict.js";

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

/** Words only the brief's question holds, however an engine re-spaces it. */
const MARK = /reference\s+facts\s+about\s+the\s+brand[\s\S]*otherNames[\s\S]*productLines/i;
/** Is this question the brief's? Its reply is setup, never one of the user's answers. */
export const isBriefPrompt = (q) => MARK.test(String(q || ""));

/**
 * The question asked in each engine: plain words, one JSON object back. It
 * says nothing about the person asking or why: engines remember that, and
 * would name the brand more in the campaign's own answers.
 * rivals: the campaign's competitors so far, to learn their names as well.
 */
export function briefPrompt({ name, url, rivals = [] } = {}) {
  const site = hostOf(url) || String(url || "").trim();
  const known = rivals.map((r) => String((r && r.name) || r || "").trim()).filter(Boolean).slice(0, 10);
  return [
    `Give reference facts about the brand "${String(name || "").trim()}" (website: ${site}).`,
    "Reply with only one JSON object and no other text, in exactly this shape:",
    '{"brand":"its official name","website":"its website","otherNames":["other names, spellings and short forms people write for it"],"notToConfuse":["other companies or things with a similar name"],"productLines":["its main product lines or sub-brands"],"categories":[{"category":"a category it sells in","competitors":[{"name":"a competing brand","website":"example.com","otherNames":["other names and short forms people write for it"]}]}]}',
    "Use the market its website serves. Give up to 6 categories and up to 6 competitors in each.",
    ...(known.length ? [`Among the competitors, include: ${known.join("; ")}.`] : []),
    "Only include brands and names you are sure exist, with their real websites. Leave a list empty rather than guess.",
  ].join("\n");
}

const clean = (v) => {
  // An engine's note in brackets ("Alder region (north coast)") is no part of the name.
  const s = String(v ?? "").replace(/\s+/g, " ").trim().replace(/(\S) ?\([^()]*\)$/, "$1").trim();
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
  // Citation markers out; a website an engine turned into a link is its text.
  const t = String(text || "").replace(/\[\[cite:[^\]]*\]\]/g, "").replace(/\[([^\][]+)\]\((?:https?:)?[^)\s]*\)/g, "$1");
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
      const also = list(r && r.otherNames, 6);
      competitors.push({ name, url: hostOf(r && r.website), ...(also.length ? { otherNames: also } : {}) });
    }
    if (competitors.length) categories.push({ category, competitors });
  }
  // The question's own example, read back, is no reply.
  if (o.brand === "its official name") return null;
  const out = { brand: clean(o.brand), website: hostOf(o.website), otherNames: list(o.otherNames), notToConfuse: list(o.notToConfuse, 8), productLines: list(o.productLines, 10), categories };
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

const labelOf = (host) => glue(hostOf(host).split(".").filter((x) => !/^(?:shop|store|en|in|us|uk|m)$/.test(x))[0] || "");
/** Two addresses of one brand: "x.com", "x.in", "shop.x.com". */
export const sameSite = (a, b) => !!hostOf(a) && !!hostOf(b) && (hostOf(a) === hostOf(b) || (labelOf(a).length >= 3 && labelOf(a) === labelOf(b)));

/** Is `n` visibly a form of the brand's name: its words, letters, initials or web address? */
function formOf(n, b) {
  if (related(n, b)) return true;
  const g = glue(n), label = labelOf(b.url);
  // A piece from the middle or the end ("Orchard" of figorchard.in) is no proof.
  if (label.length >= 4 && (g.includes(label) || (label.startsWith(g) && g.length >= label.length * 0.6))) return true;
  return (g.length >= 4 || isInitials(n)) && brandNames(b).some((x) => normName(x).split(" ").map((w) => w[0]).join("") === g);
}

/**
 * Should a found name start ticked? Two sources, the brand's own site, or a
 * name that is visibly a form of the brand's; one engine's word alone isn't
 * enough, and a name that is an ordinary word or belongs to another brand
 * never is. Returns "" for yes, or why not.
 */
function doubt(name, b, sources, taken) {
  if (taken) return "also another brand's name";
  if (isAmbiguous(name) && !isInitials(name)) return "short: matches ordinary words";
  if (!/\s/.test(name) && !isInitials(name) && allCommon(name)) return "an ordinary word";
  if (sources.includes("site") || sources.length >= 2 || formOf(name, b)) return "";
  return "only one engine says so";
}

/**
 * Everything found, merged for this campaign, each finding with its sources.
 *   brand, competitors: the campaign so far ({ name, url, aliases });
 *   site: siteFacts() of the brand's site, or null;
 *   replies: [{ engine, data: parseBriefReply() }];
 *   rejected: rejectKey()s of names the user turned down;
 *   picks: { key: bool }, the ticks of the last time this brief was used.
 * Returns { names, lines, lookalikes, rivals, mistaken }:
 *   names [{ key, name, brand, isOwn, sources, on, why }], the user's brand
 *   first, then competitors already in the campaign; lines [{ name, sources }];
 *   lookalikes [{ key, name, sources, on }]; rivals [{ key, name, url,
 *   category, aliases, sources, on }]; mistaken: engines that described
 *   another company (their reply is left out).
 */
export function mergeBrief({ brand = {}, competitors = [], site = null, replies = [], rejected = [], picks = {} } = {}) {
  const own = { name: brand.name || "", url: brand.url || "", aliases: brand.aliases || [], isOwn: true };
  const comps = competitors.filter((c) => c && c.name).map((c) => ({ name: c.name, url: c.url || "", aliases: c.aliases || [] }));
  const ownKeys = new Set([own.name, ...own.aliases].map(key).filter(Boolean));
  const isOwn = (n) => ownKeys.has(key(n)) || (namesBrand(n, own) && glue(n).length <= glue(own.name).length + 1);
  const no = new Set(rejected);
  // An engine that gives another website is describing another company.
  const mistaken = [], heard = [];
  for (const r of replies) {
    if (!r || !r.data) continue;
    if (r.data.website && own.url && !sameSite(r.data.website, own.url) && !(r.data.brand && isOwn(r.data.brand))) mistaken.push(r.engine);
    else heard.push(r);
  }

  const found = new Map(); // brand object -> key -> { name, sources }
  const add = (b, n, src) => {
    const k = key(n);
    if (!k || !n) return;
    if (!found.has(b)) found.set(b, new Map());
    const m = found.get(b);
    if (!m.has(k)) m.set(k, { name: n, sources: [] });
    if (!m.get(k).sources.includes(src)) m.get(k).sources.push(src);
  };
  for (const n of (site && site.names) || []) add(own, n, "site");
  const lines = new Map(), alike = new Map(), rivals = [];
  const note = (map, n, src) => {
    const k = key(n);
    if (!map.has(k)) map.set(k, { name: n, sources: [] });
    if (!map.get(k).sources.includes(src)) map.get(k).sources.push(src);
  };
  for (const { engine, data } of heard) {
    if (data.brand) add(own, data.brand, engine);
    for (const n of data.otherNames || []) add(own, n, engine);
    for (const n of data.productLines || []) note(lines, n, engine);
    for (const n of data.notToConfuse || []) note(alike, n, engine);
  }
  // A competitor already in the campaign, or found before: by name, or by the
  // same website when the names share their words ("quincy meadows" saved from
  // quincymeadows.com is the engines' "Quincy").
  const same = (r, b) => key(r.name) === key(b.name) || isBrandName(r.name, b) || (r.otherNames || []).some((n) => isBrandName(n, b))
    || (r.url && b.url && hostOf(r.url) === hostOf(b.url) && (formOf(r.name, b) || glue(b.name) === labelOf(b.url)))
    || (r.url && !b.url && glue(b.name) === labelOf(r.url));
  for (const { engine, data } of heard) {
    for (const c of data.categories || []) {
      for (const r of c.competitors || []) {
        if (isOwn(r.name) || lines.has(key(r.name))) continue;
        let b = comps.find((x) => same(r, x)) || rivals.find((x) => same(r, x));
        if (!b) { b = { name: r.name, url: r.url || "", category: c.category, sources: [], aliases: [], isNew: true }; rivals.push(b); }
        if (b.isNew) {
          if (!b.url && r.url) b.url = r.url;
          if (!b.sources.includes(engine)) b.sources.push(engine);
        }
        for (const n of [r.name, ...(r.otherNames || [])]) if (key(n) !== key(b.name)) add(b, n, engine);
      }
    }
  }

  // A name two brands claim is neither's.
  const all = [own, ...comps, ...rivals];
  const owners = new Map();
  const claim = (n, b) => { const k = key(n); if (!owners.has(k)) owners.set(k, new Set()); owners.get(k).add(b); };
  for (const b of all) { [b.name, ...(b.aliases || [])].forEach((n) => claim(n, b)); for (const e of (found.get(b) || new Map()).values()) claim(e.name, b); }

  const namesFor = (b) => {
    const out = [];
    // Its initials are those of the full name the engines give ("The Salt Co" for "saltco").
    const full = { ...b, aliases: [...(b.aliases || []), ...[...(found.get(b) || new Map()).values()].map((e) => e.name).filter((n) => namesBrand(n, b))] };
    const list = [...(found.get(b) || new Map()).entries()]
      // A product line is not another name for the brand, nor is what its names already find.
      .filter(([k, e]) => !lines.has(k) && !alike.has(k) && !namesBrand(e.name, b))
      .sort((x, y) => glue(x[1].name).length - glue(y[1].name).length);
    for (const [, e] of list) {
      if (out.some((o) => !o.why && namesBrand(e.name, o.name))) continue; // "X" already finds "X SkinJoy"
      const id = rejectKey(b.name, e.name);
      const why = no.has(id) ? "you turned it down" : doubt(e.name, full, e.sources, owners.get(key(e.name)).size > 1);
      out.push({ key: id, name: e.name, brand: b.name, isOwn: b === own, sources: e.sources, why, on: id in picks && !no.has(id) ? !!picks[id] : !why });
    }
    return out.sort((x, y) => !!x.why - !!y.why); // what it stands behind first
  };

  // Another company with a longer name that holds the brand's: it must not be
  // counted. A wrong one would hide real mentions, so two engines must agree.
  const siteKeys = new Set(((site && site.names) || []).map(key));
  const lookalikes = [...alike.entries()]
    .filter(([k, e]) => e.sources.length >= 2 && !siteKeys.has(k) && !lines.has(k) && !ownKeys.has(k) && !(found.get(own) || new Map()).has(k)
      && namesBrand(e.name, own) && !isOwn(e.name) && !brandNames({ name: e.name }).some((n) => isBrandName(n, own)))
    .map(([k, e]) => ({ key: `not|${k}`, ...e, on: `not|${k}` in picks ? !!picks[`not|${k}`] : true }));

  const rivalList = rivals
    .map((b) => {
      const id = `rival|${key(b.name)}`;
      return { key: id, name: b.name, url: b.url, category: b.category, sources: b.sources, aliases: namesFor(b).filter((n) => !n.why).map((n) => n.name), on: id in picks ? !!picks[id] : b.sources.length >= 2 };
    })
    .sort((a, b) => b.sources.length - a.sources.length || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return { names: [own, ...comps].flatMap(namesFor), lines: [...lines.values()], lookalikes, rivals: rivalList, mistaken };
}

/* ---------- what is kept, and for how long ---------- */

// Brands change slowly; after this the engines are asked again.
export const KEEP_DAYS = 90;
const DAY = 86400000;
/** A kept brief for this brand, still fresh, or null. kept: { host: { at, name, site, replies, picks } }. */
export function keptBrief(kept, brand, now = Date.now()) {
  const e = (kept || {})[hostOf(brand && brand.url)];
  return e && now - e.at < KEEP_DAYS * DAY && key(e.name) === key(brand.name) ? e : null;
}
/**
 * The kept briefs without those past their time, and those no campaign
 * (trash included) uses any more. A new one gets a day, as its campaign may
 * not be saved yet; not one whose campaign was just deleted for good (`gone`,
 * that brand).
 */
export function pruneBriefs(kept, profiles, now = Date.now(), gone = null) {
  const left = gone ? hostOf(gone.url) : "";
  const used = new Set((profiles || []).map((p) => hostOf(p && p.brand && p.brand.url)).filter(Boolean));
  return Object.fromEntries(Object.entries(kept || {}).filter(([host, e]) => e && now - e.at < KEEP_DAYS * DAY && (used.has(host) || (host !== left && now - e.at < DAY))));
}
