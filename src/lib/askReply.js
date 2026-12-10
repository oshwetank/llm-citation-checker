/*
 * askReply.js — the scope line and the template replies (1.0.5, Stage 1 of
 * ASK-ARCHITECTURE.md §4.5 rule 8 and §4.8).
 *
 * Every Ask answer shows what it is about: "Zento India · latest run
 * (12 Nov) · ChatGPT, Gemini · tag: battery · 56 answers", as chips the
 * user can change. The common questions get a reply written from the
 * Executor's result by a template, with no model, so Ask answers even with
 * the AI off and its numbers are the result's own.
 */
import { ENGINE_LABEL, ENGINES } from "./askCatalog.js";

const pct = (x) => (x == null ? "–" : `${Math.round(x * 10) / 10}%`);
const pos = (x) => (x == null ? "–" : `${Math.round(x * 10) / 10}`);
const sign = (x) => (x == null ? "" : x > 0 ? `up ${Math.abs(x)} points` : x < 0 ? `down ${Math.abs(x)} points` : "no change");
const fmtDate = (s) => { try { return s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""; } catch (_) { return s || ""; } };

/**
 * The scope as chips and one line of text.
 * @returns {{text: string, chips: {kind: string, label: string, value: any}[]}}
 */
export function scopeOf(plan, exec, catalog) {
  const chips = [];
  const cols = (plan.scope.collections || []).map((id) => catalog.byId.get(id)).filter(Boolean);
  chips.push({ kind: "collection", label: cols.length ? cols.map((c) => c.name).join(" + ") : "No campaign", value: plan.scope.collections });
  const run = exec && exec.parts && exec.parts.length === 1 ? exec.parts[0].coverage.run : null;
  if (plan.scope.dates && plan.scope.dates.from) chips.push({ kind: "runs", label: `since ${new Date(plan.scope.dates.from).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, value: "all" });
  else chips.push({ kind: "runs", label: plan.scope.runs === "all" ? "all runs" : run ? `latest run (${fmtDate(run)})` : "latest run", value: plan.scope.runs });
  const engines = plan.scope.engines && plan.scope.engines.length ? plan.scope.engines : null;
  chips.push({ kind: "engines", label: engines ? engines.map((e) => ENGINE_LABEL[e] || e).join(", ") : "all engines", value: engines || [] });
  if (plan.scope.tags && plan.scope.tags.length) chips.push({ kind: "tags", label: `tag: ${plan.scope.tags.join(", ")}`, value: plan.scope.tags });
  if (plan.focus && plan.focus.length) chips.push({ kind: "focus", label: `about: ${plan.focus.join(" ")}`, value: plan.focus });
  if (plan.scope.prompts && plan.scope.prompts.length) chips.push({ kind: "prompts", label: `${plan.scope.prompts.length} prompts`, value: plan.scope.prompts });
  const stance = Array.isArray(plan.scope.stance) ? plan.scope.stance[0] : plan.scope.stance;
  if (stance) chips.push({ kind: "stance", label: `${plan.subject.brands.join(", ") || "brands"} ${stance.replace(/_/g, " ")}`, value: stance });
  if (plan.scope.signedIn) chips.push({ kind: "signedIn", label: plan.scope.signedIn === "in" ? "signed in" : "signed out", value: plan.scope.signedIn });
  const answers = exec && exec.parts ? exec.parts.reduce((s, p) => s + (p.coverage.answers || 0), 0) : null;
  const text = [...chips.map((c) => c.label), answers != null ? `${answers} answers` : null].filter(Boolean).join(" · ");
  return { text, chips, answers };
}

/** What each chip may become, for the scope editor. */
export function chipOptions(kind, catalog) {
  if (kind === "collection") return catalog.collections.map((c) => ({ label: c.name, value: [c.id] }));
  if (kind === "runs") return [{ label: "latest run", value: "latest" }, { label: "all runs", value: "all" }];
  if (kind === "engines") return [{ label: "all engines", value: [] }, ...ENGINES.map((e) => ({ label: ENGINE_LABEL[e], value: [e] }))];
  return [];
}

/** Notes on how much the answer stands on. */
export function coverageNotes(exec) {
  const out = [];
  for (const p of (exec && exec.parts) || []) {
    const c = p.coverage;
    const name = exec.parts.length > 1 ? `${p.collection.name}: ` : "";
    if (!c.answers) out.push(`${name}no answers in this scope.`);
    else if (c.answers < 5) out.push(`${name}only ${c.answers} answer${c.answers === 1 ? "" : "s"}, so read this loosely.`);
    if (c.usageLimit) out.push(`${name}${c.usageLimit} turn${c.usageLimit === 1 ? " was" : "s were"} stopped by a usage limit.`);
    else if (c.noAnswer) out.push(`${name}${c.noAnswer} turn${c.noAnswer === 1 ? "" : "s"} had no answer.`);
    if (c.enginesMissing && c.enginesMissing.length) out.push(`${name}not run on ${c.enginesMissing.map((e) => ENGINE_LABEL[e] || e).join(", ")}.`);
  }
  return out;
}

/** A reply written from the result alone. Null when a template doesn't fit. */
export function templateReply(plan, exec) {
  const r = exec && exec.result;
  if (!r) return null;
  if (r.notRecorded) return r.text;
  if (exec.intent === "define") return r.term ? `**${r.term}**: ${r.what}${r.formula ? `\n\nCounted as: ${r.formula}.` : ""}${r.note ? `\n\n${r.note}` : ""}` : r.note;
  if (!exec.parts.length) return "There are no captured answers in that scope yet.";
  const blocks = exec.parts.map((p) => partReply(plan, exec.intent, p, exec.parts.length > 1));
  return blocks.filter(Boolean).join("\n\n") || null;
}

function brandLine(b, total) {
  return `**${b.brand}**${b.yours ? " (you)" : ""}: named in ${pct(b.visibility)} of answers (${b.answersNaming}${total ? ` of ${total}` : ""}), share of voice ${pct(b.shareOfVoice)}, average position ${pos(b.avgPosition)}`;
}

/* ---------- Ask v2: a one-sentence answer, the key facts, a table ---------- */
const NO_ADVICE = "Ask shows where the gaps are in your data; it doesn't give advice.";
const table = (head, rows) => (rows.length ? `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.map((c) => String(c == null ? "–" : c).replace(/\|/g, "/")).join(" | ")} |`).join("\n")}` : "");
const list = (xs) => xs.filter(Boolean).map((x) => `- ${x}`).join("\n");
const join = (parts) => parts.filter(Boolean).join("\n\n");
const names = (xs, f) => xs.map(f).join(", ");

function deepReply(intent, d, head) {
  switch (intent) {
    case "engine_compare": {
      if (!d.enough) return `${head}To compare two engines, both need answers in this scope; ${d.engines.length ? `only ${d.engines.join(", ")} has any` : "neither has any"}.`;
      const [A, B] = d.engines, g = d.agreement;
      const lead = `${A.engine} and ${B.engine} overlap on ${g.brandOverlapPct}% of the brands they name and ${g.domainOverlapPct}% of the sites they cite (${g.promptsOnBoth} prompts answered by both).`;
      const facts = list([
        ...d.engines.map((e) => `**${e.engine}**: ${e.answers} answers, searched the web in ${e.searchedShare}%, cites ${e.avgSourcesCited} sources per answer; most cited: ${names(e.topDomains, (x) => `${x.site} (${x.answers})`) || "none"}`),
        ...d.engines.map((e, i) => (e.namesOnlyHere.length ? `Named by ${e.engine} and not by ${d.engines[1 - i].engine}: ${names(e.namesOnlyHere, (x) => x.brand)}` : null)),
        g.sharedBrands.length ? `Named by both: ${g.sharedBrands.join(", ")}` : null,
        g.promptsOnBoth ? `The same brand comes first on ${g.sameBrandFirst} of ${g.promptsOnBoth} prompts` : null,
      ]);
      const tbl = table(["Engine", "Answers", "Searched", "Sources per answer", "Top sites"], d.engines.map((e) => [e.engine, e.answers, `${e.searchedShare}%`, e.avgSourcesCited, names(e.topDomains.slice(0, 3), (x) => x.site) || "–"]));
      const dis = d.disagreements.length ? `Where they differ most:\n${list(d.disagreements.map((x) => (x[A.engine].first === x[B.engine].first ? `"${x.prompt}": both name ${x[A.engine].first || "no one"} first, but not the same brands and sites after it` : `"${x.prompt}": ${A.engine} first names ${x[A.engine].first || "no one"}, ${B.engine} ${x[B.engine].first || "no one"}`)))}` : "";
      return join([head + lead, facts, tbl, dis]);
    }
    case "why_cited": {
      if (!d.subject) return `${head}Name a site or a brand and I'll show where it is cited.`;
      const miss = d.focusNotFound ? ` No answer or prompt mentions "${d.focusNotFound.join(" ")}", so this covers all ${d.answersInScope} answers in scope.` : "";
      if (!d.found) return `${head}${d.subject} is not ${d.type === "site" ? "cited" : "named"} in the ${d.answersInScope} answers in this scope.${miss}`;
      const facts = list([
        `${d.type === "site" ? "Cited" : "Named"} in ${d.found} of ${d.answersInScope} answers (${d.sharePct}%)${d.focus.length ? ` about ${d.focus.join(" ")}` : ""}`,
        d.byEngine.length ? `By engine: ${names(d.byEngine, (x) => `${x.engine} ${x.answers} of ${x.ofAnswers} (${x.sharePct}%)`)}` : null,
        d.byPromptKind.length ? `By kind of prompt: ${names(d.byPromptKind, (x) => `${x.promptKind} ${x.answers} of ${x.ofAnswers}`)}` : null,
        d.pageTitles && d.pageTitles.length ? `Pages cited: ${names(d.pageTitles.slice(0, 3), (x) => `"${x.title}"`)}` : null,
        d.passages && d.passages.length ? `What the cited page says: "${d.passages[0]}"` : null,
        d.coCited.length ? `Cited alongside: ${names(d.coCited.slice(0, 5), (x) => `${x.site} (${x.kind})`)}` : null,
        d.namedNextTo && d.namedNextTo.length ? `Named next to: ${names(d.namedNextTo.slice(0, 4), (x) => x.brand)}` : null,
        d.prompts.length ? `Prompts: ${names(d.prompts.slice(0, 3), (x) => `"${x.prompt}" (${x.answers})`)}` : null,
      ]);
      const tbl = table(["Engine", "Answers citing", "Of", "Share"], d.byEngine.map((x) => [x.engine, x.answers, x.ofAnswers, `${x.sharePct}%`]));
      return join([head + d.reading + miss, facts, tbl]);
    }
    case "engine_sources": {
      if (!d.engine) return `${head}Name one engine, for example "Which sources does Gemini prefer?".`;
      if (!d.topSites.length) return `${head}${d.engine} cited no sites in these ${d.answers} answers.`;
      const t = d.topSites[0], k = d.kinds[0];
      const lead = `${d.engine} cites ${t.site} most, in ${t.sharePct}% of its ${d.answers} answers${k ? `, and ${k.sharePct}% of its citations are to ${k.kind.toLowerCase()}` : ""}.`;
      const facts = list([
        ...d.topSites.slice(0, 5).map((x) => `${x.site} (${x.kind}): ${x.answers} answers${x.onOtherEnginesPct != null ? `, ${x.onOtherEnginesPct}% of the other engines' answers` : ""}${x.moreThanElsewhere ? ", more than elsewhere" : ""}`),
        d.kinds.length > 1 ? `Citations by kind: ${names(d.kinds, (x) => `${x.kind} ${x.sharePct}%`)}` : null,
      ]);
      const tbl = table(["Site", "Kind", "Answers", "Share of answers"], d.topSites.map((x) => [x.site, x.kind, x.answers, `${x.sharePct}%`]));
      return join([head + lead, facts, tbl]);
    }
    case "changes": {
      if (!d.previousRun) return `${head}There is only one run in this scope, so there is nothing to compare it with yet.`;
      const own = d.yourVisibilityChange;
      const lead = own == null ? `Since the previous run (${fmtDate(d.previousRun)}), ${d.answers} answers were captured against ${d.previousAnswers}.` : `Since the previous run (${fmtDate(d.previousRun)}), your visibility is ${sign(own)}.`;
      const facts = list([
        d.brandChanges.length ? `Visibility: ${names(d.brandChanges, (c) => `${c.yours ? "you" : c.brand} ${sign(c.visibilityChange)}`)}` : "No brand's visibility moved",
        d.promptsGained.length ? `Prompts where you are now named: ${names(d.promptsGained, (x) => `"${x}"`)}` : null,
        d.promptsLost.length ? `Prompts where you are no longer named: ${names(d.promptsLost, (x) => `"${x}"`)}` : null,
        d.newDomains.length ? `New sites cited: ${names(d.newDomains, (x) => `${x.site} (${x.answers})`)}` : null,
        d.droppedDomains.length ? `Sites no longer cited: ${names(d.droppedDomains, (x) => `${x.site} (${x.answers})`)}` : null,
      ]);
      return join([head + lead, facts]);
    }
    case "weakest": {
      const e = d.engines[0], k = d.byKind[0];
      const lead = e ? `Your weakest engine is ${e.engine} (named in ${e.visibility}% of ${e.answers} answers)${k ? `, and your weakest kind of prompt is ${k.promptKind} (${k.visibility}%)` : ""}.` : "There is no engine data in this scope.";
      const facts = list([
        ...d.prompts.slice(0, 4).map((x) => `"${x.prompt}" (${x.kind}): you are named in ${x.namedIn} of ${x.of} answers${x.rivalsNamed.length ? `; rivals named: ${x.rivalsNamed.join(", ")}` : ""}`),
        d.topics.length ? `Weakest topics: ${names(d.topics, (t) => `${t.topic} ${t.yourVisibility}%`)}` : null,
      ]);
      const tbl = table(["Engine", "Answers", "You are named in"], d.engines.map((x) => [x.engine, x.answers, `${x.visibility}%`]));
      const tbl2 = table(["Kind of prompt", "Prompts", "You are named in"], d.byKind.map((x) => [x.promptKind, x.prompts, `${x.visibility}%`]));
      return join([head + lead, facts, tbl, tbl2]);
    }
    case "recommend": {
      const a = d.absentFrom;
      const lead = `${NO_ADVICE} ${d.brand ? `${d.brand} is missing from ${a.prompts} of ${a.of} prompts where two or more rivals are named.` : "There is no tracked brand in this scope, so there are no gaps to measure."}`;
      const facts = list([
        d.site ? `${d.site.site} is cited in ${d.site.answersCiting} answers; ${d.site.notNamingYou} of them don't name you${d.site.rivalsNamedThere.length ? ` (rivals named there: ${names(d.site.rivalsNamedThere, (x) => x.brand)})` : ""}` : null,
        ...a.examples.slice(0, 3).map((x) => `Missing from "${x.prompt}" (rivals named: ${x.rivalsNamed.join(", ")})`),
        d.sitesCitingRivalsNotYou.length ? `Sites cited in answers that name rivals and not you: ${names(d.sitesCitingRivalsNotYou.slice(0, 4), (x) => `${x.site} (${x.answers})`)}` : null,
        d.weakestEngines[0] ? `Weakest engine: ${d.weakestEngines[0].engine} (${d.weakestEngines[0].visibility}% of ${d.weakestEngines[0].answers} answers)` : null,
        d.weakestPromptKinds[0] ? `Weakest kind of prompt: ${d.weakestPromptKinds[0].promptKind} (${d.weakestPromptKinds[0].visibility}%)` : null,
        d.rivalsFirst[0] ? `Named first most often: ${names(d.rivalsFirst, (x) => `${x.brand} (${x.namedFirst})`)}` : null,
      ]);
      const tbl = table(["Site", "Kind", "Answers naming rivals, not you"], d.sitesCitingRivalsNotYou.slice(0, 5).map((x) => [x.site, x.kind || "–", x.answers]));
      return join([head + lead, facts, tbl]);
    }
    case "summary": {
      const y = d.yourBrand;
      const lead = y ? `${y.brand} is named in ${y.visibility}% of the ${d.answers} answers in the latest run (${fmtDate(d.run)}), ranked ${y.rank} of ${y.of}${d.leader ? `; ${d.leader.brand} leads at ${d.leader.visibility}%` : ""}.` : `The latest run (${fmtDate(d.run)}) has ${d.answers} answers on ${d.engines.join(", ")}.`;
      const facts = list([
        `${d.prompts} prompts on ${d.engines.join(", ")}`,
        d.topSites.length ? `Most cited: ${names(d.topSites, (x) => `${x.site} (${x.answers})`)}${d.yourSiteSharePct != null ? `; your own site is ${d.yourSiteSharePct}% of citations` : ""}` : null,
        y ? `Missing from ${d.absentFrom} prompts where two or more rivals are named` : null,
        d.weakestEngine && y ? `Weakest engine: ${d.weakestEngine.engine} (${d.weakestEngine.visibility}%)` : null,
        d.changeSincePrevious ? `Since the previous run (${fmtDate(d.changeSincePrevious.since)}): visibility ${sign(d.changeSincePrevious.visibilityChange)}` : null,
      ]);
      return join([head + lead, facts]);
    }
    default: return null;
  }
}

/** Questions worth asking next, as plain strings that work as questions on their own. */
export function followUps(plan, exec) {
  const r = exec && exec.result;
  if (!r || r.notRecorded || exec.intent === "define" || !exec.parts || !exec.parts.length) return [];
  const intent = exec.intent;
  const d = exec.parts[0].data || {};
  const own = exec.parts.some((p) => p.collection && p.collection.brand);
  const engs = (exec.parts[0].coverage.engines || []).map((e) => ENGINE_LABEL[e] || e);
  const other = (cur) => engs.find((e) => !cur.includes(e)) || (cur.includes("Gemini") ? "ChatGPT" : "Gemini");
  const gen = own ? ["Which prompts am I weakest on?", "Which sites cite my rivals but not me?", "What changed since the last run?"] : ["Which domains are cited most?", "Show me the answers"];
  let out;
  switch (intent) {
    case "engine_compare": out = ["Show me the answers", `Which sources does ${(d.engines || [])[0] && d.engines[0].engine ? d.engines[0].engine : "ChatGPT"} prefer?`, `Which sources does ${(d.engines || [])[1] && d.engines[1].engine ? d.engines[1].engine : "Gemini"} prefer?`]; break;
    case "why_cited": out = ["Show me the answers", `And on ${other((d.byEngine || []).map((x) => x.engine))}?`, "Which domains are cited most?"]; break;
    case "engine_sources": out = ["Show me the answers", `And on ${other([d.engine])}?`, engs.length > 1 ? `How did ${d.engine || "ChatGPT"} differ from ${other([d.engine])}?` : "Which domains are cited most?"]; break;
    case "changes": out = ["Which prompts am I weakest on?", "Which sites cite my rivals but not me?", "Summarize this campaign"]; break;
    case "weakest": out = ["What changed since the last run?", "Which sites cite my rivals but not me?", "Show me the answers"]; break;
    case "recommend": out = ["Which prompts am I weakest on?", "What changed since the last run?", "Show me the answers"]; break;
    case "summary": out = ["Which prompts am I weakest on?", "What changed since the last run?", engs.length > 1 ? `How did ${engs[0]} differ from ${engs[1]}?` : "Show me the answers"]; break;
    case "find_answers": out = ["Which domains are cited most?", ...gen]; break;
    case "sources": out = ["Show me the answers", engs.length ? `Which sources does ${engs[0]} prefer?` : null, ...gen]; break;
    default: out = [...gen, "Show me the answers"];
  }
  return [...new Set(out.filter(Boolean))].slice(0, 3);
}

function partReply(plan, intent, p, many) {
  const d = p.data, head = many ? `**${p.collection.name}**\n` : "";
  if (!p.coverage.answers && intent !== "data_status") return `${head}No answers in this scope.`;
  const deep = deepReply(intent, d, head);
  if (deep != null) return deep;
  switch (intent) {
    case "trend": {
      const lines = d.trend.map((t) => t.runs.length ? `**${t.brand}**, run by run: ${t.runs.map((x) => `${fmtDate(x.run)} ${pct(x.visibility)}`).join(" → ")}` : `**${t.brand}**: no finished runs to compare.`);
      return head + lines.join("\n");
    }
    case "compare": {
      if (!d.brands.length) return `${head}None of those brands is in these answers.`;
      const eng = d.byEngine.filter((e) => e.brands.length).map((e) => `- ${ENGINE_LABEL[e.engine] || e.engine}: ${e.brands.map((b) => `${b.brand} ${pct(b.visibility)}`).join(", ")}`);
      return `${head}${d.brands.map((b) => `- ${brandLine(b, p.coverage.answers)}`).join("\n")}${eng.length ? `\n\nBy engine (visibility):\n${eng.join("\n")}` : ""}`;
    }
    case "gaps": {
      const a = d.promptsWhereAbsent.map((x) => `- ${x.prompt} (rivals named: ${x.rivalsNamed.slice(0, 3).join(", ")})`);
      const s = d.sourceGaps.map((x) => `- ${x.site}${x.kind ? ` (${x.kind})` : ""}: cited in ${x.answersCitingWithRivalsOnly} answers that name rivals but not you`);
      return `${head}You're missing from ${d.absentCount} of ${d.of} prompts where two or more rivals are named.${a.length ? `\n${a.slice(0, 6).join("\n")}` : ""}${s.length ? `\n\nSites to get onto:\n${s.slice(0, 6).join("\n")}` : ""}`;
    }
    case "why": {
      const own = d.changes.find((c) => c.yours);
      const lead = own ? `Since the previous run (${fmtDate(d.previousRun)}), your visibility is ${sign(own.visibility)}.` : "There is no previous run to compare with.";
      const w = d.rivalWins.filter((x) => x.namedFirst).slice(0, 3).map((x) => `- ${x.brand} is named first in ${x.namedFirst} answers${x.inAnswersWithoutYou ? `, and appears without you in ${x.inAnswersWithoutYou}` : ""}`);
      const a = d.promptsWhereAbsent.slice(0, 3).map((x) => `- ${x.prompt}`);
      return `${head}${lead}${w.length ? `\n\nWhere rivals win:\n${w.join("\n")}` : ""}${a.length ? `\n\nPrompts you're missing from:\n${a.join("\n")}` : ""}`;
    }
    case "sources": {
      const s = d.sites.slice(0, 8).map((x) => `- ${x.site}${x.kind ? ` (${x.kind})` : ""}: cited in ${x.answersCiting} answers`);
      return `${head}${d.citations} citations${d.yourSiteCitations != null ? `, ${d.yourSiteCitations} to your own site (${pct(d.yourSiteShare)})` : ""}.${s.length ? `\n\nMost cited:\n${s.join("\n")}` : ""}`;
    }
    case "data_status":
      return head + d.engines.filter((e) => e.captured).map((e) => `- ${ENGINE_LABEL[e.engine] || e.engine}: ${e.captured} captured, ${e.withAnswer} with an answer${e.usageLimit ? `, ${e.usageLimit} stopped by a usage limit` : ""}`).join("\n");
    case "find_answers":
      return d.found ? `${head}${d.found} answer${d.found === 1 ? "" : "s"} found${d.found > d.answers.length ? `; the newest ${d.answers.length}` : ""}:\n${d.answers.map((a) => `- ${a.engine}, ${a.date}: "${a.prompt}": ${a.excerpt}`).join("\n")}` : `${head}No answers in this scope match that.`;
    case "searches":
      return `${head}The engines ran ${d.total} searches (${d.perAnswer} per answer)${d.namingYou != null ? `; ${d.namingYou} named you` : ""}.`;
    case "cards":
      return `${head}${d.answersWithCards} answers showed product cards.${(d.byBrand || []).slice(0, 5).map((b) => `\n- ${b.brand}: ${b.cards} cards, first in ${b.firstCards}`).join("")}`;
    default: {
      if (d.byEngine) return head + d.byEngine.map((e) => `**${ENGINE_LABEL[e.engine] || e.engine}** (${e.answers} answers)\n${e.brands.slice(0, 5).map((b) => `- ${brandLine(b, e.answers)}`).join("\n")}`).join("\n\n");
      if (d.topics) return head + d.topics.map((t) => `- ${t.topic}: your visibility ${pct(t.yourVisibility)} in ${t.answers} answers; most often first: ${t.mostOftenFirst || "–"}`).join("\n");
      if (d.prompts) return head + d.prompts.map((x) => `- ${x.prompt}: you're named on ${x.yourBrandNamedIn} engines`).join("\n");
      if (!d.brands || !d.brands.length) return `${head}No tracked brand is named in these answers.`;
      const lines = d.brands.map((b) => `- ${brandLine(b, p.coverage.answers)}`);
      const ch = (d.changeSincePrevious || []).filter((c) => c.visibility != null && c.visibility !== 0).slice(0, 3).map((c) => `${c.brand} ${sign(c.visibility)}`);
      return `${head}${lines.join("\n")}${ch.length ? `\n\nSince the previous run (${fmtDate(d.previousRun)}): ${ch.join("; ")}.` : ""}`;
    }
  }
}
