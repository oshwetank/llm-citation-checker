/*
 * defs.js — one plain definition for each control (0.78.0).
 *
 * The owner: "can we have like a hovering defination thing for each tool and
 * thing … this need to trigger after 2.5second". Controls that carry no
 * data-tip / data-term / title of their own get theirs from here, by
 * selector, as they appear (applyDefs, run by the panel on every render).
 * Glossary terms keep their own structured tooltip (data-term).
 */
export const DEFS = [
  ['[data-tab="analyze"]', "Analyze: one captured answer at a time — the brands it mentioned, the domains it used, the searches it ran."],
  ['[data-tab="dashboard"]', "Dashboard: everything you've captured, searchable, with filters for engine, date and campaign."],
  ['[data-tab="loader"]', "Campaigns: a list of prompts sent to several AI engines, measured the same way each run."],
  ['[data-tab="ask"]', "Ask: questions about your own captured data, answered on this computer."],
  ['[data-tab="about"]', "About: settings, display, the glossary of measures, and diagnostics."],
  [".brand-icon", "Open the CitoSkeleton web page in a new tab"],
  [".brand-title", "Go to the Dashboard: everything you have captured, with filters for engine, date and campaign."],
  ["#capToggle", "Pause or resume capturing your engine chats"],
  ["#openTab", "Open CitoSkeleton in a full browser tab"],
  ["#cbExport", "Export the campaign as an Excel workbook, CSV tables or a PDF report"],
  [".cp-run", "Send every prompt to every engine in this campaign now"],
  [".ho-btn", "Take this data, your question and a request to another AI in one click"],
  ["#askSend", "Send your question to the built-in AI"],
  ["#askClear", "Start a new conversation"],
  [".prompt-search", "Rows matching every word are shown, in any order"],
  [".db-search, #dbSearch", "Search your captured prompts, answers and the engines' own searches"],
  ["#setSave", "Save the settings above"],
  ["#setUndo", "Put the settings back as they were saved"],
];

/** Gives every matching control without a tip its definition. */
export function applyDefs(root = document) {
  applyTextDefs(root);
  relabelDomains(root);
  for (const [sel, text] of DEFS) {
    for (const n of root.querySelectorAll(sel)) {
      if (!n.hasAttribute("data-tip") && !n.hasAttribute("data-term")) n.setAttribute("data-tip", text);
    }
  }
}

/*
 * Definitions for column headers, tabs, chips and filter labels (1.1.2), looked up by the words on them: what the
 * thing counts and how it is worked out, in plain English, at most two sentences. The longer glossary entries
 * (data-term, src/lib/glossary.js) are used where a control already has one; these are for the ones that had none.
 */
const D = (list, text) => list.map((k) => [k, text]);
export const TEXT_DEFS = new Map([
  ...D(["share of voice", "sov"], "Of all the brand mentions in these answers, the share that went to this brand. Its mentions divided by the mentions of every tracked brand."),
  ...D(["visibility"], "The share of answers that name this brand at least once. Answers that mention it divided by all the answers in view."),
  ...D(["avg pos.", "avg position"], "Where the brand sits in the answer's list of brands, 1 being first. Averaged over only the answers that mention it."),
  ...D(["avg slot", "avg card slot"], "Where the brand's product card sits among the cards the engine showed, 1 being first. Averaged over the answers that showed one."),
  ...D(["prompt"], "The question that was sent to the engines. Every prompt is asked as a fresh chat on each engine."),
  ...D(["prompts"], "The questions that were sent to the engines, counted once each however many engines answered."),
  ...D(["runs mentioned"], "In how many of the campaign's runs the answers to this prompt named the brand. Each run asks the prompt again."),
  ...D(["site cited", "its site cited"], "Whether an answer linked to a page of the brand's own website. Counted per answer, not per link."),
  ...D(["mentions"], "How many times brand names appear in the answers in view. Every mention counts, so one answer can add several."),
  ...D(["gap"], "How far this brand's visibility is from the best-placed rival's, in percentage points. A negative number means a rival is ahead."),
  ...D(["citations"], "How many times an engine linked to a page of this domain in its answers. Each page linked in each answer counts once."),
  ...D(["change", "Δ"], "How far the number moved compared with the comparison run or period. Up is better for visibility, share and citations."),
  ...D(["Δ sov", "Δ share of voice"], "The change in share of voice against the comparison period, in percentage points."),
  ...D(["cited in"], "How many answers linked at least one page of this domain. An answer counts once however many of its pages it linked."),
  ...D(["read only"], "Pages the engine opened while searching but never linked in its answer. They are counted apart from citations."),
  ...D(["mentioned when cited"], "Of the answers that cited this domain, the share that also named the brand. It shows whether the page helps the brand get named."),
  ...D(["impact"], "How the brand's visibility in answers that cited this domain compares with its visibility in all answers, in percentage points."),
  ...D(["cards"], "Product cards (picture, price, store) that the engines showed in their answers."),
  ...D(["card share"], "Of all the product cards shown, the share that belonged to this brand."),
  ...D(["outcome"], "What happened for the brand in this answer: named first, named, cited without a name, or not mentioned."),
  ...D(["order"], "The order in which brands are first named in the answer, 1 being the first brand named."),
  ...D(["type", "kind"], "The kind of source: review site, retailer, forum, a brand's own site and so on. It is judged from the domain and the page."),
  ...D(["domain"], "The website address, without the page path, of a source the engine read or cited."),
  ...D(["domains"], "Whole websites, counted once each however many of their pages were read or cited."),
  ...D(["pages"], "Individual web pages, counted one by one rather than rolled up to their domain."),
  ...D(["surfaced unprompted", "unprompted"], "Brands the engine named without the prompt naming them. It shows who comes to mind for this kind of question."),
  ...D(["parts with a cited page"], "The share of the answer's parts (sentences or claims) that sit beside at least one cited page."),
  ...D(["silent on", "silent"], "Engines that answered this prompt without mentioning the brand at all."),
  ...D(["fan-out", "fan-outs"], "The extra searches an engine ran behind one prompt to build its answer."),
  ...D(["branded"], "Prompts that name your brand, such as comparisons and reviews of it."),
  ...D(["informational"], "Prompts that name no brand and ask for information or advice. They show who the engine picks on its own."),
  ...D(["cited"], "A page of this domain was linked in the answer as a source."),
  ...D(["read"], "The engine opened a page of this domain while searching, whether or not it linked it."),
  ...D(["gap answers"], "Answers that left this brand out while naming at least one rival."),
  ...D(["share of answers"], "The share of all answers in view that fall in this group."),
  ...D(["by run"], "One point per run. Each run asks every prompt again on each engine."),
  ...D(["week"], "Runs grouped by calendar week, so each point averages that week's answers."),
  ...D(["month"], "Runs grouped by calendar month, so each point averages that month's answers."),
  ...D(["runs"], "Which run's answers to show. Each run asks every prompt again on each engine."),
  ...D(["compare to"], "A second run or period to measure change against."),
  ...D(["viewing as"], "The brand the numbers are worked out for. Every other tracked brand counts as a rival."),
  ...D(["engines"], "Which AI engines' answers are included."),
  ...D(["tags"], "Show only prompts carrying these tags."),
  ...D(["more filters"], "Narrow the answers by prompt type, location and other details."),
  ...D(["all prompts"], "Every prompt in the campaign."),
  ...D(["you"], "This is your own brand."),
  ...D(["its pages"], "The pages of this domain that the engines cited."),
  ...D(["site sections"], "Cited pages grouped by the first part of their address."),
  ...D(["most cited"], "Ranked by how many times the engines linked to them."),
  ...D(["new this period"], "Appeared in this period but not in the one it is compared with."),
  ...D(["mentioned first", "mentioned first everywhere"], "Answers where the brand was the first brand named."),
  ...D(["missing somewhere"], "Prompts where at least one engine left the brand out."),
  ...D(["pictures"], "Images the engine showed with its answer, counted by picture."),
  ...D(["searches"], "The web searches the engine ran while writing this answer."),
  ...D(["pages cited"], "Pages the answer linked as sources, out of the pages the engine read."),
  ...D(["brands with a cited page"], "Brands named in the answer that also have a page cited next to them, out of all brands named."),
]);
const HDR_SEL = ".cd-thc, .cd-c, .cd-r, .cd-tab, .cd-chip, .cd-k, th, .at-th, .at-kpi-k, .at-glance-col > h2, .ap-th";
const norm = (s) => String(s || "").toLowerCase().replace(/[▲▼↕↑↓⇅▴▾]/g, "").replace(/\s*[·(].*$/, "").replace(/\s+/g, " ").trim();
/** Gives column headers, tabs, chips and filter labels their definition, by the words on them. */
export function applyTextDefs(root = document) {
  for (const n of root.querySelectorAll(HDR_SEL)) {
    if (n.hasAttribute("data-tip") || n.hasAttribute("data-term") || n.hasAttribute("title") || n.querySelector(".cd-info")) continue;
    const t = TEXT_DEFS.get(norm(n.textContent));
    if (t) n.setAttribute("data-tip", t);
  }
}

/*
 * A web address is a "domain" on screen (1.1.2). The type names the analysis sends ("Review sites", "Rival brand
 * sites", ...) are keys that other code compares against, so they are not renamed at the source; what the person
 * reads is relabelled here, in text, tooltips and exports' own pages. "Your site" stays: that is the owner's website.
 */
const DOMAIN_WORDS = [
  ["Review & comparison sites", "Review & comparison domains"], ["Review & comparison site", "Review & comparison domain"],
  ["Rival brand sites", "Rival brand domains"], ["Rival brand site", "Rival brand domain"],
  ["Review sites", "Review domains"], ["Public or reference site", "Public or reference domain"],
  ["Public & reference sites", "Public & reference domains"],
];
const DOMAIN_RE = new RegExp(DOMAIN_WORDS.map(([a]) => a.replace(/[&]/g, "&")).join("|"));
const DOMAIN_MAP = new Map(DOMAIN_WORDS);
// Only a text that is the label, alone or between dots: never words inside a captured sentence or title.
const swapWords = (t) => t.split(" · ").map((x) => (DOMAIN_MAP.has(x.trim()) ? x.replace(x.trim(), DOMAIN_MAP.get(x.trim())) : x)).join(" · ");
const CAPTURED = ".answer, .at-answer-body, .at-prompt, a, blockquote, pre, [contenteditable]";
export function relabelDomains(root = document) {
  const base = root.nodeType === 9 ? root.body : root;
  if (!base) return;
  const w = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentNode;
    if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || !DOMAIN_RE.test(n.nodeValue) || p.closest(CAPTURED)) continue;
    const v = swapWords(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  for (const a of ["title", "data-tip", "aria-label", "placeholder"]) {
    for (const el of base.querySelectorAll(`[${a}]`)) { const v = el.getAttribute(a); if (DOMAIN_RE.test(v)) el.setAttribute(a, swapWords(v)); }
  }
}
/** For pages that do not run the panel's own observer (the report, the export page). */
export function autoRelabel() {
  let q = false;
  const go = () => { q = false; relabelDomains(document); };
  new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(go); } }).observe(document.documentElement, { childList: true, subtree: true });
  go();
}
