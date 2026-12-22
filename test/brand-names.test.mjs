/*
 * brand-names.test.mjs — a tracked brand is found under all its names (1.4.0).
 *
 * An owner's campaign (21 Dec 2026, 1,000 answers) had its brand typed as
 * one glued word and some rivals as their web addresses split into words.
 * 1.3.0 looked for each name letter for letter, so the brand's own product
 * cards, images, stores, cited pages and searches all read 0, and a rival
 * saved as "x and y" never matched "X & Y". The names below are made up in
 * the same shapes.
 *
 * On 1.3.0 this fails from the first check: src/lib/brandNames.js doesn't
 * exist, and the board and export find none of these.
 */
import { brandNames, namesBrand, cardOfBrand, isBrandName } from "../src/lib/brandNames.js";
import { brandPresence, makeProfile, trackedBrandsOf } from "../src/lib/geo.js";
import { campaignFacts, RAW } from "../src/lib/campaignXlsx.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nnames that follow from the typed one");
check("a glued name is found written with spaces", namesBrand("Try The Green Lantern Co today", "thegreenlanternco"));
check("and without its leading The", namesBrand("Green Lantern Co has a sale", "thegreenlanternco"), JSON.stringify(brandNames("thegreenlanternco")));
check("spaces either way", namesBrand("Mapleleaf body wash", "maple leaf") && namesBrand("Maple Leaf body wash", "mapleleaf"));
check("& and 'and' are the same", namesBrand("Salt & Stone serum", "salt and stone") && namesBrand("Salt and Stone serum", "Salt & Stone"));
check("a trailing market word may be left out", namesBrand("Cedar House Soundarya cream", "cedar house india"));
check("not inside another word", !namesBrand("nocedar shopping here", "thecedarshopco") && !namesBrand("thegreenlanterncomedy", "thegreenlanternco"));
check("a short name is not taken apart", brandNames("Fig").length === 1 && !namesBrand("F ig", "Fig"));
check("the detector's name matches, spaces ignored", isBrandName("The Green Lantern Co", "thegreenlanternco"));

console.log("\naliases the user (or the brand brief) adds");
const profile = makeProfile({ name: "c", brand: { name: "thegreenlanternco", url: "thegreenlanternco.in" }, competitors: [{ name: "fig orchard", url: "figorchard.com", aliases: ["Fig", "Fig SkinLovers"] }, { name: "salt and stone" }] });
check("the profile keeps them", JSON.stringify(profile.competitors[0].aliases) === JSON.stringify(["Fig", "Fig SkinLovers"]));
check("a brand without aliases stores none", !("aliases" in profile.competitors[1]) && !("aliases" in profile.brand));
const brands = trackedBrandsOf(profile);
check("tracked brands carry them", brands[1].aliases && brands[1].aliases.includes("Fig"));
check("a card under an alias is the brand's", cardOfBrand({ name: "Fig SkinLovers Vanilla Body Mist" }, brands[1]));

console.log("\nan answer");
const rec = {
  answerText: "Picks: Fig, Salt & Stone and The Green Lantern Co. The Green Lantern Co Vegan Shea is the richest.",
  brandMentions: [], sources: [{ domain: "thegreenlanternco.in", outcome: "cited" }],
};
const pres = brandPresence(rec, brands);
const by = Object.fromEntries(pres.map((p) => [p.name, p]));
check("your brand, typed glued, is named twice", by.thegreenlanternco.mentions === 2 && by.thegreenlanternco.present, JSON.stringify(by.thegreenlanternco));
check("a rival under its alias is named", by["fig orchard"].present && by["fig orchard"].mentions === 1, JSON.stringify(by["fig orchard"]));
check("a rival written with & is named", by["salt and stone"].present && by["salt and stone"].firstIndex === rec.answerText.indexOf("Salt"), JSON.stringify(by["salt and stone"]));

console.log("\nthe export's tables");
const capture = {
  id: "r1", platform: "chatgpt", capturedAt: Date.UTC(2026, 11, 20), answerText: rec.answerText, brandMentions: [], sources: [
    { domain: "beautyblog.example", url: "https://beautyblog.example/x", title: "The Green Lantern Co review", outcome: "cited" },
  ],
  products: [{ name: "The Green Lantern Co Moringa Mist", merchant: "The Green Lantern Co · Amazon.in" }, { name: "Fig SkinLovers Mist", merchant: "Nykaa" }],
  images: [{ url: "https://images.openai.com/a.jpg", title: "The Green Lantern Co Moringa Mist bottle" }],
  fanout: { search: ["green lantern co body mist price"] },
  geo: { profileId: profile.id, runId: "run1", promptId: "p1", tags: [] },
};
const F = campaignFacts({ profile, prompts: [{ id: "p1", text: "best body mist" }], runs: [{ id: "run1", startedAt: Date.UTC(2026, 11, 20) }], records: [capture], brands });
const rows = (k) => (Array.isArray(F[k]) ? { rows: F[k], cols: RAW.find((d) => d.key === k).cols } : null);
const P = rows("P"), I = rows("I"), O = rows("O"), Q = rows("Q"), S = rows("S");
const cell = (t, r, name) => r[t.cols.indexOf(name)];
check("the tables are there", !!(P && I && O && Q && S), Object.keys(F).join());
if (P && I && O && Q && S) {
  check("your card is yours", P.rows.some((r) => cell(P, r, "Yours") === 1 && /Green Lantern/.test(cell(P, r, "Product"))), JSON.stringify(P.rows.map((r) => [cell(P, r, "Brand"), cell(P, r, "Yours")])));
  check("the rival's card is under the rival", P.rows.some((r) => cell(P, r, "Brand") === "fig orchard"));
  check("your image is yours", I.rows.some((r) => cell(I, r, "Yours") === 1));
  check("your own store is yours", O.rows.some((r) => cell(O, r, "Your store") === 1 && /Green Lantern/.test(cell(O, r, "Store"))), JSON.stringify(O.rows));
  check("a search naming you names you", Q.rows.some((r) => cell(Q, r, "Names you") === 1));
  check("a cited page naming you names you", S.rows.some((r) => cell(S, r, "Names you") === 1), JSON.stringify(S.rows.map((r) => cell(S, r, "Names you"))));
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
