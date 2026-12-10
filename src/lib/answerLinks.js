// answerLinks.js — sites the answer links to in its own words (1.2.0).
//
// Checked on 10 Dec 2026 against the engines' own source lists:
// - ChatGPT ("… → View sources"): in a comparison answer it wrote
//   "**[Tool](https://tool.example/)**" in the answer. The page shows that
//   link, but it was in no source list: every source list in the extension
//   keys on `sources[].outcome === "cited"`, and the adapters only read the
//   engine's citation data.
// - AI Mode ("Show all"): "Around ₹90 at <shop>" links the shop's product
//   page. answerOf keeps a linked name as bold text (for the brand reader),
//   so the link itself was lost; linksFromHtml reads it from the markup.
//
// Each link becomes a cited source, once per site, unless that site is
// already in the record's sources (then the engine's own entry, with its
// title and snippet, is kept). Links to the engine's own pages (Google Maps,
// Google Travel, chatgpt.com …) are left out: not a site the answer cites.
//
// Pure: no DOM, no chrome.*. Called by background.js deriveAndStore after the
// brand sorting, so brand counts don't change with it.
import { makeSource } from "../schema.js";
import { isPublicHttpUrl } from "./safeUrl.js";

const ENGINE_OWN = /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleapis\.com|chatgpt\.com|openai\.com|oaiusercontent\.com|perplexity\.ai|pplx\.ai|grok\.com|x\.ai|bing\.com|mapbox\.com|openstreetmap\.org)$/i;

export const hostOf = (u) => {
  try { return new URL(u).hostname.replace(/^www\./i, "").toLowerCase(); } catch (_) { return ""; }
};

// "[text](url)" with an http(s) url; the text may hold "**", the url may hold
// balanced parentheses one level deep (Wikipedia links).
const MD_LINK = /\[([^\]\n]{1,300})\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g;

export function answerLinks(answerText) {
  const out = [];
  if (typeof answerText !== "string" || !answerText) return out;
  for (const m of answerText.matchAll(MD_LINK)) {
    const url = m[2];
    const host = hostOf(url);
    if (!host || ENGINE_OWN.test(host) || !isPublicHttpUrl(url)) continue;
    const text = m[1].replace(/[*_`]/g, "").trim();
    out.push({ url, host, text });
  }
  return out;
}

// Google adds the reader's town and postcode to some shop links
// ("?source=fbads&city=<town>&pin=<postcode>", AI Mode, 10 Dec 2026). They
// are the user's location, not part of the page: dropped before saving.
const LOCATION_PARAMS = /^(city|pin|pincode|zip|zipcode|postcode|postal_code|lat|lng|lon|latitude|longitude)$/i;
export function withoutLocation(url) {
  try {
    const u = new URL(url);
    let changed = false;
    for (const k of [...u.searchParams.keys()]) if (LOCATION_PARAMS.test(k)) { u.searchParams.delete(k); changed = true; }
    return changed ? u.toString() : url;
  } catch (_) { return url; }
}

const A_TAG = /<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]{0,20000}?)<\/a>/g; // a data island can sit inside the link

// Links in an answer's HTML: [{ url, host, text }]. Google's /goto and /url
// redirects are opened to the page they lead to.
export function linksFromHtml(html) {
  const out = [];
  for (const m of String(html || "").matchAll(A_TAG)) {
    let url = m[1].replace(/&amp;/g, "&");
    try {
      const u = new URL(url);
      if (/google\./.test(u.hostname) && /^\/(goto|url)$/.test(u.pathname)) url = u.searchParams.get("url") || u.searchParams.get("q") || url;
      url = withoutLocation(url);
    } catch (_) { continue; }
    const host = hostOf(url);
    const text = m[2].replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    if (!host || ENGINE_OWN.test(host) || !isPublicHttpUrl(url) || !/\p{L}/u.test(text)) continue;
    out.push({ url, host, text: text.slice(0, 120) });
  }
  return out;
}

// Adds the answer's own links (from its markdown, plus `extra` from its HTML)
// to record.sources. Returns how many were added.
export function addAnswerLinks(record, extra = []) {
  if (!record || typeof record !== "object") return 0;
  const links = [...answerLinks(record.answerText), ...(Array.isArray(extra) ? extra : [])];
  if (!links.length) return 0;
  if (!Array.isArray(record.sources)) record.sources = [];
  const known = new Set(record.sources.map((s) => hostOf((s && s.url) || "") || String((s && s.domain) || "").replace(/^www\./i, "").toLowerCase()).filter(Boolean));
  let added = 0;
  for (const l of links) {
    if (!l || !l.host || known.has(l.host)) continue;
    known.add(l.host);
    record.sources.push(makeSource({
      url: l.url,
      domain: l.host,
      title: l.text || l.host,
      outcome: "cited",
      type: "citation",
      platformSpecific: { refType: "answer-link" },
    }));
    added++;
  }
  return added;
}
