/* lab-fixes-119.test.mjs — capture problems found by the intent lab (9 Dec 2026).
 *
 *  P1  Careful pace: the heartbeat failed the NEXT question as "watchdog lost"
 *      during the 60-120 s gap before it was asked (turnInFlight).
 *  P5/P7  Gemini's "Limit reached · Resets at 13:42" wasn't seen as a limit;
 *      reset times and Perplexity's "reset in a few hours" waited 30 minutes.
 *  P6  One campaign question answered twice in one run, in two conversations,
 *      counted twice (secondAskOf); AI Mode copies with no answer key never
 *      reached sameAnswer's one-minute rule.
 *  P8  AI Mode map places weren't read (placesIn).
 *  P9  AI Mode answers with product cards or places but no links were
 *      "From memory" (searched=false).
 * Run: node test/lab-fixes-119.test.mjs */
import { readFileSync } from "node:fs";
import { turnInFlight, parseCooldownFromNotice } from "../src/lib/pacing.js";
import { secondAskOf, sameAnswer } from "../src/lib/sameAnswer.js";
import { placesIn } from "../src/lib/aiModeStream.js";
import { adapt } from "../src/adapters/aimode.js";

let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };

console.log("\nP1: no turn is timed out between turns");
{
  const now = Date.now();
  const between = { idx: 3, inFlightIdx: -1, startedAt: now - 110000, prompts: ["a", "b", "c", "d", "e"] };
  const out = { idx: 3, inFlightIdx: 3, startedAt: now - 110000, prompts: between.prompts };
  check("a leg in its pacing gap has no turn in flight", turnInFlight(between) === false);
  check("a leg whose question is out has one", turnInFlight(out) === true);
  check("a leg not started has none", turnInFlight({ idx: 0, inFlightIdx: 0, startedAt: 0 }) === false);
  const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
  const hb = bg.slice(bg.indexOf("async function heartbeatTick"), bg.indexOf("function armWatchdog"));
  check("the heartbeat skips legs with no turn in flight", /!turnInFlight\(leg\)[^\n]*continue;/.test(hb), "heartbeatTick doesn't call turnInFlight");
  check("a restarted worker asks the next question instead of failing it", /if \(!turnInFlight\(leg\)\) \{ loaderRunLeg\(plat, leg\); continue; \}/.test(bg));
}

console.log("\nP5/P7: limit notices and how long they last");
{
  const src = readFileSync(new URL("../src/content-iso.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("const LIMIT_PATTERNS = ["), src.indexOf("];", src.indexOf("const LIMIT_PATTERNS = [")) + 2);
  const LIMIT_PATTERNS = new Function(`${body}; return LIMIT_PATTERNS;`)();
  const hit = (t) => LIMIT_PATTERNS.some((re) => re.test(t));
  check("Gemini's composer notice is a limit", hit("Limit reached · Resets at 13:42 Upgrade See usage"));
  check("a sidebar chat titled 'limit reached' is not", !hit("Recent  Why my card limit reached zero  Pune weather"));
  const at = new Date(2026, 11, 9, 11, 0, 0); // 11:00 local
  const ms = parseCooldownFromNotice("limit reached · resets at 13:42 upgrade", at);
  check("'Resets at 13:42' at 11:00 waits 2 h 42 min", ms === (2 * 60 + 42) * 60000, String(ms));
  const ms2 = parseCooldownFromNotice("usage limit reached (usage_limit_reached: Your usage limit resets at 6:20 pm IST)", at);
  check("AI Mode's 'resets at 6:20 pm' at 11:00 waits 7 h 20 min", ms2 === (7 * 60 + 20) * 60000, String(ms2));
  check("Perplexity's 'reset in a few hours' waits 3 hours", parseCooldownFromNotice("Your free searches will reset in a few hours.") === 3 * 3600000);
  check("'try again in 45 minutes' is unchanged", parseCooldownFromNotice("Please try again in 45 minutes.") === 45 * 60000);
}

console.log("\nP6: a question answered twice in one run counts once");
{
  const geo = { runId: "run1", promptId: "p1" };
  const first = { captureId: "a", platform: "gemini", geo, conversationId: "c_aaaa1111", capturedAt: 1000, answerChars: 2203, answerText: "Kindle answer one" };
  const second = { captureId: "b", platform: "gemini", geo, conversationId: "c_bbbb2222", capturedAt: 2200, answerChars: 2609, answerText: "Kindle answer two" };
  check("the later answer, in another conversation, is a second ask", secondAskOf(second, [first, second]) === first);
  check("the earlier one is kept", secondAskOf(first, [first, second]) === null);
  check("a copy in the same conversation is not a second ask", secondAskOf({ ...second, conversationId: "aaaa1111" }, [first]) === null);
  check("another prompt of the run is not", secondAskOf({ ...second, geo: { runId: "run1", promptId: "p2" } }, [first]) === null);
  check("another run is not", secondAskOf({ ...second, geo: { runId: "run2", promptId: "p1" } }, [first]) === null);
  check("an ad-hoc capture is never dropped", secondAskOf({ ...second, geo: null }, [first]) === null);
  check("an empty first record keeps the second", secondAskOf(second, [{ ...first, answerChars: 0 }]) === null);
  const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
  check("storeCapture drops a second ask", /secondAskOf\(record, near\)/.test(bg) && /capture:second-ask:/.test(bg));
  const settle = bg.slice(bg.indexOf("async function settleSameAnswerNow"), bg.indexOf("async function dropCapture"));
  check("records with no answer key still reach sameAnswer", !/if \(!key \|\| !record\.capturedAt\) return record;/.test(settle));
  const am = (t) => ({ platform: "aimode", userPrompt: "why is the sky blue", capturedAt: t, answerText: "x", pageUrl: "https://www.google.com/search?udm=50&q=why" });
  check("two AI Mode copies 15 s apart are one answer", sameAnswer(am(0), am(15000)));
}

console.log("\nP8/P9: AI Mode map places, and answers that searched without links");
{
  const card = (name, id, addr) => `<div class="UOyaYc">${name}<!--TgQPHd|||uJaDle;DdWCyb|[&quot;${name}&quot;,&quot;/g/${id}&quot;,1]--></div><a aria-label="Directions" href="https://www.google.com/maps/dir//${addr}/data=!4m6!4m5?entry=s&amp;ictx=111">Directions</a>`;
  const entity = `<span>An entity<!--x|[&quot;Example Maker&quot;,&quot;/g/11zz&quot;]--></span>`;
  const html = card("Example Chemist - Main Road", "11aa", "Shop+1,+Main+Rd,+Pune") + entity + card("Sample Pharmacy 24x7", "11bb", "2,+Station+Rd,+Pune") + card("Example Chemist - Main Road", "11aa", "Shop+1,+Main+Rd,+Pune");
  const places = placesIn(html);
  check("both places on the map are read, once each", places.length === 2, JSON.stringify(places));
  check("with their address", places[0] && places[0].address === "Shop 1, Main Rd, Pune", places[0] && places[0].address);
  check("an entity named without a Directions link is no place", !places.some((p) => p.name === "Example Maker"));
  check("an answer with no map has no places", placesIn("<div>Sinking funds are savings set aside.</div>").length === 0);
  const page = (body) => `<h3 data-ignore-copy>24 hour pharmacy in pune</h3><div data-subtree="aimc"><div>Here are pharmacies open all night near the station, with their addresses and hours listed below.</div>${body}</div>`;
  const rec = await adapt({ captureId: "x", url: "https://www.google.com/async/folwr?q=24+hour+pharmacy+in+pune", raw: page(html) });
  check("the record carries the places", rec.places.length === 2, String(rec.places.length));
  check("and shows a map", rec.carousels && rec.carousels.map === true);
  check("an answer with places searched, links or not", rec.searched === true);
}

console.log("\nP4: the searches behind ChatGPT's pictures");
{
  const { adapt: adaptGpt } = await import("../src/adapters/chatgpt.js");
  const lines = readFileSync(new URL("./fixtures/chatgpt-phone-under.txt", import.meta.url), "utf8").split(/\r?\n/);
  const reqBody = (lines.find((l) => l.startsWith("# reqBody: ")) || "").slice(11);
  const base = lines.filter((l) => !l.startsWith("# ")).join("\n");
  const ev = JSON.stringify({ type: "image_group", images: [
    { url: "https://img.example/a.jpg", title: "A made-up picture", image_search_query: "made up phone on a desk" },
    { url: "https://img.example/b.jpg", title: "Another", image_search_query: "made up phone camera close up" },
    { url: "https://img.example/c.jpg", title: "Same query again", image_search_query: "made up phone on a desk" },
  ] });
  const withImgs = await adaptGpt({ captureId: "img", raw: base.replace("data: [DONE]", `data: ${ev}\n\ndata: [DONE]`), reqBody, pageUrl: "https://chatgpt.com/c/test-img" });
  const plain = await adaptGpt({ captureId: "plain", raw: base, reqBody, pageUrl: "https://chatgpt.com/c/test-img" });
  const q = withImgs.fanout.image.map((x) => x.query);
  check("each picture's search is read, once", q.length === 2 && q.includes("made up phone on a desk"), JSON.stringify(q));
  check("an answer with no pictures has none", plain.fanout.image.length === 0, JSON.stringify(plain.fanout.image));
  check("web searches are unchanged", JSON.stringify(withImgs.fanout.search) === JSON.stringify(plain.fanout.search));
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
