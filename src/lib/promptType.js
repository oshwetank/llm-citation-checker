/*
 * promptType.js — is a prompt Branded or Informational (1.0.9)?
 *
 * Informational: it names neither the campaign's own brand, nor any competitor
 * that is tracked, nor the label of a brand's web address ("pedanova" from
 * pedanova.com), so an answer that mentions the brand mentions it unprompted.
 * Branded: it names at least one of them.
 *
 * Names that are also everyday words ("Boost", "Ensure") are not matched by
 * spelling alone: nameUse.js's nameHits() decides, as it does for answers
 * ("Boost vs Ensure for kids" names them; "ways to boost growth" does not).
 * Brands found in the answers (auto) are not tracked, so they don't count.
 */
import { textHas } from "./textMatch.js";
import { couldBeWord, nameHits } from "./nameUse.js";
import { domainOfUrl } from "./geo.js";

// Second-level suffixes that sit before the country code: shop.example.co.in -> example.
const SLD = new Set(["co", "com", "org", "net", "gov", "edu", "ac", "or", "ne", "go"]);

/** "https://www.pedanova.com/x" or "shop.abelton.co.in" -> "pedanova" / "abelton". "" when there is none. */
export function domainLabel(urlOrDomain) {
  const d = String(domainOfUrl(urlOrDomain) || urlOrDomain || "").toLowerCase().replace(/^www\./, "");
  const parts = d.split(".").filter(Boolean);
  if (parts.length < 2) return "";
  let i = parts.length - 2;
  if (i > 0 && SLD.has(parts[i]) && parts[parts.length - 1].length === 2) i--;
  const label = parts[i] || "";
  return label.length >= 3 && /^[a-z0-9-]+$/.test(label) ? label : "";
}

function named(text, name) {
  const nm = String(name || "").trim();
  if (!nm) return false;
  // Only the everyday-word list is asked (empty text): a prompt typed in lower case ("is pedanova good") still names the brand.
  if (couldBeWord(nm, "")) return nameHits(text, nm).length > 0;
  return textHas(text, nm);
}

/**
 * The brand names (or web-address labels) a prompt writes, own brand first.
 * @param {string} text
 * @param {{ name: string, url?: string, isOwn?: boolean, auto?: boolean }[]} brands
 * @returns {string[]}
 */
export function promptNames(text, brands = []) {
  const t = String(text || "");
  const out = [];
  for (const b of brands) {
    if (!b || b.auto) continue;
    if (named(t, b.name)) { out.push(b.name); continue; }
    const label = domainLabel(b.url || b.domain || "");
    if (label && label.toLowerCase() !== String(b.name || "").toLowerCase() && named(t, label[0].toUpperCase() + label.slice(1))) out.push(b.name);
  }
  return out;
}

/** "branded" when the prompt names a tracked brand, else "informational". */
export function promptType(text, brands = []) {
  return promptNames(text, brands).length ? "branded" : "informational";
}
