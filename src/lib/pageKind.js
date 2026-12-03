/*
 * pageKind.js — a cited page split two ways (1.0.8, approved mockup
 * https://claude.ai/artifact/RMAc5iiaugbWxPU5SJPEgi, item 3):
 *
 *   platform  where the page lives: your site, a rival brand's site, a shop,
 *             a review site, news, a company blog, a forum, video, social,
 *             reference, government & education.
 *   content   what kind of page it is: a best-of list, a single review or
 *             test, a comparison, a how-to guide, a product page, a listing
 *             page, a discussion thread, a news article, a help page.
 *
 * Asked for (29 Nov 2026): "can we have the cited urls bifurcation based on
 * the type of platform & content" in place of "Rival brand sites · 4,
 * Forums & social · 7, Other · 4". Read from the address and the title the
 * engine sent; "Other" only when neither says. siteKind.js's coarser groups
 * stay for the campaign board, the dashboard and the exports.
 */
import { siteKindOf, normDomain, isPublicOrReference } from "./siteKind.js";

export const PLATFORM_GROUPS = [
  "Your site", "Rival brand sites", "Shops & marketplaces", "Review & comparison sites", "News & magazines",
  "Company blogs", "Forums & Q&A", "Video", "Social", "Reference", "Government & education", "Other",
];
export const CONTENT_GROUPS = [
  "Best-of list", "Review or test", "Comparison", "How-to guide", "Product page", "Listing page",
  "Discussion thread", "News article", "Social post", "Help page", "Home page", "Other page",
];

/** Both at once. An independent site whose page is a best-of list, a
 * comparison or a review is a review & comparison site, whatever its name
 * ("runtothefinish.com", "experte.com"): that is what it publishes. */
export function pageKindOf(domain, url = "", title = "", ctx = {}) {
  let platform = platformOf(domain, url, ctx);
  const content = contentKindOf(url, title, platform);
  if (platform === "Other" && (content === "Best-of list" || content === "Comparison" || content === "Review or test")) platform = "Review & comparison sites";
  return { platform, content };
}

const host = (d) => normDomain(d);
const isOn = (d, list) => list.some((s) => d === s || d.endsWith("." + s));
const VIDEO = ["youtube.com", "youtu.be", "vimeo.com", "dailymotion.com", "bilibili.com", "douyin.com"];
const SOCIAL = ["instagram.com", "facebook.com", "x.com", "twitter.com", "linkedin.com", "pinterest.com", "tiktok.com", "threads.net", "snapchat.com", "vk.com", "weibo.com", "xiaohongshu.com", "line.me", "telegram.org", "discord.com"];
const NEWS = ["timesofindia.com", "indiatimes.com", "economictimes.indiatimes.com", "hindustantimes.com", "indianexpress.com", "livemint.com", "moneycontrol.com",
  "ndtv.com", "thehindu.com", "business-standard.com", "financialexpress.com", "indiatoday.in", "news18.com", "firstpost.com", "thequint.com", "scroll.in",
  "etnownews.com", "bbc.com", "bbc.co.uk", "cnn.com", "nytimes.com", "theguardian.com", "reuters.com", "bloomberg.com", "forbes.com", "businessinsider.com",
  "wsj.com", "ft.com", "cnbc.com", "washingtonpost.com", "usatoday.com", "time.com", "theverge.com", "wired.com", "techcrunch.com", "engadget.com"];
const NEWS_SLUG = /(?:news|times|express|tribune|herald|journal|gazette|chronicle|daily|post|magazine|mag)$/;
const PUBLIC_OR_ACADEMIC = /(^|\.)(gov|gouv|gob|go|govt|gv|gc|mil|int|edu|ac)(\.[a-z]{2,3})?$|(^|\.)(nic\.in|europa\.eu|un\.org|who\.int)$/;

/** Where the page lives. ctx as siteKindOf: { ownBrand, ownUrl, brands }. */
export function platformOf(domain, url = "", ctx = {}) {
  const d = host(domain || url);
  if (!d) return "Other";
  const k = siteKindOf(d, ctx);
  if (k === "Your site") return "Your site";
  if (isOn(d, VIDEO)) return "Video";
  if (isOn(d, SOCIAL)) return "Social";
  if (k === "Retailers") return "Shops & marketplaces";
  if (k === "Rival brand sites") return "Rival brand sites";
  if (k === "Forums & social") return "Forums & Q&A";
  if (k === "Public & reference") return PUBLIC_OR_ACADEMIC.test(d) ? "Government & education" : "Reference";
  const slug = d.split(".").slice(-2, -1)[0] || "";
  if (isOn(d, NEWS) || NEWS_SLUG.test(slug)) return "News & magazines";
  if (k === "Review sites") return "Review & comparison sites";
  const path = pathOf(url);
  if (/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:blog|blogs|resources|learn|insights|articles?|academy|hub)\//i.test(path)) return "Company blogs";
  if (/^blog\./.test(d)) return "Company blogs";
  if (isPublicOrReference(d)) return "Reference";
  return "Other";
}

function pathOf(url) {
  try { return new URL(String(url)).pathname || "/"; } catch (_) { return ""; }
}

/** What kind of page it is, from its address and title. */
export function contentKindOf(url = "", title = "", platform = "") {
  const t = String(title || "").toLowerCase();
  const u = String(url || "").toLowerCase();
  const path = pathOf(url).toLowerCase();
  if (platform === "Forums & Q&A" || /\/comments\/|\/questions?\/|\/threads?\/|\/discussion|\/topic\//.test(u)) return "Discussion thread";
  if (/\bvs\.?\b|\bversus\b|\bcompared?\b|\bcomparison\b|\balternatives?\b/.test(t) || /-vs-|\/vs\/|compare/.test(path)) return "Comparison";
  if (/\b(?:best|top)\b|\b\d+\s+(?:best|top|great|good)\b|\branked\b|\branking\b|\btier list\b|\bpicks?\b|\bour favou?rite|^\d{1,2}\s+\p{L}/u.test(t) || /\/best-|\/top-\d/.test(path)) return "Best-of list";
  if (/\breview(?:s|ed)?\b|\btested\b|\bi tried\b|\bhands[- ]on\b|\blong[- ]term\b|\btest\b/.test(t) || /\/reviews?\//.test(path)) return "Review or test";
  if (/\bhow (?:to|do|does|can)\b|\bguide\b|\btips\b|\bways to\b|\bwhat is\b|\bexplained\b|\bstep[- ]by[- ]step\b|\bchecklist\b/.test(t) || /\/(?:how-to|guide|guides|tips)\b/.test(path)) return "How-to guide";
  if (/\/(?:help|support|faq|faqs|docs|kb|knowledge-base)\b/.test(path) || /^(?:help|support|docs)\./.test(host(url))) return "Help page";
  if (/\/(?:dp|gp\/product|product|products|p|item|itm|buy)\//.test(path) || /\/[\w-]+\/p\/itm/.test(path)) return "Product page";
  if (/\/(?:category|categories|collections?|c|shop|search|s|browse|catalog|list)\b/.test(path) || /[?&](?:k|q|query|search)=/.test(u)) return "Listing page";
  if (platform === "News & magazines") return "News article";
  if (platform === "Social") return "Social post";
  if (path === "/" || path === "") return "Home page";
  if (platform === "Your site" || platform === "Rival brand sites" || platform === "Shops & marketplaces") return "Product page";
  return "Other page";
}

/** Count rows by group, in the groups' order, leaving out empty ones. */
export function tally(rows, key, groups) {
  return groups.map((label) => ({ label, n: rows.filter((r) => r[key] === label).length })).filter((g) => g.n);
}
