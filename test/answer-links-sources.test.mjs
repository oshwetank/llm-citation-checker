/*
 * answer-links-sources.test.mjs — a site the answer links to is a cited source (1.2.0, lib/answerLinks.js).
 *
 * Found by comparing ChatGPT's own "View sources" list with what was captured
 * (10 Dec 2026): links the answer wrote itself ("**[Tool](https://tool.example/)**")
 * were in no source list. Made-up answers and sites.
 */
import { answerLinks, addAnswerLinks, linksFromHtml, withoutLocation } from "../src/lib/answerLinks.js";
import { makeSource } from "../src/schema.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nLinks the answer writes");
{
  const text = "**[Kovonote](https://www.kovonote.example/)** is good.\n\n**[Vaultly](https://vaultly.example/?utm_source=chatgpt.com)**\n"
    + "See [the map](https://www.google.com/maps/place/x) and [a hotel](https://www.google.com/travel/search?q=a).\n"
    + "[Wiki](https://en.wikipedia.org/wiki/Crayon_(art)) and [local](http://192.168.0.1/x) and [js](javascript:alert(1)).";
  const l = answerLinks(text);
  check("two product sites and Wikipedia are read", l.length === 3, JSON.stringify(l));
  check("bold markers dropped from the link text", l[0] && l[0].text === "Kovonote", l[0] && l[0].text);
  check("Wikipedia link with parentheses kept whole", l.some((x) => x.url === "https://en.wikipedia.org/wiki/Crayon_(art)"));
  check("Google Maps / Travel are not counted", !l.some((x) => /google/.test(x.host)));
  check("private address and javascript: are not counted", !l.some((x) => /192\.168|javascript/.test(x.url)));
}

console.log("\nAdded to the record's sources");
{
  const rec = {
    answerText: "Try **[Kovonote](https://www.kovonote.example/)** or [Vaultly](https://vaultly.example/a) — see [review](https://reviewsite.example/x).",
    sources: [{ url: "https://reviewsite.example/other", domain: "reviewsite.example", title: "Review", outcome: "cited", type: "citation", platformSpecific: {} }],
  };
  const n = addAnswerLinks(rec);
  check("two new sites added", n === 2, n);
  check("they count as cited", rec.sources.filter((s) => s.outcome === "cited").length === 3);
  check("a site already in the sources keeps the engine's own entry", rec.sources.filter((s) => s.domain === "reviewsite.example").length === 1);
  check("marked as the answer's own link", rec.sources[1].platformSpecific.refType === "answer-link");
  check("running it again adds nothing", addAnswerLinks(rec) === 0);
  const none = { answerText: "No links here.", sources: [] };
  check("no links: sources untouched", addAnswerLinks(none) === 0 && none.sources.length === 0);
  const noSrc = { answerText: "[Site](https://site.example/)" };
  check("a record without a sources list gets one", addAnswerLinks(noSrc) === 1 && noSrc.sources.length === 1);
  check("bad input is ignored", addAnswerLinks(null) === 0 && addAnswerLinks({}) === 0);
}

console.log("\nLinks in an answer's HTML (AI Mode)");
{
  const html = '<p>Around ₹88 at <a class="x" href="https://www.shopkart.example/p/1?source=ads&amp;city=Sometown&amp;pin=123456"><span>ShopKart</span><!--TgQPHd|||k|[["https://www.shopkart.example/p/1"]]--></a>'
    + ' and <a href="https://www.google.com/goto?url=https%3A%2F%2Fkidstore.example%2Fp&amp;x=1">KidStore</a>'
    + ' <a href="https://www.google.com/search?q=x">More</a> <a href="https://img.example/1.png"><img src=x></a></p>';
  const l = linksFromHtml(html);
  check("a shop link with a data island inside it is read", l[0] && l[0].host === "shopkart.example" && l[0].text === "ShopKart", JSON.stringify(l));
  check("the reader's town and postcode are dropped from the link", l[0] && !/city=|pin=/.test(l[0].url) && /source=ads/.test(l[0].url), l[0] && l[0].url);
  check("a Google redirect is opened to its page", l.some((x) => x.url === "https://kidstore.example/p"));
  check("Google's own links and picture-only links are left out", l.length === 2, l.length);
  check("withoutLocation leaves other links alone", withoutLocation("https://a.example/x?q=1") === "https://a.example/x?q=1");
  const rec = { sources: [] };
  check("HTML links are added as cited sources", addAnswerLinks(rec, l) === 2 && rec.sources.every((s) => s.outcome === "cited"));
}

{
  console.log("\nevery saved source link (1.2.0)");
  check("an engine source link loses the town and postcode", makeSource({ url: "https://shop.example/p?id=3&city=Town&pin=110001" }).url === "https://shop.example/p?id=3");
  check("a link with no location is kept as it was", makeSource({ url: "https://a.example/x?q=1#top" }).url === "https://a.example/x?q=1#top");
  check("a non-web link is still refused", makeSource({ url: "javascript:alert(1)" }).url === null);
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
