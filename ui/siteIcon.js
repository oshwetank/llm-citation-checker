/*
 * siteIcon.js — draws the icon beside a site or a brand (src/lib/siteIcons.js
 * decides which). A letter badge is drawn first and stays when Google has no
 * icon (its globe comes back 16px wide), when the image fails, or when icons
 * are off in Settings → Display.
 */
import { iconSrc, iconsOn, brandSiteFor, brandIconSite, brandSiteGuess, badgeFor, NO_ICON_WIDTH } from "../src/lib/siteIcons.js";

function make(label, domain, px) {
  const b = badgeFor(label || domain);
  const box = document.createElement("span");
  box.className = "si";
  box.setAttribute("aria-hidden", "true");
  box.style.setProperty("--si", `${px}px`);
  box.style.setProperty("--si-bg", b.bg);
  // The letter is drawn by CSS (::before), so it is never part of the name's text.
  box.dataset.l = b.letter;
  const src = domain && iconsOn(globalThis.localStorage) ? iconSrc(domain, px) : null;
  if (src) {
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onload = () => { if (img.naturalWidth <= NO_ICON_WIDTH && px > 8) img.remove(); else box.classList.add("has-img"); };
    img.onerror = () => img.remove();
    img.src = src;
    box.append(img);
  }
  return box;
}

/** The icon of a site, by its domain. */
export function siteIcon(domain, px = 16) { return make(domain, domain, px); }

/** The icon of a brand: its own site's when the answer shows it, else its likely site's (1.4.1), else its letter. */
export function brandIcon(name, rec, px = 16) { return make(name, brandIconSite(name, rec), px); }

/** A brand's icon from the first of several answers that shows its site (the Dashboard). */
export function brandIconFrom(name, recs, px = 16) {
  let domain = null;
  for (const rec of recs || []) { domain = rec && brandSiteFor(name, rec); if (domain) break; }
  return make(name, domain || brandSiteGuess(name), px);
}
