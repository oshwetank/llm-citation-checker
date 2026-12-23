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
import { briefPrompt, isBriefPrompt, parseBriefReply, siteFacts, siteNames, mergeBrief, hostOf, isAmbiguous, sameSite, keptBrief, pruneBriefs, KEEP_DAYS } from "../src/lib/brandBrief.js";
import { nameSuggestions, setBrandName, rejectKey } from "../src/lib/nameSuggest.js";
import { sortedNames } from "../src/lib/brandVerdict.js";
import { namesBrand, cardOfBrand } from "../src/lib/brandNames.js";
import { makeProfile, profileChanges, changeText, brandPresence, trackedBrandsOf, autoCompetitorsFrom } from "../src/lib/geo.js";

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

console.log("\nthe question gives nothing away, and is known as setup");
check("it doesn't say who asks or why", !/\b(?:I'm|I am|my|tracking|campaign)\b/i.test(q));
check("the campaign's rivals are asked about too", briefPrompt({ name: "a", url: "a.com", rivals: [{ name: "Quincy Meadows" }, "Salt & Stone"] }).includes("include: Quincy Meadows; Salt & Stone"));
check("its reply is recognised however the engine re-spaces the question", isBriefPrompt(q) && isBriefPrompt(q.replace(/\s+/g, "  ")) && !isBriefPrompt("which brand has the best otherNames") && !isBriefPrompt(""));
check("the question read back is no reply", parseBriefReply(q) === null);
check("a website an engine made a link is read", parseBriefReply('{"brand":"X Co","website":"[xco.com](https://xco.com/?utm=1)","categories":[]}').website === "xco.com");

console.log("\nwhat is trusted, in five unlike industries");
const both = (a, b) => [{ engine: "chatgpt", data: { otherNames: [], notToConfuse: [], productLines: [], categories: [], ...a } }, { engine: "gemini", data: { otherNames: [], notToConfuse: [], productLines: [], categories: [], ...b } }];
const comp = (name, url, otherNames) => ({ name, url, ...(otherNames ? { otherNames } : {}) });
const CASES = [
  { what: "bank", brand: { name: "Northgate Union Bank", url: "northgateunion.bank" }, a: { otherNames: ["Northgate", "NGUB", "Union"], notToConfuse: ["Northgate Union Bank Stadium"], productLines: ["Swift Saver"], categories: [{ category: "Savings", competitors: [comp("Harbour Trust", "harbourtrust.com", ["HTB", "Harbour"])] }] },
    b: { otherNames: ["Northgate", "Bluefin"], notToConfuse: ["Northgate Union Bank Stadium"], categories: [{ category: "Savings", competitors: [comp("Harbour Trust Bank", "harbourtrust.com")] }] }, yes: ["Northgate"], no: ["Bluefin", "Union"], not: "Northgate Union Bank Stadium", rival: "Harbour Trust", rivalNames: ["Harbour"] },
  { what: "hotel", brand: { name: "Casa Velmora", url: "velmora.com" }, a: { otherNames: ["Velmora Hotels", "The Palace"], categories: [{ category: "Hotels", competitors: [comp("Ostrava Inn", "ostravainn.com")] }] },
    b: { otherNames: [], categories: [{ category: "Hotels", competitors: [comp("Ostrava Inn", "ostravainn.com")] }] }, yes: ["Velmora Hotels"], no: ["The Palace"], rival: "Ostrava Inn" },
  { what: "software", brand: { name: "Taskwren", url: "taskwren.io" }, a: { otherNames: ["Task Wren", "Wren"], productLines: ["Wren AI"], categories: [{ category: "Projects", competitors: [comp("Plankit", "plankit.com"), comp("Wren AI", "")] }] },
    b: { otherNames: [], website: "taskwren.com", categories: [{ category: "Projects", competitors: [comp("Plankit", "plankit.com")] }] }, yes: [], no: ["Wren"], rival: "Plankit" },
  { what: "clinic", brand: { name: "Dr Osei Dental Care", url: "oseidental.co.uk" }, a: { otherNames: ["Osei Dental", "ODC"] }, b: { otherNames: ["Osei Dental"] }, yes: ["Osei Dental"], no: ["ODC"] },
  { what: "beauty", brand: { name: "figorchard", url: "figorchard.in" }, a: { otherNames: ["Fig Orchard", "Orchard"], categories: [{ category: "Lotions", competitors: [comp("Quincy", "quincymeadows.com", ["Quincy SkinJoy"])] }] }, b: { otherNames: [], categories: [] }, comps: [{ name: "quincy meadows", url: "quincymeadows.com" }], yes: [], no: ["Orchard"], learnt: ["quincy meadows", "Quincy"] },
];
for (const c of CASES) {
  const r = mergeBrief({ brand: c.brand, competitors: c.comps || [], replies: both(c.a, c.b) });
  const n = (x) => r.names.find((y) => y.name === x && y.isOwn);
  check(`${c.what}: names it can stand behind are ticked, guesses aren't`, c.yes.every((x) => n(x) && n(x).on) && c.no.every((x) => !n(x) || !n(x).on), JSON.stringify(r.names));
  if (c.rival) check(`${c.what}: one rival, once, whatever each engine calls it`, r.rivals.length === 1 && r.rivals[0].name === c.rival && r.rivals[0].on && (c.rivalNames || []).every((x) => r.rivals[0].aliases.includes(x)), JSON.stringify(r.rivals));
  if (c.not) check(`${c.what}: something else with its name is told apart`, r.lookalikes.some((x) => x.name === c.not && x.on), JSON.stringify(r.lookalikes));
  if (c.learnt) check(`${c.what}: a rival saved by its web address learns the name people use`, r.names.some((x) => x.brand === c.learnt[0] && x.name === c.learnt[1] && x.on) && !r.rivals.length && !r.names.some((x) => x.name === "Quincy SkinJoy"), JSON.stringify(r));
}
{
  const brand = { name: "Taskwren", url: "taskwren.io" };
  const wrong = mergeBrief({ brand, replies: both({ brand: "Wrenfield Tools", website: "wrenfield.com", otherNames: ["Wrenfield"], categories: [{ category: "x", competitors: [comp("Hammerly", "hammerly.com")] }] }, {}) });
  check("an engine that describes another company is left out", wrong.mistaken.join() === "chatgpt" && !wrong.names.length && !wrong.rivals.length, JSON.stringify(wrong));
  check("the same brand's other addresses are not another company", sameSite("taskwren.com", "taskwren.io") && sameSite("shop.taskwren.com", "taskwren.com") && !sameSite("wrenfield.com", "taskwren.io"));
  const one = mergeBrief({ brand, replies: both({ notToConfuse: ["Taskwren Records"] }, {}) });
  check("one engine alone can't have a name left out of the counts", !one.lookalikes.length);
  const two = mergeBrief({ brand, competitors: [{ name: "Plankit", url: "" }], replies: both({ otherNames: ["Wrenly"], categories: [{ category: "x", competitors: [comp("Plankit", "", ["Wrenly"])] }] }, { otherNames: ["Wrenly"] }) });
  check("a name two brands claim is ticked for neither", two.names.length === 2 && two.names.every((x) => !x.on), JSON.stringify(two.names));
  const off = mergeBrief({ brand, rejected: [rejectKey("Taskwren", "Wrenly")], replies: both({ otherNames: ["Wrenly"] }, { otherNames: ["Wrenly"] }) });
  check("a name taken out stays out", off.names.length === 1 && !off.names[0].on);
  const pick = mergeBrief({ brand, picks: { [rejectKey("Taskwren", "Wrenly")]: false }, replies: both({ otherNames: ["Wrenly"] }, { otherNames: ["Wrenly"] }) });
  check("and the last choices are remembered", !pick.names[0].on);
}

console.log("\nshort names in capitals (a live reply, 23 Dec 2026)");
{
  const b = { name: "northvalley", url: "thenorthvalley.com" };
  const r = mergeBrief({ brand: { name: "Alder", url: "alder.com" }, competitors: [b], replies: both({ categories: [{ category: "x", competitors: [comp("The North Valley", "thenorthvalley.com", ["TNV", "North Valley"]), comp("KEI Co-op", "kei.com", ["KEI"]), comp("Acme Industries", "acme.com", ["AI", "Ac"])] }] }, {}) });
  check("a rival's initials are ticked, by the full name the engine gives", r.names.some((n) => n.name === "TNV" && n.on), JSON.stringify(r.names));
  check("a rival known by its capitals keeps them", r.rivals.find((x) => x.name === "KEI Co-op").aliases.join() === "KEI", JSON.stringify(r.rivals));
  check("everyday initials are nobody's name", !r.rivals.find((x) => x.name === "Acme Industries").aliases.length);
  const qk = mergeBrief({ brand: { name: "Quill & Kestrel", url: "quillandkestrel.com" }, site: { names: ["Q&K"] }, replies: both({ otherNames: ["Q&K"] }, {}) });
  check("initials joined by & are not an ordinary word", qk.names.length === 1 && qk.names[0].on, JSON.stringify(qk.names));
  const k = { name: "KEI Co-op", aliases: ["KEI", "Q&K"] };
  check("they count in capitals only; its other names in any case", namesBrand("Buy it at KEI.", k) && namesBrand("K.E.I. sells it", k) && namesBrand("try Q&K", k) && namesBrand("kei co-op", k) && !namesBrand("a kei car, and Kei", k) && !namesBrand("KEIS", k));
  check("a short name the user typed as the brand is matched as before", namesBrand("the nvt shop", { name: "NVT" }));
  check("other names keep every script and mark", namesBrand("ÉMILE et fils", { name: "Émile et Fils", aliases: ["EEF"] }) && namesBrand("O’Neil", { name: "O'neil", aliases: ["ONL"] }) && namesBrand("the green lantern", { name: "thegreenlantern", aliases: ["TGL"] }));
  const say = parseBriefReply('{"brand":"Alder","notToConfuse":["Alder region (north and south)","Alder (tree)"],"categories":[]}');
  check("an engine's note in brackets isn't part of a name", say.notToConfuse.join("|") === "Alder region|Alder", say.notToConfuse.join("|"));
}

console.log("\nhalf of a name is no brand");
{
  const rec = (answerText, names) => sortedNames({ answerText, sources: [], brandMentions: names.map((brand) => ({ brand, count: 1, firstIndex: answerText.indexOf(brand) })) }).brandMentions.map((m) => m.brand).join();
  check("one half, never written alone, is the longer name", rec("For uniforms, **Quill & Kestrel** and **Zento** lead.", ["Quill & Kestrel", "Kestrel", "Zento"]) === "Quill & Kestrel,Zento", rec("For uniforms, **Quill & Kestrel** and **Zento** lead.", ["Quill & Kestrel", "Kestrel", "Zento"]));
  check("written alone too, it stays", rec("**Quill & Kestrel** is not **Kestrel**, a maker of lamps.", ["Quill & Kestrel", "Kestrel"]).includes(",Kestrel"));
  check("two brands side by side stay two", /Zento,|,Zento/.test(rec("**Zento & Kovo** phones: Zento & Kovo lead.", ["Zento & Kovo", "Zento", "Kovo"])));
  const prof = makeProfile({ brand: { name: "Quill & Kestrel", url: "qk.com" }, competitors: [] });
  check("nor is it offered as the brand's rival", autoCompetitorsFrom([{ brandMentions: [{ brand: "Kestrel", count: 2 }, { brand: "Zento", count: 1 }] }], prof).map((x) => x.name).join() === "Zento");
}

console.log("\nused in the counts");
{
  const b = { name: "Northgate", url: "", not: ["Northgate Stadium"] };
  const seen = (answerText, brandMentions = []) => brandPresence({ answerText, sources: [], brandMentions }, [b])[0];
  check("a look-alike is not a mention", !seen("The match is at Northgate Stadium.", [{ brand: "Northgate", count: 1, firstIndex: 16 }]).present && !namesBrand("Northgate Stadium tickets", b) && !cardOfBrand({ name: "Northgate Stadium Mug" }, b));
  const mix = seen("Northgate Stadium is near the Northgate branch.");
  check("the brand beside it still is, at its own place", mix.present && mix.mentions === 1 && mix.firstIndex === 30, JSON.stringify(mix));
  const prof = makeProfile({ brand: { name: "figorchard", url: "f.in", aliases: ["Orchard Naturals"], lines: ["Dew Drops"], not: ["Fig Orchard Records"] }, competitors: [{ name: "quincy meadows", aliases: ["Quincy"] }] });
  check("look-alikes are saved with the campaign and reach the counts", trackedBrandsOf(prof)[0].not.join() === "Fig Orchard Records");
  const rec = { brandMentions: ["Fig Orchard", "Orchard Naturals", "Dew Drops", "Quincy", "Lotus Grove"].map((brand) => ({ brand, count: 1 })) };
  check("a brand's other names and lines are never offered as its rivals", autoCompetitorsFrom([rec], prof).map((x) => x.name).join() === "Lotus Grove", JSON.stringify(autoCompetitorsFrom([rec], prof)));
}

console.log("\nkept, reused, deleted");
{
  const now = Date.now(), D = 86400000;
  const kept = { "a.com": { at: now - 5 * D, name: "Alder" }, "b.com": { at: now - 5 * D, name: "Birch" }, "c.com": { at: now - (KEEP_DAYS + 1) * D, name: "Cedar" }, "d.com": { at: now, name: "Dogwood" } };
  check("the brand's next campaign finds it", keptBrief(kept, { name: "alder", url: "https://www.a.com/in" }, now) === kept["a.com"]);
  check("another brand on that site, or an old one, doesn't", !keptBrief(kept, { name: "Ash", url: "a.com" }, now) && !keptBrief(kept, { name: "Cedar", url: "c.com" }, now));
  check("it goes with the brand's last campaign, or with age; a new one gets a day", Object.keys(pruneBriefs(kept, [{ brand: { url: "www.a.com" } }, { brand: { url: "c.com" } }], now)).join() === "a.com,d.com");
  check("deleted with its campaign, it goes the same day; another campaign keeps it", !pruneBriefs(kept, [], now, { url: "https://d.com/" })["d.com"] && !!pruneBriefs(kept, [{ brand: { url: "d.com" } }], now, { url: "d.com" })["d.com"]);
}

console.log("\nwired in");
const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
const panel = readFileSync(new URL("../ui/panel.js", import.meta.url), "utf8");
check("the worker answers the brief and name messages", ["brand-brief-start", "brand-brief-status", "geo-brand-name"].every((t) => bg.includes(`case "${t}"`)) && /nameSuggestions: nameSuggestions\(recs, profile\)/.test(bg));
check("setup keeps names when it saves", /aliases: \[\.\.\.brandAliases\]/.test(panel) && /aliases: \[\.\.\.\(c\.aliases \|\| \[\]\)\]/.test(panel));
check("the board offers the names", panel.includes("r.nameSuggestions") && panel.includes('type: "geo-brand-name"'));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
