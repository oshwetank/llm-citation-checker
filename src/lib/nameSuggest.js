/*
 * nameSuggest.js — other names for tracked brands, found in a campaign's own
 * answers (1.4.0).
 *
 * Engines write brands their own way: a rival saved as its website's words
 * ("x meadows") is written "X" or "X SkinJoy" in the answers, and every one
 * of those went uncounted. The answers already hold the spellings, so after a
 * run the board offers them: "Is X the same brand as x meadows?". One click
 * adds the name, and because counts are worked out from the stored answers,
 * every past run is counted again with it. Nothing is added without a click,
 * and a "No" is remembered.
 *
 * A name is offered for a tracked brand when the detector found it in the
 * answers (or a product card starts with it), the brand's names don't already
 * match it, no other tracked brand's do, and it shares the brand's first word
 * (three letters or more) or its letters run into the brand's.
 */
import { brandNames, namesBrand, cardOfBrand } from "./brandNames.js";
import { brandsOf } from "./brandVerdict.js";

const normName = (s) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const glue = (s) => normName(s).replace(/\s+/g, "");
const firstWord = (s) => normName(s).split(" ").filter((w) => w !== "the")[0] || "";

/** The key a "No" is remembered under. */
export const rejectKey = (brand, name) => `${glue(brand)}|${glue(name)}`;

function tracked(profile) {
  const out = [];
  if (profile?.brand?.name) out.push({ name: profile.brand.name, aliases: profile.brand.aliases || [], not: profile.brand.not, isOwn: true });
  for (const c of profile?.competitors || []) if (c && c.name) out.push({ name: c.name, aliases: c.aliases || [] });
  return out;
}

const exactly = (cand, b) => brandNames(b).some((n) => glue(n) === glue(cand));

export function related(cand, b, names = brandNames(b)) {
  const fc = firstWord(cand);
  const gc = glue(cand);
  for (const n of names) {
    const fn = firstWord(n);
    if (fc.length >= 3 && fc === fn) return true;
    // Letters that run into the brand's: "The Fig Co" for "the figco".
    // A short stub ("Green" of "greenlantern") is not enough: most of the name.
    const gn = glue(n);
    if (gc === gn) return true;
    if (gc.length >= 5 && gn.startsWith(gc) && gc.length >= gn.length * 0.6) return true;
    if (gn.length >= 5 && gc.startsWith(gn)) return true;
  }
  return false;
}

/**
 * Suggested names: [{ brand, name, answers, cards }], most found first.
 * records: the campaign's answers; profile: its saved campaign.
 */
export function nameSuggestions(records, profile, { limit = 6, min = 2 } = {}) {
  const brands = tracked(profile);
  if (!brands.length) return [];
  const rejected = new Set(profile.namesRejected || []);
  const trackedNames = brands.map((b) => b.name);
  // Settled already: its product lines, and other companies with a similar name.
  const settled = new Set([...((profile.brand && profile.brand.lines) || []), ...((profile.brand && profile.brand.not) || [])].map(glue));
  // Every spelling the detector found, and the leading word of product cards.
  const spelled = new Map(); // glue -> as written
  // The first spelling seen, unless it shouts: "The Fig Co" over "THE FIG CO".
  const caps = (x) => x === x.toUpperCase();
  const keep = (n) => { const k = glue(n); const was = spelled.get(k); if (k && (!was || (caps(was) && !caps(n)))) spelled.set(k, n); };
  for (const rec of records || []) {
    for (const m of brandsOf(rec, trackedNames)) {
      const n = String((m && m.brand) || "").trim();
      if (n && n.length <= 40) keep(n);
    }
    for (const p of rec.products || []) {
      const w = String((p && p.name) || "").trim().split(/\s+/);
      const lead = /^the$/i.test(w[0] || "") ? 1 : 0;
      for (const n of [w.slice(0, lead + 1), w.slice(0, lead + 2), w.slice(0, lead + 3)].map((x) => x.join(" "))) {
        const s = String(n || "").replace(/[,:;()]+$/, "");
        if (s) keep(s);
      }
    }
  }
  const byBrand = new Map();
  for (const b of brands) {
    const cands = [];
    const names = brandNames(b);
    for (const name of spelled.values()) {
      if (glue(name).length < 3 || settled.has(glue(name)) || namesBrand(name, b)) continue;
      if (rejected.has(rejectKey(b.name, name))) continue;
      if (brands.some((o) => o !== b && namesBrand(name, o))) continue;
      if (!related(name, b, names)) continue;
      cands.push(name);
    }
    // A spelling of the whole name wins over its stubs ("The Fig Co", not "The Fig").
    const whole = cands.filter((c) => exactly(c, b)).map(glue);
    const pool = cands.filter((c) => !whole.some((w) => w !== glue(c) && w.startsWith(glue(c))));
    cands.length = 0;
    cands.push(...pool);
    // The shortest name first: "X" already finds "X SkinJoy".
    cands.sort((x, y) => glue(x).length - glue(y).length);
    const kept = [];
    for (const c of cands) if (!kept.some((k) => namesBrand(c, k))) kept.push(c);
    byBrand.set(b, kept);
  }
  const out = [];
  for (const [b, names] of byBrand) {
    for (const name of names) {
      let answers = 0, cards = 0;
      for (const rec of records || []) {
        // Only what the brand's names don't already find.
        const inAnswer = brandsOf(rec, trackedNames).some((m) => { const t = String((m && m.brand) || ""); return namesBrand(t, name) && !namesBrand(t, b); });
        const nCards = (rec.products || []).filter((p) => cardOfBrand(p, name) && !cardOfBrand(p, b)).length;
        if (inAnswer) answers++;
        cards += nCards;
      }
      if (answers + cards >= min) out.push({ brand: b.name, isOwn: !!b.isOwn, name, answers, cards });
    }
  }
  out.sort((x, y) => (y.answers + y.cards) - (x.answers + x.cards));
  return out.slice(0, limit);
}

/**
 * The campaign with `name` added to (or removed from) a tracked brand's
 * names, or a suggestion turned down. Returns { profile, change } or { error }.
 */
export function setBrandName(profile, brand, name, { remove = false, reject = false } = {}, at = Date.now()) {
  const n = String(name || "").replace(/\s+/g, " ").trim();
  if (!n || n.length > 60) return { error: "No name given." };
  if (reject) {
    const k = rejectKey(brand, n);
    const list = profile.namesRejected || [];
    return { profile: { ...profile, namesRejected: list.includes(k) ? list : list.concat(k) }, change: null };
  }
  const key = glue(brand);
  const isOwn = glue(profile?.brand?.name) === key;
  const comp = isOwn ? null : (profile.competitors || []).find((c) => glue(c.name) === key);
  if (!isOwn && !comp) return { error: "That brand isn't tracked in this campaign." };
  const target = isOwn ? profile.brand : comp;
  if (!remove && glue(target.name) === glue(n)) return { profile, change: null };
  const others = [isOwn ? null : profile.brand, ...(profile.competitors || []).filter((c) => c !== comp)].filter(Boolean);
  if (!remove && others.some((o) => glue(o.name) === glue(n) || (o.aliases || []).some((a) => glue(a) === glue(n)))) {
    return { error: `${n} is already a name of another tracked brand.` };
  }
  const was = target.aliases || [];
  const aliases = remove ? was.filter((a) => glue(a) !== glue(n)) : (was.some((a) => glue(a) === glue(n)) ? was : was.concat(n));
  if (aliases.length === was.length) return { profile, change: null };
  const nextTarget = { ...target, aliases };
  const next = isOwn
    ? { ...profile, brand: nextTarget }
    : { ...profile, competitors: profile.competitors.map((c) => (c === comp ? nextTarget : c)) };
  const change = { at, kind: remove ? "name-removed" : "name-added", name: n, brand: target.name };
  if (profile.locked) next.changes = [...(profile.changes || []), change];
  return { profile: next, change };
}
