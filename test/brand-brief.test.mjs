/*
 * brand-brief.test.mjs — the brand brief and the board's name suggestions (1.4.0).
 *
 * The brief asks the brand's site and the engines for the brand's other
 * names and rivals before the first run; the board offers names the answers
 * use after a run. Every name here is made up.
 *
 * On 1.3.0 this fails at once: lib/brandBrief.js and lib/nameSuggest.js
 * don't exist, and the worker has no brand-brief or geo-brand-name message.
 */
import { readFileSync } from "node:fs";
import { briefPrompt, parseBriefReply, siteFacts, siteNames, mergeBrief, hostOf, isAmbiguous } from "../src/lib/brandBrief.js";
import { nameSuggestions, setBrandName, rejectKey } from "../src/lib/nameSuggest.js";
import { makeProfile, profileChanges, changeText, brandPresence } from "../src/lib/geo.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nthe question and its reply");
const q = briefPrompt({ name: "Fig Orchard", url: "https://www.figorchard.in/shop" });
check("the question names the brand and its site", q.includes('"Fig Orchard"') && q.includes("figorchard.in") && /only one JSON object/.test(q));
check("hosts are read from what was typed", hostOf("www.figorchard.in") === "figorchard.in" && hostOf("https://a.b.co/x") === "a.b.co" && hostOf("") === "");
const reply = 'Sure! Here it is:\n```json\n{"brand":"Fig Orchard","otherNames":["Fig","FigOrchard","https://spam.example"],"productLines":["Fig SkinLovers","Body Mists"],"categories":[{"category":"Skincare","competitors":[{"name":"Salt & Stone","website":"https://www.saltandstone.com/"},{"name":"Maple Leaf","website":"mapleleaf.in"},],}]}\n```\nHope this helps.';
const d1 = parseBriefReply(reply);
check("JSON is found among prose and fences, trailing commas allowed", d1 && d1.brand === "Fig Orchard" && d1.categories.length === 1, JSON.stringify(d1));
check("names with links are dropped", d1 && !d1.otherNames.some((n) => /http/.test(n)) && d1.otherNames.length === 2);
check("rivals' sites are reduced to hosts", d1 && d1.categories[0].competitors[0].url === "saltandstone.com");
check("a reply without JSON gives nothing", parseBriefReply("I can't help with that.") === null && parseBriefReply("{not json") === null);
check("engine cite markers don't break it", parseBriefReply('{"brand":"X Co"[[cite:https://a.com]]}')?.brand === "X Co");

console.log("\nthe brand's own site");
const html = `<html><head><title>Fig Orchard India | Natural Skincare &amp; Body Care</title>
<meta property="og:site_name" content="Fig Orchard"><meta name="description" content="Plant-based body care.">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"Fig Orchard Pvt Ltd","alternateName":["FO Naturals"]}]}</script></head></html>`;
const f = siteFacts(html, "figorchard.in");
check("site name, structured data and the title's brand part are read", ["Fig Orchard", "Fig Orchard Pvt Ltd", "FO Naturals", "Fig Orchard India"].every((n) => f.names.includes(n)), JSON.stringify(f.names));
check("the title's other parts are not names", !f.names.some((n) => /Skincare/.test(n)));
check("the description is kept", f.description === "Plant-based body care.");
check("a rival's site carries its name", siteNames('<title>Salt &amp; Stone — Shop</title>', "saltandstone.com", "Salt & Stone"));
check("a parked page doesn't", !siteNames("<title>This domain is for sale</title>", "maplexyz.com", "Maple Leaf"));

console.log("\neverything found, merged");
const d2 = parseBriefReply('{"brand":"Fig Orchard","otherNames":["FO"],"productLines":["Body Mists"],"categories":[{"category":"Skincare","competitors":[{"name":"Salt and Stone","website":"saltandstone.com"},{"name":"Cedar House","website":"cedarhouse.in"},{"name":"Fig Orchard"}]}]}');
const m = mergeBrief({ brand: { name: "figorchard", url: "figorchard.in" }, site: f, replies: [{ engine: "chatgpt", data: d1 }, { engine: "gemini", data: d2 }] });
const nm = (n) => m.names.find((x) => x.name === n);
check("the typed name isn't offered back", !m.names.some((x) => x.name.replace(/\s/g, "").toLowerCase() === "figorchard"), JSON.stringify(m.names.map((x) => x.name)));
check("each name keeps where it came from", nm("Fig") && nm("Fig") .sources.join() === "chatgpt" && nm("FO Naturals") && nm("FO Naturals").sources.join() === "site");
check("a short name starts unticked", nm("FO") && nm("FO").on === false && isAmbiguous("FO") && !isAmbiguous("Fig Co"));
check("a product line isn't a name", !nm("Fig SkinLovers") && m.lines.some((l) => l.name === "Fig SkinLovers"));
const rv = (n) => m.rivals.find((x) => x.name === n);
check("a rival both engines name is ticked, once ('&' = 'and')", rv("Salt & Stone") && rv("Salt & Stone").sources.length === 2 && rv("Salt & Stone").on && !rv("Salt and Stone"), JSON.stringify(m.rivals));
check("a rival one engine names starts unticked", rv("Cedar House") && rv("Cedar House").on === false && rv("Maple Leaf").on === false);
check("the brand itself is never its own rival", !rv("Fig Orchard"));

console.log("\nnames the answers use, after a run");
const camp = makeProfile({ name: "c", locked: true, brand: { name: "figorchard", url: "figorchard.in" }, competitors: [{ name: "quincy meadows", url: "quincymeadows.com" }, { name: "salt and stone" }] });
const recs = [
  { brandMentions: [{ brand: "Quincy" }, { brand: "Salt & Stone" }], products: [{ name: "Quincy SkinJoy Rumba Mist" }, { name: "Quincy SkinJoy Vanilla" }] },
  { brandMentions: [{ brand: "Quincy SkinJoy" }, { brand: "Fig Orchard" }], products: [{ name: "Fig Orchard Body Butter" }] },
  { brandMentions: [{ brand: "Quincy" }, { brand: "Lotus Grove" }], products: [] },
];
const sg = nameSuggestions(recs, camp);
const qy = sg.find((x) => x.name === "Quincy");
check("a short form is offered for the rival it belongs to", qy && qy.brand === "quincy meadows" && qy.answers >= 2 && qy.cards === 2, JSON.stringify(sg));
check("the shorter name stands for the longer ('Quincy' covers 'Quincy SkinJoy')", !sg.some((x) => x.name === "Quincy SkinJoy"));
check("names already counted aren't offered", !sg.some((x) => /Fig Orchard|Salt/.test(x.name)));
check("unrelated brands aren't offered", !sg.some((x) => x.name === "Lotus Grove"));

const ans = { answerText: "Quincy has a mist.", sources: [] };
const before = brandPresence(ans, [camp.competitors[0]])[0];
const r1 = setBrandName(camp, "quincy meadows", "Quincy");
const camp2 = makeProfile(r1.profile);
check("yes adds the name to that rival", camp2.competitors[0].aliases && camp2.competitors[0].aliases[0] === "Quincy");
check("and the answers count it", !before.present && brandPresence({ ...ans }, [camp2.competitors[0]])[0].present);
check("a locked campaign logs it", camp2.changes.some((c) => c.kind === "name-added" && c.name === "Quincy") && changeText(camp2.changes.at(-1)) === "Counted Quincy as quincy meadows");
check("it isn't offered again", !nameSuggestions(recs, camp2).some((x) => x.name === "Quincy"));
check("another brand's name is refused", !!setBrandName(camp2, "figorchard", "Quincy").error && !!setBrandName(camp2, "nobody", "X").error);
const camp3 = makeProfile(setBrandName(camp, "quincy meadows", "Quincy", { reject: true }).profile);
check("no is remembered and not offered again", camp3.namesRejected.includes(rejectKey("quincy meadows", "Quincy")) && !nameSuggestions(recs, camp3).some((x) => x.name === "Quincy"));
const camp4 = makeProfile(setBrandName(camp2, "quincy meadows", "Quincy", { remove: true }).profile);
check("a name can be removed", !camp4.competitors[0].aliases && camp4.changes.some((c) => c.kind === "name-removed"));

console.log("\nsetup edits are logged too");
const ch = profileChanges(camp, makeProfile({ ...camp, brand: { ...camp.brand, aliases: ["Fig"], lines: ["Body Mists"] } }));
check("a name typed in setup is logged", ch.some((c) => c.kind === "name-added" && c.name === "Fig" && c.brand === "figorchard"), JSON.stringify(ch));
check("product lines are kept on the brand", makeProfile({ brand: { name: "a", lines: ["x", "x", ""] } }).brand.lines.join() === "x");

console.log("\nwired in");
const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
const panel = readFileSync(new URL("../ui/panel.js", import.meta.url), "utf8");
check("the worker answers the brief and name messages", ["brand-brief-start", "brand-brief-status", "geo-brand-name"].every((t) => bg.includes(`case "${t}"`)) && /nameSuggestions: nameSuggestions\(recs, profile\)/.test(bg));
check("setup keeps names when it saves", /aliases: \[\.\.\.brandAliases\]/.test(panel) && /aliases: \[\.\.\.\(c\.aliases \|\| \[\]\)\]/.test(panel));
check("the board offers the names", panel.includes("r.nameSuggestions") && panel.includes('type: "geo-brand-name"'));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
