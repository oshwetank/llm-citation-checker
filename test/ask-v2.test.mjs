/*
 * ask-v2.test.mjs — Ask v2: engine against engine, why a site is cited, no
 * ask-back for a domain or topic, the shape of a reply (one sentence, facts,
 * a table, follow-ups), the new question types (opportunities, weakest,
 * changes, an engine's sources, a summary) and follow-ups that keep context.
 *
 * Made-up brands and sites only (Kovonote, Zento, Lumi).
 * Run: node test/ask-v2.test.mjs
 */
import { askPlanned } from "../src/lib/assistant.js";
import { buildCatalog } from "../src/lib/askCatalog.js";
import { rulePlan, resolveScope } from "../src/lib/askPlan.js";

let failures = 0;
const check = (label, cond, detail = "") => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`); }
};

const DAY = 86400000, NOW = Date.UTC(2026, 11, 10, 12);
const profiles = [
  { id: "pC", name: "Crayon Sets", brand: { name: "Kovonote", url: "https://kovonote.example" }, competitors: [{ name: "Zento" }, { name: "Lumi" }],
    prompts: [{ id: "k1", text: "Best crayons for toddlers", tags: ["crayons"] }, { id: "k2", text: "Best washable crayons", tags: ["crayons"] }, { id: "k3", text: "How to remove crayon from walls", tags: ["cleaning"] }, { id: "k4", text: "Kovonote vs Zento crayons", tags: ["crayons"] }] },
  { id: "pB", name: "Brush Pens", brand: { name: "Lumi", url: "https://lumi.example" }, competitors: [{ name: "Zento" }],
    prompts: [{ id: "b1", text: "Best brush pens for lettering", tags: ["pens"] }] },
];
const runs = [
  { id: "rC1", profileId: "pC", startedAt: NOW - 10 * DAY, status: "done", platforms: ["chatgpt", "gemini", "aimode"] },
  { id: "rC2", profileId: "pC", startedAt: NOW - 1 * DAY, status: "done", platforms: ["chatgpt", "gemini", "aimode"] },
  { id: "rB1", profileId: "pB", startedAt: NOW - 3 * DAY, status: "done", platforms: ["chatgpt"] },
];
let n = 0;
const src = (domain, title, snippet) => ({ outcome: "cited", domain, url: `https://${domain}/p${n}`, title, snippet });
const rec = (pid, runId, pidx, platform, brands, sources, extra = {}) => {
  const p = profiles.find((x) => x.id === pid), prompt = p.prompts.find((x) => x.id === pidx);
  const run = runs.find((g) => g.id === runId);
  return {
    captureId: `v${++n}`, platform, userPrompt: prompt.text, answerText: `${brands.join(" and ")} for ${prompt.text}. crayons`,
    brandMentions: brands.map((b, i) => ({ brand: b, count: 1, firstIndex: i * 20 })), sources,
    capturedAt: run.startedAt + n * 1000, runId, geo: { profileId: pid, runId, promptId: pidx, tags: prompt.tags }, session: { signedIn: "in" },
    searched: platform !== "gemini", ...extra,
  };
};
const R = (t, s) => src("reddit.com", t, s), RV = (d) => src(d, `${d} review`, null);
const records = [
  // Older run: Kovonote is named less.
  rec("pC", "rC1", "k1", "chatgpt", ["Zento", "Lumi"], [RV("toyreviews.example")]),
  rec("pC", "rC1", "k1", "gemini", ["Zento"], [RV("toyreviews.example")]),
  // Latest run.
  rec("pC", "rC2", "k1", "chatgpt", ["Zento", "Kovonote"], [R("Best crayons for toddlers: a parent thread", "Parents compare washable crayons"), RV("toyreviews.example")]),
  rec("pC", "rC2", "k1", "gemini", ["Zento", "Lumi"], [RV("toyreviews.example"), RV("shopmart.example")]),
  rec("pC", "rC2", "k1", "aimode", ["Zento"], [R("Best crayons for toddlers: a parent thread", "Parents compare washable crayons")]),
  rec("pC", "rC2", "k2", "chatgpt", ["Zento", "Lumi"], [R("Washable crayons that survive a toddler", "Real use over months"), RV("shopmart.example")]),
  rec("pC", "rC2", "k2", "gemini", ["Lumi", "Zento"], [RV("toyreviews.example")]),
  rec("pC", "rC2", "k2", "aimode", ["Lumi"], [R("Washable crayons that survive a toddler", "Real use over months"), RV("toyreviews.example")]),
  rec("pC", "rC2", "k3", "chatgpt", [], [RV("cleantips.example")]),
  rec("pC", "rC2", "k3", "gemini", [], [RV("cleantips.example")]),
  rec("pC", "rC2", "k4", "chatgpt", ["Kovonote", "Zento", "Pixa"], [RV("toyreviews.example")]),
  rec("pC", "rC2", "k4", "gemini", ["Kovonote", "Zento"], [RV("kovonote.example")]),
  // Another campaign: reddit is cited there too, on something else.
  rec("pB", "rB1", "b1", "chatgpt", ["Lumi", "Zento"], [src("reddit.com", "Brush pen megathread", "Lettering artists share picks")]),
  // Asked by hand: no campaign.
  { captureId: `v${++n}`, platform: "chatgpt", userPrompt: "Are crayons safe for babies?", answerText: "Most crayons are non-toxic. Zento is common.", brandMentions: [{ brand: "Zento", count: 1, firstIndex: 40 }], sources: [src("reddit.com", "Is it safe? crayons", null)], capturedAt: NOW - DAY },
];
const data = { records, profiles, runs, now: NOW };
const ask = (question, o = {}) => askPlanned({ question, data, ...o });

console.log("\n1. Engine against engine");
{
  const r = await ask("How did Gemini differ from ChatGPT in the Crayon Sets campaign?");
  check("an engine comparison, not a brand list", r.plan.intent === "engine_compare" && r.plan.scope.engines.includes("gemini") && r.plan.scope.engines.includes("chatgpt"), r.plan.intent);
  check("names both engines and what each says", /ChatGPT/.test(r.answer) && /Gemini/.test(r.answer) && /searched the web in/.test(r.answer) && /sources per answer/.test(r.answer), r.answer);
  check("brands each names that the other doesn't, and the agreement", /Named by (ChatGPT|Gemini) and not by/.test(r.answer) && /overlap on \d+% of the brands/.test(r.answer) && /\(\d+ prompts answered by both\)/.test(r.answer), r.answer);
  check("top cited sites each, a table, and where they disagree", /toyreviews\.example/.test(r.answer) && /\| Engine \|/.test(r.answer) && /Where they differ most/.test(r.answer), r.answer);
  check("Gemini searched share is 0%, ChatGPT 100% (made-up flags)", /Gemini\*\*: \d+ answers, searched the web in 0%/.test(r.answer) && /ChatGPT\*\*: \d+ answers, searched the web in 100%/.test(r.answer), r.answer);
  check("no number the data doesn't hold", r.unverified.length === 0, r.unverified.join());
  check("links to answers behind it", r.refs.length > 0);
}

console.log("\n2. A domain or topic is answered across everything, no ask-back");
{
  const r = await ask("why does reddit get cited for crayons");
  check("no 'Which campaign?'", !r.askBack && r.by !== "ask-back", JSON.stringify(r.askBack));
  check("scope is every collection, shown as a chip", r.plan.scope.collections.length === 3 && r.scope.chips.some((c) => c.kind === "collection" && /Crayon Sets/.test(c.label) && /My questions/.test(c.label)), JSON.stringify(r.scope.chips));
  check("the topic is an editable chip", r.scope.chips.some((c) => c.kind === "focus" && /crayons/.test(c.label)), JSON.stringify(r.scope.chips));
  const again = await ask("why does reddit get cited for crayons", { plan: { ...r.plan, scope: { ...r.plan.scope, collections: ["pB"] } } });
  check("narrowing the scope chip re-runs on that campaign", again.plan.scope.collections.join() === "pB");
  const two = await ask("How visible are we?");
  check("a plain 'we' question with two campaigns still asks back", !!two.askBack);
}

console.log("\n3. Why: evidence, never invented causes");
{
  const r = await ask("why does reddit get cited for crayons");
  check("an evidence-based intent", r.plan.intent === "why_cited" && /^reddit\.com is cited in \d+ of \d+ answers \(\d+%\)/.test(r.answer), r.answer.split("\n")[0]);
  check("engines, kinds of prompt, pages, co-cited sites, the kind of site", /By engine: .*ChatGPT/.test(r.answer) && /By kind of prompt: best-of/.test(r.answer) && /Pages cited: .*parent thread/.test(r.answer) && /Cited alongside: .*toyreviews\.example/.test(r.answer) && /forum/.test(r.answer), r.answer);
  check("the plain-words reading, and a promise not to guess causes", /mostly on best-of prompts/.test(r.answer) && /don't say why the engines chose it/.test(r.answer));
  check("the cited passage", /What the cited page says: "Parents compare/.test(r.answer) || /What the cited page says: "Real use/.test(r.answer), r.answer);
  const miss = await ask("why does reddit get cited for zeppelins");
  check("a topic that isn't in the data is said, not invented", /No answer or prompt mentions "zeppelins"/.test(miss.answer), miss.answer);
  check("no unverified numbers", r.unverified.length === 0, r.unverified.join());
}

console.log("\n4. The shape of a reply");
{
  const r = await ask("How did Gemini differ from ChatGPT in the Crayon Sets campaign?");
  const [lead, ...rest] = r.answer.split("\n\n");
  check("one direct sentence first", lead.split(/\n/).length === 1 && /\.$/.test(lead) && lead.length < 260, lead);
  check("then key facts (3 to 6 bullets before the table)", (() => { const b = rest[0].split("\n").filter((x) => x.startsWith("- ")).length; return b >= 3 && b <= 6; })(), rest[0]);
  check("then a table", rest.some((x) => x.startsWith("|")));
  check("2 or 3 follow-up questions", r.followUps.length >= 2 && r.followUps.length <= 3, JSON.stringify(r.followUps));
  const f = await ask(r.followUps[1], { previous: r.plan });
  check("a follow-up question works on its own and stays on the campaign", f.plan.scope.collections.join() === "pC" && !f.askBack, JSON.stringify(f.plan.scope) + f.plan.intent);
}

console.log("\n5. What an SEO / GEO person asks (data only, no advice)");
{
  const ctx = { context: { collectionId: "pC" } };
  const rec1 = await ask("What should I do to get cited more?", ctx);
  check("opportunities from the data", rec1.plan.intent === "recommend" && /missing from \d+ of \d+ prompts/.test(rec1.answer) && /Sites cited in answers that name rivals and not you/.test(rec1.answer), rec1.answer);
  check("says it shows gaps, not advice, and gives none", /doesn't give advice/.test(rec1.answer) && !/\byou should\b|\btry to\b|\bconsider\b/i.test(rec1.answer), rec1.answer);
  const site = await ask("How can I get cited on reddit.com?", ctx);
  check("for a site: answers citing it that don't name you", site.plan.intent === "recommend" && /reddit\.com is cited in \d+ answers; \d+ of them don't name you/.test(site.answer), site.answer);
  const w = await ask("Which prompts am I weakest on?", ctx);
  check("weakest: engines, kinds of prompt, prompts", w.plan.intent === "weakest" && /weakest engine is/.test(w.answer) && /Kind of prompt/.test(w.answer) && /named in \d+ of \d+ answers/.test(w.answer), w.answer);
  const c = await ask("What changed since the last run?", ctx);
  check("changes: visibility, prompts, new and dropped sites", c.plan.intent === "changes" && /Since the previous run/.test(c.answer) && /Visibility:/.test(c.answer) && /New sites cited: .*reddit\.com/.test(c.answer), c.answer);
  const es = await ask("Which sources does Gemini prefer?", ctx);
  check("an engine's sources, against the other engines", es.plan.intent === "engine_sources" && /^Gemini cites toyreviews\.example most/.test(es.answer) && /of the other engines' answers/.test(es.answer), es.answer);
  const s = await ask("Summarize this campaign", ctx);
  check("summary: you, the leader, sources, gaps", s.plan.intent === "summary" && /^Kovonote is named in \d+% of the \d+ answers/.test(s.answer) && /Most cited/.test(s.answer), s.answer);
  for (const x of [rec1, site, w, c, es, s]) check(`no unverified numbers (${x.plan.intent})`, x.unverified.length === 0, x.unverified.join());
}

console.log("\n6. Follow-ups keep the context");
{
  const first = await ask("why does reddit get cited for crayons");
  const gem = await ask("and on Gemini?", { previous: first.plan });
  check("'and on Gemini?' keeps the question and the scope, changes the engine", gem.plan.intent === "why_cited" && gem.plan.scope.engines.join() === "gemini" && gem.plan.scope.collections.length === 3 && gem.plan.subject.sites.length === 1, JSON.stringify(gem.plan.scope));
  const why = await ask("why?", { previous: first.plan });
  check("'why?' keeps the evidence question", why.plan.intent === "why_cited" && why.plan.inherited, why.plan.intent);
  const show = await ask("show me the answers", { previous: first.plan });
  check("'show me the answers' lists the answers that cite it", show.plan.intent === "find_answers" && /answers? found/.test(show.answer) && show.refs.length > 0 && show.refs.every((x) => /./.test(x.prompt)), show.answer);
  const cmp = await ask("How did Gemini differ from ChatGPT in the Crayon Sets campaign?");
  const more = await ask("show me the answers", { previous: cmp.plan });
  check("after an engine comparison it stays on that campaign and those engines", more.plan.scope.collections.join() === "pC" && more.plan.scope.engines.length === 2, JSON.stringify(more.plan.scope));
  const sum = await ask("Summarize this campaign", { context: { collectionId: "pC" } });
  const next = await ask("Which prompts am I weakest on?", { previous: sum.plan });
  check("a new question in the same chat stays on the same campaign (no ask-back)", next.plan.scope.collections.join() === "pC" && !next.askBack && next.plan.intent === "weakest", JSON.stringify(next.plan.scope));
  const catalog = buildCatalog(data);
  const r = rulePlan("why?", catalog);
  check("'why?' alone, with nothing before it, doesn't crash", !!resolveScope(r.plan, r.matches, catalog, { question: "why?", previous: null }).plan);
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
