/*
 * Site and brand icons (1.2.1). Run: node test/site-icons.test.mjs
 *
 * Asked: use the icons the AI answers carry to show the logos of the sites and
 * brands. Pure parts: which site is a brand's own, the icon's address, the
 * letter badge, and the AI Mode / AI Overview site chips that link a name to
 * its site (seen in captures of 20 Dec 2026). Brand and site names are made up.
 */
import { islands, readIslands } from "../src/lib/aiModeStream.js";
import { brandSiteFor, brandOwnsDomain, iconSrc, badgeFor, iconsOn, ICONS_KEY } from "../src/lib/siteIcons.js";

let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };

console.log("\nSite chips in AI Mode and AI Overviews");
// The chip as Google sends it: [page title, "", site, favicon, "", uuid, …].
const chip = (title, site, uuid) => `<!--TgQPHd|||kB0Yic;u9afN;kEV45c|[[["${title}","","${site}","https://encrypted-tbn1.gstatic.com/faviconV2?url\\u003dhttps://${site}\\u0026client\\u003dAIM","","${uuid}",[[1,2,3]]]]]-->`;
const card = `<!--TgQPHd|||kB0Yic|[["The 9 best tools","A snippet.","https://encrypted-tbn3.gstatic.com/faviconV2?url=https://reviews.example","https://reviews.example",["Reviews Example"],"https://reviews.example/best-tools"]]-->`;
const html = `<div>${chip("Zento Hub - Software for teams", "zento.example", "b498ee06-9874-477b-b418-fb07006cf840")}${chip("Kovo | Writing platform", "kovo.example", "37047f79-5f9a-406b-93c4-33c2b3273bb4")}${card}</div>`;
const isl = readIslands(islands(html).islands);
check("both site chips are read", JSON.stringify((isl.brandSites || []).map((c) => c.domain)) === JSON.stringify(["zento.example", "kovo.example"]), JSON.stringify(isl.brandSites));
check("a source card is not a site chip", !(isl.brandSites || []).some((c) => c.domain === "reviews.example"));
check("the source card is still a source", isl.sources.length === 1 && isl.sources[0].url === "https://reviews.example/best-tools", JSON.stringify(isl.sources));

console.log("\nA brand's own site");
const rec = {
  platformSpecific: { brandSites: [{ domain: "zento.example" }, { domain: "kovo.example" }] },
  sources: [{ url: "https://reviews.example/best-tools", domain: "reviews.example" }, { url: "https://www.nimbli.example/", domain: "www.nimbli.example" }],
};
check("a chip names the brand's site (first word: \"Zento Hub Pro\" → zento.example)", brandSiteFor("Zento Hub Pro", rec) === "zento.example", brandSiteFor("Zento Hub Pro", rec));
check("the same name in capitals", brandSiteFor("KOVO", rec) === "kovo.example");
check("a cited page on the brand's own domain counts", brandSiteFor("Nimbli", rec) === "nimbli.example");
check("no site is guessed for a brand the answer doesn't link", brandSiteFor("Arlo Desk", rec) === null);
check("a short first word doesn't claim a site (\"The Desk\" ≠ the.example)", !brandOwnsDomain("The Desk", "the.example"));
check("a name inside a longer site name doesn't count from the middle", !brandOwnsDomain("Pine", "bigpinestore.example"));

console.log("\nIcon address and letter badge");
const src = iconSrc("www.zento.example", 16);
check("the icon comes from Google's icon service, by address", /^https:\/\/t3\.gstatic\.com\/faviconV2\?/.test(src) && /url=https:\/\/zento\.example&/.test(src), src);
check("asked at twice the drawn size", /size=32$/.test(src) && /size=64$/.test(iconSrc("zento.example", 20)));
check("no address for something that isn't a domain", iconSrc("not a site", 16) === null && iconSrc("", 16) === null);
const b1 = badgeFor("zento.example"), b2 = badgeFor("zento.example");
check("a badge is the first letter", b1.letter === "Z" && badgeFor("Kovo").letter === "K");
check("the same name always gets the same colour", b1.bg === b2.bg && /^#[0-9A-F]{6}$/i.test(b1.bg));

console.log("\nThe switch");
const mem = (v) => ({ getItem: (k) => (k === ICONS_KEY ? v : null) });
check("on unless turned off", iconsOn(mem(null)) && !iconsOn(mem("off")));
check("unreadable storage: on", iconsOn({ getItem() { throw new Error("blocked"); } }));

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1); }
console.log("\nALL PASSED");
