/*
 * brandNames.js — every way an answer may write a tracked brand (1.4.0).
 *
 * Until 1.3.0 a tracked brand had one name and every count looked for it
 * letter for letter. A campaign whose brand was typed as one glued word
 * counted none of the 270 product cards, 130 images and 36 store listings
 * that wrote it with spaces, and no cited page "named" it; a rival saved as
 * "x and y" never matched "X & Y" (an owner's campaign export, 21 Dec 2026,
 * 1,000 answers).
 *
 * A brand is now a list of names: what the user typed, the aliases they (or
 * the brand brief) added, and a few spellings that follow from the name
 * itself:
 *   - spaces may be left out or put in ("Maple Leaf" = "Mapleleaf"; a name
 *     typed glued, eight letters or more, also matches it written with
 *     spaces: "thegreenlanternco" = "The Green Lantern Co");
 *   - "&", "and", "n" and "+" between words are the same ("Salt & Stone");
 *   - a leading "The" may be left out when two words remain ("Green Lantern Co");
 *   - a trailing market word ("india", "official", "online") may be left out
 *     when two words remain ("Cedar House India" = "Cedar House").
 * A short single word ("Plum", "Wave") is never taken apart or guessed at:
 * its other names have to come from the user or the brand brief.
 */
// The same key as geo.js's normName (kept here so geo.js can import this).
const normName = (s) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();

const MARKET = new Set(["india", "in", "official", "online", "global", "usa", "us", "uk", "store"]);
const CONNECT = new Set(["and", "&", "n", "+"]);
const GLUE_MIN = 8;

const glue = (s) => normName(s).replace(/\s+/g, "");
const toks = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").split(/[^\p{L}\p{N}\p{M}&+']+/u).map((t) => t.replace(/^'+|'+$/g, "")).filter(Boolean);

/** The names a brand is written as: typed name, aliases, and the derived forms above. */
const NAMES = new Map();
export function brandNames(b) {
  const base = typeof b === "string" ? [b] : [b && b.name, ...((b && Array.isArray(b.aliases)) ? b.aliases : [])];
  // Asked for thousands of times per board; worked out once per name list.
  const memo = base.join("\u0001");
  const hit = NAMES.get(memo);
  if (hit) return hit;
  const out = namesOf(base);
  if (NAMES.size > 5000) NAMES.clear();
  NAMES.set(memo, out);
  return out;
}

function namesOf(base) {
  const out = [];
  const seen = new Set();
  const add = (n) => {
    const s = String(n || "").trim();
    const k = glue(s);
    if (!s || !k || seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  for (const n of base) add(n);
  for (const n of base) {
    if (!n) continue;
    const t = toks(n).filter((x) => !CONNECT.has(x));
    if (t.length >= 3 && t[0] === "the") add(t.slice(1).join(" "));
    if (t.length >= 3 && MARKET.has(t[t.length - 1])) add(t.slice(0, -1).join(" "));
    const g = glue(n);
    if (t.length === 1 && g.length >= GLUE_MIN && g.startsWith("the")) add(g.slice(3));
  }
  return out;
}

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const APOS = "['’‘]";
const SEP = "[\\s\\-.]?";
const JOIN = "(?:\\s*(?:&|\\+|and|n|'n'|’n’)\\s*|[\\s\\-]+)";
const letter = (c) => (c === "'" ? `${APOS}?` : esc(c));

// Three letters or fewer, written in capitals ("NVT", "Q&K"). As another name
// for a brand it counts only in capitals, so it never catches a word in lower
// case. Everyday initials are nobody's name.
const EVERYDAY = new Set(["AI", "IT", "TV", "PC", "OK", "UV", "US", "UK", "EU", "UN", "USA", "UAE", "CEO", "FAQ", "DIY", "GPS", "SUV", "LED", "SPF", "APP", "API", "PDF", "USB", "THE", "AND", "FOR", "NEW", "TOP"]);
export const isInitials = (n) => {
  const s = String(n || "").trim();
  return /^[\p{Lu}\p{N}&.]{2,6}$/u.test(s) && /\p{Lu}/u.test(s) && glue(s).length >= 2 && glue(s).length <= 3 && !EVERYDAY.has(s.replace(/[.&]/g, ""));
};
// One letter in either case, for a pattern that has to tell capitals apart elsewhere.
const eitherCase = (pat) => pat.replace(/\\.|\[[^\]]*\]|\p{L}/gu, (c) => {
  if (c.length > 1 && (c[0] === "\\" || c[0] === "[")) return c;
  const u = c.toUpperCase(), l = c.toLowerCase();
  return u !== l && [...u].length === 1 && [...l].length === 1 ? `[${l}${u}]` : c;
});

/** The pattern for one name, without its edges. */
function namePattern(n) {
  const raw = toks(n);
  if (!raw.length) return "";
  const parts = [];
  let joinNext = false;
  for (const t of raw) {
    if (CONNECT.has(t)) { joinNext = true; continue; }
    const word = raw.length === 1 && t.length >= GLUE_MIN && !/\d/.test(t)
      ? [...t].map(letter).join(SEP) // a glued name may be written with spaces
      : [...t].map(letter).join("");
    if (parts.length) parts.push(joinNext ? JOIN : "[\\s\\-.]*");
    parts.push(word);
    joinNext = false;
  }
  return parts.join("");
}

const CACHE = new Map();
/**
 * One RegExp for all of a brand's names, longest first, as whole words in
 * any script. `flags` gains "u". A "g" or "y" pattern is handed out fresh.
 */
export function brandRe(b, flags = "i") {
  const names = brandNames(b);
  const typed = glue(typeof b === "string" ? b : b && b.name);
  const caps = new Set(names.filter((n) => isInitials(n) && glue(n) !== typed));
  let f = flags.includes("u") ? flags : flags + "u";
  const mixed = caps.size > 0 && f.includes("i"); // these names in capitals, the rest in any case
  if (mixed) f = f.replace("i", "");
  const key = f + (mixed ? "\u0002" : "") + "\u0000" + names.join("\u0001");
  let re = CACHE.get(key);
  if (!re) {
    const pat = (n) => (!mixed ? namePattern(n) : caps.has(n) ? n.replace(/\./g, "").split("").map(esc).join("\\.?") : eitherCase(namePattern(n)));
    const pats = [...new Set(names.map(pat).filter(Boolean))].sort((a, c) => c.length - a.length);
    re = pats.length ? new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${pats.join("|")})(?![\\p{L}\\p{N}\\p{M}_])`, f) : /(?!)/u;
    if (CACHE.size > 5000) CACHE.clear();
    CACHE.set(key, re);
  }
  return /[gy]/.test(f) ? new RegExp(re) : re;
}

/**
 * The text with the brand's look-alikes blanked out, every index kept: with
 * "Fig Orchard Records" listed as another company (b.not), that phrase is not
 * a mention of "Fig Orchard".
 */
export function withoutLookalikes(text, b) {
  const not = b && Array.isArray(b.not) ? b.not : [];
  if (!not.length || !text) return String(text || "");
  return String(text).replace(brandRe({ name: not[0], aliases: not.slice(1) }, "gi"), (m) => " ".repeat(m.length));
}

/** Does `text` name the brand under any of its names? */
export function namesBrand(text, b) {
  return !!text && brandRe(b).test(withoutLookalikes(text, b));
}

/** Every place the brand is named in `text`. */
export function brandHits(text, b) {
  return text ? [...withoutLookalikes(text, b).matchAll(brandRe(b, "gi"))] : [];
}

/** Does a product card belong to the brand? Its name starts with one of the brand's names. */
export function cardOfBrand(p, b) {
  const name = withoutLookalikes(String((p && p.name) || "").trim(), b);
  if (!name || !b) return false;
  const m = brandRe(b, "iy");
  m.lastIndex = 0;
  return m.test(name);
}

/** Is `name` (a detector's brand, a card's brand) one of the brand's names? Spaces ignored. */
export function isBrandName(name, b) {
  const k = glue(name);
  return !!k && brandNames(b).some((n) => glue(n) === k);
}

/**
 * For a quick "could this text hold it" test against the text with every
 * space and mark taken out: each name's longest word, glued ("&" and "and"
 * left out, as the text may write either).
 */
export function brandKeys(b) {
  return [...new Set(brandNames(b).map((n) => toks(n).filter((t) => !CONNECT.has(t)).map(glue).sort((x, y) => y.length - x.length)[0]).filter(Boolean))];
}

/* ---------- the maker of a card nobody tracks (1.4.0) ---------- */

const plainKey = (s) => normName(String(s || "").normalize("NFD").replace(/\p{M}/gu, ""));

/**
 * Whose card is it? A tracked brand; else the maker the engine's own data
 * names; else a brand its answer names at the start of the title; else "".
 * The exports used to print the title's first word, so 530 cards of one
 * campaign were made by "The" and 112 by "Be" (21 Dec 2026). An honest blank
 * beats a wrong name.
 */
export function cardMaker(p, { brands = [], mentions = [] } = {}) {
  const b = brands.find((x) => cardOfBrand(p, x));
  if (b) return b.name;
  const named = mentions.map((m) => String((m && m.brand) || m || "").trim()).filter(Boolean)
    .sort((x, y) => y.length - x.length).find((n) => cardOfBrand(p, n));
  const said = String((p && p.brand) || "").trim();
  // The answer's fuller name wins over a first word the adapter cut from the title.
  if (named && (!said || plainKey(named).startsWith(plainKey(said)))) return named;
  if (!said || /^(?:the|a|an|la|le|el)$/i.test(said)) return named || "";
  const own = brands.find((x) => isBrandName(said, x));
  return own ? own.name : said;
}

/** One spelling per name ("ZENTO" / "Zento", "Émile" / "Emile"), as most often written. */
export function oneSpelling(names) {
  const by = new Map();
  for (const n of names) {
    if (!n) continue;
    const k = plainKey(n).replace(/\s+/g, "");
    if (!by.has(k)) by.set(k, new Map());
    by.get(k).set(n, (by.get(k).get(n) || 0) + 1);
  }
  const pick = new Map([...by].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]]));
  return (n) => (n ? pick.get(plainKey(n).replace(/\s+/g, "")) || n : "");
}
