/*
 * siteIcons.js — which icon to show beside a cited site or a named brand
 * (1.2.1, asked: "use the favicons the answers carry to add the logos of the
 * sites and brands"). Pure, so the matching can be unit-tested.
 *
 * Every engine draws its source icons from Google's icon service (ChatGPT and
 * Perplexity through google.com/s2/favicons, Gemini, AI Mode and AI Overviews
 * from gstatic.com/faviconV2), keyed by the site's address. The extension asks
 * the same service, by address, so an icon here is the one the engine showed.
 * Google sees which sites' icons are asked for, as it does when the engine's
 * own page draws them; Settings → Display turns this off.
 *
 * A brand gets the icon of its own site, when the answer shows which site that
 * is: an AI Mode or AI Overview chip that links the name to its site (most
 * trusted), else a cited page on a domain named after the brand. Otherwise it
 * gets a letter badge: no site is guessed from the name.
 */
import { normDomain, isBrandSite, siteSlug } from "./siteKind.js";
import { COMMON_WORDS } from "./commonWords.js";

export const ICONS_KEY = "cito-site-icons";

/** On unless the person turned it off (Settings → Display). */
export function iconsOn(storage) {
  try { return (storage && storage.getItem(ICONS_KEY)) !== "off"; } catch (_) { return true; }
}

/** The icon's address in Google's icon service, at twice the drawn size. */
export function iconSrc(domain, px = 16) {
  const d = normDomain(domain);
  if (!d || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return null;
  const size = px <= 16 ? 32 : 64;
  return `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${d}&size=${size}`;
}
// Google answers an address it has no icon for with its 16px grey globe.
export const NO_ICON_WIDTH = 16;

const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const firstWord = (s) => key(String(s || "").trim().split(/\s+/)[0]);

/** Does this domain look like the brand's own? isBrandSite, or the brand's first word is the site's name ("HubSpot Content Hub" → hubspot.com). */
export function brandOwnsDomain(name, domain) {
  if (isBrandSite(domain, name)) return true;
  const slug = siteSlug(domain), w = firstWord(name);
  return !!slug && w.length >= 4 && slug === w;
}

/** The brand's own site as this answer shows it, or null. */
export function brandSiteFor(name, rec) {
  if (!name || !rec) return null;
  const ps = rec.platformSpecific || {};
  const chips = (ps.brandSites || []).map((c) => normDomain(c.domain || c));
  const cited = (rec.sources || []).map((s) => normDomain(s.domain || s.url));
  for (const d of [...chips, ...cited]) if (d && brandOwnsDomain(name, d)) return d;
  return null;
}

// Badge colours: muted, readable with white text in both themes (as logos.js).
const BADGE = ["#4F5BD5", "#0F766E", "#B45309", "#7C3AED", "#BE185D", "#0369A1", "#4D7C0F", "#9F1239", "#475569", "#C2410C"];
/** A letter and a colour that stays the same for the same name. */
export function badgeFor(text) {
  const raw = normDomain(String(text || "").trim()) || String(text || "").trim();
  const word = raw.split(/[.\s]/)[0] || "?";
  const letter = /^\d/.test(word) ? word.slice(0, 2) : word[0].toUpperCase();
  let h = 0;
  for (const ch of raw.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { letter, bg: BADGE[h % BADGE.length] };
}

/*
 * The brand's likely site from its name alone (1.4.1, the owner: "a lot of
 * brands' logos are not coming in"). Only a capture that shows the brand's
 * site gave it an icon, and few do: of nine shoe brands in one answer, one.
 * A distinctive name is now tried as name.com (its words run together):
 * Google's icon service answers an unknown address with its globe, which
 * leaves the letter badge. A name with an ordinary word in it ("New
 * Balance", "Bright Path") or a short one is not guessed, because the .com
 * of an ordinary word is usually someone else's.
 */
export function brandSiteGuess(name) {
  const words = String(name || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 2) return null;
  if (words.some((w) => !/^[a-z0-9]+$/.test(w) || COMMON_WORDS.has(w))) return null;
  const compact = words.join("");
  return compact.length >= 4 && /[a-z]/.test(compact) ? `${compact}.com` : null;
}

/** The brand's site for its icon: shown in the answer, else guessed from its name. */
export function brandIconSite(name, rec) {
  return brandSiteFor(name, rec) || brandSiteGuess(name);
}
