/*
 * lib/exportDoc.js — turns one or more captured records into a clean,
 * "save this conversation" document: prompt, full answer (with ChatGPT's
 * inline citations rendered as numbered footnotes linked to the matching
 * source), then organized sections for sources / fan-out queries / brand
 * mentions / products / places / entities.
 *
 * Two consumers:
 *  - panel.js: direct ".html" file download (one conversation or a bulk,
 *    multi-section document from Saved Conversations).
 *  - ui/export.html: renders the same HTML into a real page, then the user
 *    hits Ctrl+P / the page's Print button and saves as PDF via the browser's
 *    native print engine — no vendored PDF library, no remote code, prints
 *    with real (selectable) text.
 *
 * ChatGPT vs Gemini: ChatGPT embeds inline citation markers in the answer
 * text (see adapters/chatgpt.js tokenizeAnswerMarkup) which we can resolve to
 * numbered footnotes. Gemini's web app does not expose inline citation
 * positions at all — its answer is already plain text, so a Gemini export
 * gets the full answer plus a separate, unnumbered source list. This is a
 * real platform limitation (documented in project memory), not a bug here.
 */

import { brandsOf } from "./brandVerdict.js";
import { tokenizeAnswerMarkup } from "../adapters/chatgpt.js";
import { ANSWER_TEXT_CAP } from "../schema.js";
import { computeSearchFunnel } from "./funnel-omitted.js";
import { analyzeFanout } from "./fanout.js";
import { normalizeMentions } from "./mention-list.js";
import { hrefOf } from "./safeUrl.js";

/* Placeholder delimiters for inline HTML spliced back in after the markdown
 * pass (footnote links, bolded entity names).
 *
 * These used to be plain spaces — the token was " P0 " — which made
 * substitution silently depend on surrounding whitespace surviving the block
 * parser. It routinely didn't: a marker at the END of a paragraph lost its
 * trailing space to the line trim, and a citation that was the ONLY content
 * of a paragraph lost both. In each case the regex missed and a literal "P0"
 * was printed into the finished document. Perplexity citations sit at the end
 * of a sentence almost every time, and one of them was alone in its own
 * paragraph, so both variants showed up in the very first real export.
 *
 * U+27E6/U+27E7 are mathematical white square brackets: they pass through
 * esc() untouched, mean nothing to the markdown parser, and do not occur in
 * ordinary answer text — so matching no longer depends on whitespace at all.
 */
const PLACEHOLDER_OPEN = "⟦P";
const PLACEHOLDER_CLOSE = "⟧";
const PLACEHOLDER_RE = /⟦P(\d+)⟧/g;
const LINK_OPEN = "⟦L";
const LINK_RE = /⟦L(\d+)⟧/g;
// [label](http(s)://address), one level of parentheses allowed inside the
// address (Wikipedia's "…_(disambiguation)").
const MD_LINK_RE = /\[([^\[\]\n]{1,300})\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)/g;

// Display name per engine. Kept in one place so a new engine can never again
// inherit another engine's label by default — see the note on `model` in
// buildExportModel().
const PLATFORM_LABELS = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  grok: "Grok",
  aimode: "AI Mode",
  aio: "AI Overviews",
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Page titles/snippets scraped by ChatGPT sometimes arrive with un-decoded
// HTML entities baked into the text (e.g. a title literally containing the 6
// characters "&amp;" instead of "&", from the source page's raw <title> tag).
// Decode the common ones before esc() re-escapes them, or the export would
// show a double-escaped "&amp;amp;" instead of a clean "&".
function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}
function escText(s) {
  return esc(decodeEntities(s));
}

function fmtDate(ts) {
  if (!ts) return "Unknown date";
  try {
    return new Date(ts).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch (_) {
    return String(ts);
  }
}

/* ---------- minimal markdown -> HTML (headings, bold, bullets, tables, paragraphs) ----------
 * `raw` must already be safe to HTML-escape wholesale — any trusted inline
 * HTML (footnote links, bolded entity/product names) is passed via
 * `placeholders` and spliced back in after escaping + block parsing, so
 * nothing we generate ourselves gets double-escaped or mangled by the
 * markdown pass, and nothing from the answer text can break out of it.
 */
function markdownToHtml(raw, placeholders) {
  let text = esc(raw).replace(/\r\n?/g, "\n");
  // A line break the engine wrote as "<br>" (1.0.2): Gemini breaks lines in
  // a table cell that way ("**HDFC Life** <br>*Click 2 Protect*"), and Analyze
  // printed "<br>" 15 times in one answer (live run, 22 Nov 2026). Escaped
  // above like all text; only this exact tag is given back, as a break.
  text = text.replace(/&lt;br\s*\/?&gt;/gi, "\u0007");
  // Links, "[Hotel Pinecrest](https://www.google.com/travel/…)": Gemini links
  // every hotel it names. Left as text they printed as the bracket, the name
  // and a 200-character address, which is not the answer as it was shown
  // (reported: "the format in which the answer came, it was not captured").
  // Only http(s) addresses become links; the text is already escaped, so
  // neither part can open a tag or leave the attribute. Each link is set
  // aside before the emphasis passes, which would otherwise read the "_" and
  // "*" inside an address as markup.
  const links = [];
  text = text.replace(MD_LINK_RE, (_, label, url) => {
    links.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    return `${LINK_OPEN}${links.length - 1}${PLACEHOLDER_CLOSE}`;
  });
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  // Underscore emphasis (ChatGPT sometimes uses _x_ instead of *x*) — require a
  // non-word char or line start/end just outside so snake_case_words aren't touched.
  text = text.replace(/(^|[^\w])_([^_\n]+)_($|[^\w])/g, "$1<em>$2</em>$3");

  const lines = text.split("\n");
  const blocks = [];
  let i = 0;
  let para = [];
  const flushPara = () => {
    if (para.length) {
      blocks.push(`<p>${para.join("<br>")}</p>`);
      para = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushPara();
      i++;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushPara();
      const level = Math.min(heading[1].length + 1, 6); // shift down one so H1 stays the doc title
      blocks.push(`<h${level}>${heading[2]}</h${level}>`);
      i++;
      continue;
    }

    // A rule between sections, "---" (1.4.1): Gemini divides its answers
    // with one and the report printed the three dashes as text.
    if (/^(?:-[ \t]*){3,}$|^(?:\*[ \t]*){3,}$|^(?:_[ \t]*){3,}$/.test(trimmed)) {
      flushPara();
      blocks.push("<hr>");
      i++;
      continue;
    }

    if (/^\|.*\|$/.test(trimmed)) {
      flushPara();
      const rows = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        rows.push(lines[i].trim());
        i++;
      }
      // drop a markdown separator row like |---|---|
      const dataRows = rows.filter((r) => !/^\|[\s:|-]+\|$/.test(r));
      if (dataRows.length) {
        const cellsOf = (r) => r.slice(1, -1).split("|").map((c) => c.trim());
        const [head, ...body] = dataRows;
        let table = '<div class="table-wrap"><table><thead><tr>';
        table += cellsOf(head).map((c) => `<th>${c}</th>`).join("");
        table += "</tr></thead><tbody>";
        for (const r of body) table += "<tr>" + cellsOf(r).map((c) => `<td>${c}</td>`).join("") + "</tr>";
        table += "</tbody></table></div>";
        blocks.push(table);
      }
      continue;
    }

    if (trimmed.includes("\t")) {
      flushPara();
      const rows = [];
      while (i < lines.length && lines[i].includes("\t")) {
        rows.push(lines[i]);
        i++;
      }
      if (rows.length >= 2) {
        const [head, ...body] = rows;
        const headCells = head.split("\t").map((c) => c.trim()).filter(Boolean);
        let table = '<div class="table-wrap"><table><thead><tr>';
        table += headCells.map((c) => `<th>${c}</th>`).join("");
        table += "</tr></thead><tbody>";
        for (const r of body) {
          const cells = r.split("\t").map((c) => c.trim());
          table += "<tr>" + cells.map((c) => `<td>${c}</td>`).join("") + "</tr>";
        }
        table += "</tbody></table></div>";
        blocks.push(table);
        continue;
      }
    }

    if (/^[-*]\s+/.test(trimmed)) {
      flushPara();
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${lines[i].trim().replace(/^[-*]\s+/, "")}</li>`);
        i++;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushPara();
      // The list starts where the answer's numbers do (1.4.1): ChatGPT writes
      // "2. …", a paragraph, "3. …", and each item read "1." on the report.
      const start = parseInt(trimmed, 10);
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${lines[i].trim().replace(/^\d+\.\s+/, "")}</li>`);
        i++;
      }
      blocks.push(start > 1 ? `<ol start="${start}">${items.join("")}</ol>` : `<ol>${items.join("")}</ol>`);
      continue;
    }

    // Ignore standalone "+1", "+2" lines from scraped citation badges
    if (/^\+\d+$/.test(trimmed)) {
      i++;
      continue;
    }

    para.push(trimmed);
    i++;
  }
  flushPara();

  let html = blocks.join("\n");
  if (links.length) html = html.replace(LINK_RE, (_, n) => links[Number(n)] ?? "");
  if (placeholders && placeholders.length) {
    html = html.replace(PLACEHOLDER_RE, (_, n) => placeholders[Number(n)] ?? "");
  }
  return html.replace(/\u0007/g, "<br>");
}

/* ---------- ChatGPT: inline citation markers -> numbered footnotes ---------- */
function renderChatGptAnswer(record) {
  const segs = tokenizeAnswerMarkup(record.answerText || "");
  const markerToSource = new Map();
  for (const s of record.sources || []) {
    for (const id of (s.platformSpecific && s.platformSpecific.markerIds) || []) {
      markerToSource.set(id, s);
    }
  }

  const footnotes = []; // [{ n, source }]
  const footnoteBySourceUrl = new Map();
  let unresolvedCitations = false;

  let raw = "";
  const placeholders = [];
  const place = (html) => {
    const tok = PLACEHOLDER_OPEN + placeholders.length + PLACEHOLDER_CLOSE;
    placeholders.push(html);
    return tok;
  };

  // One piece of answer text to markdown-ready raw, with its citations
  // numbered in the same footnote list as the rest of the answer.
  const convert = (text) => {
    let out = "";
    for (const seg of tokenizeAnswerMarkup(text || "")) {
      if (seg.type === "text") out += seg.value;
      else if (seg.type === "entity" || seg.type === "product") out += place(`<strong>${esc(seg.name)}</strong>`);
      else if (seg.type === "cite") out += citeHtml(seg.ids);
    }
    return out;
  };
  const citeHtml = (ids) => {
    const nums = [];
    for (const id of ids) {
      const src = markerToSource.get(id);
      if (!src) { unresolvedCitations = true; continue; }
      let n = footnoteBySourceUrl.get(src.url);
      if (!n) {
        n = footnotes.length + 1;
        footnoteBySourceUrl.set(src.url, n);
        footnotes.push({ n, source: src });
      }
      if (!nums.includes(n)) nums.push(n);
    }
    return nums.length ? place(nums.map((n) => `<sup class="fn"><a href="#fn-${record.captureId}-${n}">[${n}]</a></sup>`).join("")) : "";
  };

  // A generative-UI answer (lib/genui.js, 0.60.2) is drawn as ChatGPT drew
  // it: text, then cards with the picture on the left, a badge, the product
  // name, its titles and notes, then the form with ChatGPT's own choices
  // selected. Reported: the answer "as ChatGPT showed it" was a column of
  // plain text, nothing like the page.
  const blocks = record.platformSpecific && Array.isArray(record.platformSpecific.genUiBlocks) ? record.platformSpecific.genUiBlocks : null;
  if (blocks && blocks.length) {
    // One line of a card. A leading "2. " would be read as a list and
    // renumbered "1.", so the space after the number is kept from the
    // list pass with a zero-width joiner.
    const line = (t) => markdownToHtml(convert(String(t).replace(/^(\d+\.)\s+/, "$1\u200d ")), placeholders).replace(/^<p>([\s\S]*)<\/p>$/, "$1").replace(/\u200d /g, " ");
    // A card ChatGPT sent without its picture takes the picture of the
    // product it shows (1.4.1: the report's four cards were grey boxes while
    // their products had pictures). Matched by name, words in order.
    const words = (s) => String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const productPic = (name) => {
      const w = words(name);
      if (!w.length) return null;
      const ps = (record.products || []).filter((p) => p && /^https:\/\//.test(String(p.image || "")));
      const hit = ps.find((p) => words(p.name).join(" ") === w.join(" "))
        || ps.find((p) => { const pw = new Set(words(p.name)); return w.every((x) => pw.has(x)); })
        || ps.find((p) => { const pw = new Set(words(p.name)); return w.length > 1 && w.slice(1).filter((x) => x.length >= 4 && pw.has(x)).length >= Math.min(2, w.length - 1) && pw.has(w[0]); });
      return hit ? hit.image : null;
    };
    const html = blocks.map((b) => {
      if (b.type === "md") return markdownToHtml(convert(b.text), placeholders);
      if (b.type === "card") {
        const picUrl = b.image && /^https:\/\//.test(b.image.url) ? b.image.url : productPic(b.name);
        // Eager, not lazy: a lazy picture on a later page isn't loaded when
        // the report is printed.
        const pic = picUrl
          ? `<div class="gu-pic"><img src="${esc(picUrl)}" alt="${escText(b.name || "")}" referrerpolicy="no-referrer"></div>`
          : `<div class="gu-pic gu-pic-none"></div>`;
        // Bullets that follow each other are one list, as on the page.
        const merged = [];
        (b.parts || []).forEach((p) => {
          const prev = merged[merged.length - 1];
          if (p.kind === "md" && /^[-*]\s+/.test(p.text) && prev && prev.kind === "md" && /^[-*]\s+/.test(prev.text)) prev.text += "\n" + p.text;
          else merged.push({ ...p });
        });
        const parts = merged.map((p) => {
          if (p.kind === "badge") return `<span class="gu-badge${p.tone ? ` tone-${esc(p.tone)}` : ""}">${line(p.text)}</span>`;
          if (p.kind === "name") return `<div class="gu-name">${line(p.text)}</div>`;
          if (p.kind === "title") return `<div class="gu-title gu-${esc(p.size || "md")}">${line(p.text)}</div>`;
          if (p.kind === "text") return `<div class="gu-text${p.size === "sm" ? " gu-sm" : ""}${p.tone ? ` tone-${esc(p.tone)}` : ""}">${line(p.text)}</div>`;
          return markdownToHtml(convert(p.text), placeholders);
        }).join("");
        return `<div class="gu-card">${pic}<div class="gu-body">${parts}</div></div>`;
      }
      if (b.type === "form") {
        const groups = (b.groups || []).map((g) =>
          (g.label ? `<div class="gu-q">${escText(g.label)}</div>` : "") +
          g.options.map((o) => `<div class="gu-opt${o === g.selected ? " on" : ""}"><span class="gu-radio" aria-hidden="true"></span>${escText(o)}</div>`).join("")).join('<div class="gu-sep"></div>');
        const checks = (b.checks || []).map((c) => `<div class="gu-opt gu-check${c.checked ? " on" : ""}"><span class="gu-box" aria-hidden="true"></span>${escText(c.label)}</div>`).join("");
        const btn = b.button ? `<div class="gu-btn">${escText(b.button)}</div>` : "";
        return `<div class="gu-form" role="group" aria-label="The follow-up form ChatGPT showed">${groups}${checks}${btn}</div>`;
      }
      return "";
    }).join("\n");
    return { bodyHtml: html, footnotes, unresolvedCitations };
  }

  for (const seg of segs) {
    if (seg.type === "text") {
      raw += seg.value;
    } else if (seg.type === "entity" || seg.type === "product") {
      raw += place(`<strong>${esc(seg.name)}</strong>`);
    } else if (seg.type === "cite") {
      const nums = [];
      for (const id of seg.ids) {
        const src = markerToSource.get(id);
        if (!src) {
          unresolvedCitations = true;
          continue;
        }
        let n = footnoteBySourceUrl.get(src.url);
        if (!n) {
          n = footnotes.length + 1;
          footnoteBySourceUrl.set(src.url, n);
          footnotes.push({ n, source: src });
        }
        if (!nums.includes(n)) nums.push(n);
      }
      if (nums.length) {
        raw += place(nums.map((n) => `<sup class="fn"><a href="#fn-${record.captureId}-${n}">[${n}]</a></sup>`).join(""));
      }
    }
    // productsBulk / map: carousel metadata, nothing meaningful inline —
    // those items already appear in the Products / Places sections below.
  }

  return { bodyHtml: markdownToHtml(raw, placeholders), footnotes, unresolvedCitations };
}

/* ---------- Gemini: plain answer text, no inline citation positions ---------- */
function renderGeminiAnswer(record) {
  return { bodyHtml: markdownToHtml(record.answerText || "", []), footnotes: [], unresolvedCitations: false };
}

/* ---------- Perplexity: [[cite:URL]] markers -> numbered footnotes ----------
 *
 * Deliberately its own renderer rather than a reuse of the ChatGPT one.
 * ChatGPT's path is built on that platform's `turnNkindM` marker ids and a
 * markerIds lookup on each source; Perplexity has neither. It instead puts
 * the EXACT source URL on the citation element in the DOM
 * (data-pplx-citation-url), which the harvester turns into a positional
 * [[cite:URL]] marker — so the URL itself is the key, and no id mapping is
 * needed at all. Forcing that through ChatGPT's shape is exactly the kind
 * of assumption-leak this codebase has been unwinding.
 *
 * Being URL-keyed also means a citation can never go "unresolved" the way
 * ChatGPT's can: even if the source isn't in record.sources (an older
 * capture, a step the panel didn't list), the marker still carries a real
 * URL, so the footnote is emitted with the domain as its label rather than
 * silently dropped.
 */
const PPLX_CITE_RE = /\[\[cite:(https?:\/\/[^\]\s]+)\]\]/g;

function renderPerplexityAnswer(record) {
  const text = record.answerText || "";
  PPLX_CITE_RE.lastIndex = 0;
  if (!PPLX_CITE_RE.test(text)) {
    // No markers: a capture taken before positional citations existed, or an
    // answer that genuinely cited nothing. Render it plainly rather than
    // pretending otherwise.
    return { ...renderGeminiAnswer(record), hasCitations: false };
  }
  PPLX_CITE_RE.lastIndex = 0;

  const byUrl = new Map();
  for (const s of record.sources || []) if (s && s.url) byUrl.set(s.url, s);

  const footnotes = [];
  const numByUrl = new Map();
  const placeholders = [];
  const place = (html) => {
    const tok = PLACEHOLDER_OPEN + placeholders.length + PLACEHOLDER_CLOSE;
    placeholders.push(html);
    return tok;
  };

  let raw = "";
  let cursor = 0;
  let m;
  while ((m = PPLX_CITE_RE.exec(text))) {
    raw += text.slice(cursor, m.index);
    const url = m[1];
    let n = numByUrl.get(url);
    if (!n) {
      n = footnotes.length + 1;
      numByUrl.set(url, n);
      // Fall back to a minimal source built from the URL itself when the
      // record doesn't carry one — see the note above on why this can't be
      // "unresolved".
      const src = byUrl.get(url) || { url, domain: domainFromUrl(url), title: "" };
      footnotes.push({ n, source: src });
    }
    raw += place(`<sup class="fn"><a href="#fn-${record.captureId}-${n}">[${n}]</a></sup>`);
    cursor = m.index + m[0].length;
  }
  raw += text.slice(cursor);

  return { bodyHtml: markdownToHtml(raw, placeholders), footnotes, unresolvedCitations: false, hasCitations: true };
}

function domainFromUrl(u) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch (_) {
    return String(u || "").replace(/^https?:\/\//, "").split("/")[0] || "";
  }
}

/* ---------- build one conversation's export model ---------- */
export function buildExportModel(record) {
  // Defense-in-depth: light records (as returned by the "get-records" list
  // endpoint) have answerText stripped for popup speed — building a document
  // from one silently produces an empty, otherwise-fine-looking export. Both
  // current callers (panel.js exportRecordsAsHtml, ui/export.js) always
  // fetch the full record via "get-record" first, so this should never fire;
  // it's here so a future caller mistake fails loudly instead of shipping a
  // hollow PDF.
  if (!record.answerText && (record.answerChars || 0) > 0) {
    console.warn(
      "buildExportModel: record has answerChars but no answerText — pass the FULL record (get-record), not a light list row (get-records).",
      record.captureId
    );
  }
  const isChatGpt = record.platform === "chatgpt";
  // Grok's adapter converts its own <grok:render card_id="…">…</grok:render>
  // tags into the same [[cite:URL]] marker Perplexity's DOM harvester
  // writes (see grok.js's convertGrokCitationMarkers) specifically so it
  // could reuse this renderer rather than needing its own — the underlying
  // shape (a URL-keyed positional marker) is identical for both.
  const usesCiteMarker = ["perplexity", "grok", "aio", "aimode", "gemini"].includes(record.platform);
  const rendered = isChatGpt
    ? renderChatGptAnswer(record)
    : usesCiteMarker
      ? renderPerplexityAnswer(record)
      : renderGeminiAnswer(record);
  const { bodyHtml, footnotes, unresolvedCitations } = rendered;
  // Only claims inline citations when the answer ACTUALLY carried positional
  // markers. A capture taken before those existed (or converted from none
  // found) renders plainly and must not advertise numbered footnotes it
  // doesn't have.
  const hasInlineCitations = isChatGpt || (usesCiteMarker && rendered.hasCitations === true);

  return {
    captureId: record.captureId,
    platform: record.platform,
    // Falls back to the ENGINE name, never another engine's. This used to
    // be `isChatGpt ? "ChatGPT" : "Gemini"` — a two-platform assumption from
    // when there were only two, which stamped every Perplexity, Grok and
    // Claude export with the header "GEMINI". Same class of bug as the
    // gpt-4o model default in the Analyze panel: a missing value filled in
    // with a confident wrong one. Perplexity captures carry no model field
    // at all (see adapters/perplexity.js), so this path is the common case
    // for them, not an edge.
    model: record.model || PLATFORM_LABELS[record.platform] || "Unknown engine",
    prompt: record.userPrompt || "(no prompt captured)",
    title: record.generatedTitle || null,
    capturedAt: record.capturedAt,
    bodyHtml,
    footnotes,
    hasInlineCitations,
    unresolvedCitations, // some cite markers pointed at a source not in this record — old capture, pre-markerIds
    truncated: (record.answerText || "").length >= ANSWER_TEXT_CAP,
    sources: record.sources || [],
    fanout: record.fanout || { search: [], shopping: [], image: [] },
    brandMentions: brandsOf(record),
    products: record.products || [],
    places: record.places || [],
    entities: record.entities || [],
    // The Analyze tab's own analysis, carried into the document so an export
    // is a complete record of what the tool concluded — not just the
    // conversation it concluded it from. Asked for so a whole Analyze view
    // can be shared for diagnosis in one file.
    funnel: computeSearchFunnel(record),
    fanoutAnalysis: analyzeFanout(
      [].concat(
        (record.fanout && record.fanout.search) || [],
        (record.fanout && record.fanout.shopping) || [],
        (record.fanout && record.fanout.image) || []
      ),
      record.sources || []
    ),
    // Diagnostics, so a shared export can be debugged without also needing
    // the raw payload: which adapter version produced this, whether it fell
    // back, and anything it recorded on the way.
    diagnostics: {
      captureId: record.captureId,
      platform: record.platform,
      model: record.model || null,
      schemaVersion: record.schemaVersion || null,
      searched: !!record.searched,
      turnUseCase: record.turnUseCase || null,
      answerChars: record.answerChars || 0,
      sourceCount: (record.sources || []).length,
      citedCount: (record.sources || []).filter((x) => x.outcome === "cited").length,
      productCount: (record.products || []).length,
      placeCount: (record.places || []).length,
      brandCount: brandsOf(record).length,
      extraction: record._extraction || null,
    },
    // Image URLs are hosted externally (images.openai.com / merchant CDNs),
    // not something this extension fetches — the exported document just
    // references them like any normal <img src>, so this works both in the
    // extension's export.html page (MV3's default CSP doesn't restrict
    // img-src) and in the plain downloaded .html file. They CAN'T be inlined
    // as self-contained data: URIs without a host_permissions change, so old
    // captures may show a broken image if the CDN URL has since expired —
    // handled with a sized placeholder + onerror fallback, not a hard failure.
    images: record.images || [],
    reasoning: (record.platformSpecific && record.platformSpecific.reasoning) || null,
  };
}

/* ---------- section renderers shared by single + bulk documents ---------- */
function renderSourcesSection(model) {
  if (model.hasInlineCitations && model.footnotes.length) {
    const rows = model.footnotes
      .map(
        ({ n, source }) => `<li id="fn-${model.captureId}-${n}"><span class="fn-num">[${n}]</span>
          <a href="${esc(hrefOf(source.url))}" target="_blank" rel="noreferrer">${escText(source.title || source.domain)}</a>
          <span class="muted"> — ${escText(source.domain)}</span>${source.snippet ? `<div class="snippet">${escText(source.snippet)}</div>` : ""}
        </li>`
      )
      .join("\n");
    const citedUrls = new Set(model.footnotes.map((f) => f.source.url));
    const others = model.sources.filter((s) => !citedUrls.has(s.url));
    const othersHtml = others.length
      ? `<h4>Also fetched (not cited in the answer)</h4><ul class="src-list muted">${others
          .map((s) => `<li><a href="${esc(hrefOf(s.url))}" target="_blank" rel="noreferrer">${escText(s.title || s.domain)}</a> — ${escText(s.domain)}</li>`)
          .join("")}</ul>`
      : "";
    return `<h3>Sources</h3><ol class="src-list">${rows}</ol>${othersHtml}`;
  }
  if (!model.sources.length) return "";
  // No resolved footnotes — either Gemini (no inline citation positions at
  // all) or a ChatGPT capture that predates markerIds. Mirror the tight
  // footnote-branch layout instead of a full snippet per source: a snippet
  // under EVERY fetched result reads as a wall of text once there are more
  // than a handful (a real export with 15 sources made this obvious) — show
  // the fuller detail only for what was actually cited, a compact line for
  // the rest.
  const note = model.platform === "gemini"
    ? `<p class="muted">Gemini doesn't expose where in the answer each source was used, so citations aren't numbered inline — here's everything it drew on.</p>`
    : model.platform === "perplexity"
      // Perplexity DOES expose inline citation positions (each carries the
      // exact source URL in the DOM), so reaching this branch means the
      // capture simply predates that harvesting — not that the platform
      // cannot do it. Saying "couldn't be matched" here would have been
      // actively misleading, and re-capturing genuinely fixes it.
      ? `<p class="muted">This capture was taken before inline citation positions were harvested for Perplexity, so sources are listed but not numbered inline. Re-run the prompt to get numbered footnotes.</p>`
      : `<p class="muted">Citation markers in this answer couldn't be matched to a source (capture predates citation-source linking) — sources are listed but not numbered inline.</p>`;
  const cited = model.sources.filter((s) => s.outcome === "cited");
  const rest = model.sources.filter((s) => s.outcome !== "cited");
  const detailed = (s) =>
    `<li><a href="${esc(hrefOf(s.url))}" target="_blank" rel="noreferrer">${escText(s.title || s.domain)}</a>
      <span class="muted"> — ${escText(s.domain)}</span>${s.snippet ? `<div class="snippet">${escText(s.snippet)}</div>` : ""}
    </li>`;
  const compact = (s) =>
    `<li><a href="${esc(hrefOf(s.url))}" target="_blank" rel="noreferrer">${escText(s.title || s.domain)}</a> — ${escText(s.domain)}</li>`;
  const citedHtml = cited.length ? `<ol class="src-list">${cited.map(detailed).join("\n")}</ol>` : "";
  const restLabel = cited.length ? "Also fetched (not cited in the answer)" : "Fetched";
  const restHtml = rest.length
    ? `${cited.length ? `<h4>${restLabel}</h4>` : ""}<ul class="src-list muted">${rest.map(compact).join("")}</ul>`
    : "";
  return `<h3>Sources</h3>${note}${citedHtml}${restHtml}`;
}

// At-a-glance numbers, immediately after the header, so a shared export
// answers "how did we do" before the reader scrolls through the answer.
function renderSnapshotSection(model) {
  const d = model.diagnostics || {};
  const fa = model.fanoutAnalysis || {};
  const named = brandsOf(model).filter((b) => b.count > 0);
  const shownOnly = brandsOf(model).length - named.length;
  const omitted = ((model.funnel || {}).omittedBrands || []).length;
  const cells = [
    ["Brands mentioned", String(named.length)],
    ["Shown, not mentioned", String(shownOnly)],
    ["Retrieved but dropped", String(omitted)],
    ["Sources cited", `${d.citedCount || 0} of ${d.sourceCount || 0}`],
    ["Sub-queries", String(fa.count || 0)],
    ["Fan-out breadth", (fa.benchmark && fa.benchmark.label) || "—"],
  ];
  return `<h3>At a glance</h3><table class="snapshot">${cells
    .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table>`;
}

// What the engine retrieved and then left out. The counterpart to Brand
// Mentions, and the part a reader is most likely to act on.
function renderFunnelSection(model) {
  const f = model.funnel || {};
  const ob = f.omittedBrands || [];
  const om = f.omittedModels || [];
  if (!ob.length && !om.length) return "";
  const brandRows = ob
    .map((b) => {
      const models = (b.models || []).map((m) => escText(m.model)).join(", ");
      return `<li><strong>${escText(b.brand)}</strong> <span class="muted">— appeared in ${
        b.sourceIdxs.length
      } source${b.sourceIdxs.length === 1 ? "" : "s"}, never written into the answer</span>${
        models ? `<div class="snippet">Seen in snippets as: ${models}</div>` : ""
      }</li>`;
    })
    .join("");
  const modelRows = om
    .map(
      (m) =>
        `<li><strong>${escText(m.brand)}</strong> <span class="muted">— mentioned, but ${
          m.omittedModels.length
        } model${m.omittedModels.length === 1 ? "" : "s"} from the sources went unwritten</span><div class="snippet">${m.omittedModels
          .map((x) => escText(x.model))
          .join(", ")}</div></li>`
    )
    .join("");
  return `<h3>Search funnel — retrieved but not written</h3>${
    brandRows ? `<h4>Brands dropped entirely</h4><ul class="src-list">${brandRows}</ul>` : ""
  }${modelRows ? `<h4>Models skipped</h4><ul class="src-list">${modelRows}</ul>` : ""}`;
}

// The retrieval strategy read off the sub-queries: which sites the engine
// scoped to and whether they earned a citation, and what angles it researched.
function renderFanoutIntel(model) {
  const fa = model.fanoutAnalysis;
  if (!fa || !fa.count) return "";
  const parts = [];
  if (fa.scopedDomains && fa.scopedDomains.length) {
    parts.push(
      `<h4>Searches scoped to specific sites (site:)</h4><ul class="src-list">${fa.scopedDomains
        .map(
          (d) =>
            `<li>${d.cited ? "✓" : "○"} <strong>${escText(d.domain)}</strong>${
              d.count > 1 ? ` ×${d.count}` : ""
            } <span class="muted">— ${
              d.cited ? "searched and used" : "searched, nothing used"
            }</span></li>`
        )
        .join("")}</ul>`
    );
  } else {
    parts.push(
      `<p class="muted">No site:-scoped searches: the engine queried the open web rather than restricting to domains it already treats as authoritative.</p>`
    );
  }
  if (fa.intents && fa.intents.length) {
    parts.push(
      `<h4>What the engine researched</h4><p>${fa.intents
        .map((i) => `${escText(i.key)} ×${i.count}`)
        .join(" · ")}</p>`
    );
  }
  const b = fa.benchmark || {};
  parts.push(
    `<p class="muted">Breadth: ${esc(b.label || "—")}. Average ${esc(
      String(fa.avgWords || 0)
    )} words per query.</p>`
  );
  return parts.join("");
}

// Kept last and deliberately dry: this exists so a shared export can be
// diagnosed without also needing the raw payload.
function renderDiagnosticsSection(model) {
  const d = model.diagnostics;
  if (!d) return "";
  const ex = d.extraction || {};
  const rows = [
    ["Capture id", d.captureId],
    ["Platform", d.platform],
    ["Model", d.model || "—"],
    ["Schema version", d.schemaVersion == null ? "—" : String(d.schemaVersion)],
    ["Searched", d.searched ? "yes" : "no"],
    ["Turn use case", d.turnUseCase || "—"],
    ["Answer characters", String(d.answerChars)],
    ["Adapter version", ex.adapterVersion || "—"],
    ["Used fallback parser", ex.usedFallback ? "yes" : "no"],
  ];
  const notes = (ex.notes || []).length
    ? `<h4>Extraction notes</h4><ul class="src-list muted">${ex.notes
        .map((n) => `<li>${escText(n)}</li>`)
        .join("")}</ul>`
    : "";
  return `<h3>Diagnostics</h3><table class="snapshot">${rows
    .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v))}</td></tr>`)
    .join("")}</table>${notes}`;
}

function renderFanoutSection(model) {
  const { search, shopping, image } = model.fanout;
  if (!search.length && !shopping.length && !image.length) return "";
  const list = (label, arr) =>
    arr.length ? `<h4>${label}</h4><ul>${arr.map((q) => `<li>${escText(q.query)}</li>`).join("")}</ul>` : "";
  return `<h3>Fan-out queries</h3>${list("Search", search)}${list("Shopping", shopping)}${list("Image", image)}`;
}

function renderBrandsSection(model) {
  // The same list the Analyze card shows, through the same merge — a shared
  // report that disagreed with the screen it was exported from would be worse
  // than no report. Quotes are omitted here for the same reason they were
  // dropped on screen: passages are lifted verbatim, so a brand introduced
  // inside a markdown table arrived as a wall of rating cells, and two brands
  // named in one sentence produced the identical block twice.
  // Same vendor roots the Analyze card uses, so the exported list agrees with
  // the screen it came from and with the Entities section further down.
  const vendors = [
    ...(model.entities || []).filter((e) => e && e.text && /vendor|manufacturer|brand/i.test(e.category || "")).map((e) => e.text),
    ...(model.products || []).map((p) => String(p.name || "").trim().split(/\s+/)[0])
      .filter((w) => w && w.length > 1 && /^[A-Za-z][A-Za-z.&'-]*$/.test(w)),
  ];
  const brands = normalizeMentions(model.brandMentions, vendors);
  if (!brands.length) return "";
  let pos = 0;
  const rows = brands
    .map((b) => {
      const ord = b.count > 0 ? `#${++pos} ` : "";
      const badge = b.count > 0 ? `${b.count} mention${b.count === 1 ? "" : "s"}` : "Shown, not mentioned";
      const models = (b.skus || []).length
        ? `<div class="muted">Models: ${escText(b.skus.join(", "))}</div>` : "";
      return `<li><span class="ord">${esc(ord)}</span><strong>${escText(b.brand)}</strong> <span class="muted">— ${badge}</span>${models}</li>`;
    })
    .join("\n");
  // Explicitly scoped: this is every brand the engine named, ranked by where
  // each first appears — NOT the campaign's own "avg position" metric, which
  // ranks only the brands you're actually tracking against each other. The
  // same brand can legitimately read #4 here (fourth brand named overall)
  // and #1 on a Dashboard campaign card (first among just your tracked
  // competitors) — two different, both-correct questions, easy to conflate
  // without this line making the scope explicit.
  return `<h3>Brand mentions <span class="muted">(every brand mentioned, in order of first appearance)</span></h3><p class="muted small">Ranked against every brand the engine mentioned in this answer — not just the brands you track. See Campaign metrics for your rank among your own tracked competitors.</p><ul class="brand-list">${rows}</ul>`;
}

// A broken/expired external image degrades to just hiding the <img> (via
// onerror) rather than showing the browser's broken-image icon — the sized
// container keeps the layout stable either way.
function imgTag(url, alt) {
  if (!url) return "";
  return `<img class="thumb" src="${esc(hrefOf(url))}" alt="${escText(alt || "")}" loading="lazy" onerror="${EXPORT_IMG_HANDLER}">`;
}

function renderProductsSection(model) {
  if (!model.products.length) return "";
  const rows = model.products
    .map((p) => {
      const bits = [p.price, p.merchant, p.rating ? `${p.rating}★` : null].filter(Boolean).join(" · ");
      return `<li class="with-thumb">${imgTag(p.image, p.name)}<div><strong>${escText(p.name)}</strong>${
        bits ? `<div class="muted">${escText(bits)}</div>` : ""
      }</div></li>`;
    })
    .join("\n");
  return `<h3>Products shown</h3><ul class="thumb-list">${rows}</ul>`;
}

function renderImagesSection(model) {
  if (!model.images.length) return "";
  const items = model.images
    .map(
      (img) =>
        `<figure>${imgTag(img.url, img.title)}<figcaption>${escText(img.title || "")}${img.price ? ` — ${escText(img.price)}` : ""}</figcaption></figure>`
    )
    .join("\n");
  return `<h3>Images</h3><div class="img-grid">${items}</div>`;
}

function renderPlacesSection(model) {
  if (!model.places.length) return "";
  const rows = model.places
    .map((p) => {
      const bits = [p.category, p.rating ? `${p.rating}★${p.reviews ? ` (${p.reviews})` : ""}` : null, p.priceRange]
        .filter(Boolean)
        .join(" · ");
      return `<li><strong>${escText(p.name)}</strong>${bits ? ` <span class="muted">— ${escText(bits)}</span>` : ""}${
        p.address ? `<div class="snippet">${escText(p.address)}</div>` : ""
      }</li>`;
    })
    .join("\n");
  return `<h3>Local businesses shown</h3><ul>${rows}</ul>`;
}

function renderReasoningSection(model) {
  if (!model.reasoning) return "";
  return `<h3>Model reasoning trace</h3><p class="muted small">${escText(model.reasoning).replace(/\n/g, "<br>")}</p>`;
}

function renderOneConversation(model, { anchorId, showPrompt = true } = {}) {
  const flags = [];
  if (model.unresolvedCitations) {
    flags.push(
      `<p class="notice">Some citation markers in this answer couldn't be matched to a source — this capture predates citation-source linking. Re-run the prompt (or "↻ Reprocess all captures" in the About tab) to fix this for future exports.</p>`
    );
  }
  if (model.truncated) {
    flags.push(`<p class="notice">This answer was very long and is capped at ${ANSWER_TEXT_CAP.toLocaleString()} characters.</p>`);
  }

  return `
    <section class="conversation" id="${anchorId || `c-${model.captureId}`}">
      <header class="conv-header">
        <div class="conv-meta">${esc(model.model)} · ${esc(fmtDate(model.capturedAt))}${model.title ? ` · ${esc(model.title)}` : ""}</div>
        ${showPrompt ? `<h2 class="prompt">${esc(model.prompt)}</h2>` : ""}
      </header>
      ${flags.join("")}
      ${renderSnapshotSection(model)}
      <div class="answer">${model.bodyHtml}</div>
      ${renderBrandsSection(model)}
      ${renderFunnelSection(model)}
      ${renderFanoutSection(model)}
      ${renderFanoutIntel(model)}
      ${renderSourcesSection(model)}
      ${renderProductsSection(model)}
      ${renderImagesSection(model)}
      ${renderPlacesSection(model)}
      ${renderReasoningSection(model)}
      ${renderDiagnosticsSection(model)}
    </section>`;
}

const DOC_STYLE = `
  table.snapshot { border-collapse: collapse; margin: 6px 0 14px; font-size: 13px; }
  table.snapshot th { text-align: left; font-weight: 600; color: #475569; padding: 3px 14px 3px 0; white-space: nowrap; }
  table.snapshot td { padding: 3px 0; color: #0f172a; }
  .brand-list .ord { display: inline-block; min-width: 26px; color: #64748b; font-weight: 700; font-variant-numeric: tabular-nums; }

  /* Deliberately light-only, regardless of OS/browser dark mode. This
     document is meant to be printed, saved as PDF, or shared — a report that
     silently comes out with a near-black page background because the
     recipient's system is in dark mode is a bug, not a feature (and wastes
     ink if actually printed on paper). Earlier this followed
     prefers-color-scheme, which is exactly what produced the black-background
     PDFs/HTML exports. */
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Segoe UI", Inter, Roboto, sans-serif;
    line-height: 1.55; color: #1a1a1a; background: #fff; margin: 0;
    padding: 32px 24px 64px; max-width: 820px; margin-inline: auto;
  }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2.prompt { font-size: 19px; margin: 4px 0 12px; line-height: 1.35; }
  h3 { font-size: 15px; margin: 28px 0 10px; padding-top: 14px; border-top: 1px solid #e3e3e3; }
  h4 { font-size: 13px; margin: 14px 0 6px; color: #444; }
  .doc-header { margin-bottom: 28px; position: relative; }
  .doc-header .sub { color: #666; font-size: 13px; }
  .conversation { margin-bottom: 40px; }
  .conversation + .conversation { padding-top: 32px; border-top: 2px solid #ddd; }
  .conv-meta { font-size: 12px; color: #777; text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 6px; }
  .answer { font-size: 14.5px; }
  .answer p { margin: 0 0 12px; }
  /* Answer-internal markdown headings (###, ##...) need their own hierarchy —
     they used to fall through to the document's h3/h4 rules, which are sized
     for SECTION labels (15px/13px), smaller than the 14.5px body text they'd
     be introducing inside .answer. Inverted visual hierarchy read as
     "unstructured" in a real export. These override by specificity, not by
     shifting heading levels, so the section h3's border-top rule stays intact. */
  .answer h2, .answer h3, .answer h4, .answer h5, .answer h6 {
    border-top: none; padding-top: 0; margin: 18px 0 8px; color: inherit; line-height: 1.3;
  }
  .answer h2 { font-size: 19px; }
  .answer h3 { font-size: 17px; }
  .answer h4 { font-size: 15.5px; }
  .answer h5, .answer h6 { font-size: 14.5px; }
  .answer table { border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 13.5px; }
  .answer th, .answer td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; vertical-align: top; }
  .answer th { background: #f5f5f5; }
  .gu-card { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 14px; align-items: start; padding: 14px 0; break-inside: avoid; }
  .gu-card + .gu-card { border-top: 1px solid var(--line-soft, rgba(127,127,127,.22)); }
  .gu-pic { width: 96px; aspect-ratio: 3 / 4; border-radius: 12px; overflow: hidden; background: var(--bg-subtle, rgba(127,127,127,.12)); border: 1px solid var(--line-soft, rgba(127,127,127,.18)); }
  .gu-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .gu-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .gu-body p { margin: 0; }
  .gu-badge { align-self: flex-start; padding: 1px 8px; border-radius: 6px; font-size: 0.82em; font-weight: 500; background: var(--bg-subtle, rgba(127,127,127,.14)); }
  .gu-badge.tone-success { background: var(--green-bg, #e3f5e9); color: var(--green-fg, #17663a); }
  .gu-name { font-weight: 500; text-decoration: underline; text-decoration-color: var(--line-soft, rgba(127,127,127,.5)); text-underline-offset: 3px; }
  .gu-title.gu-lg { font-size: 1.15em; font-weight: 600; }
  .gu-title.gu-md { font-weight: 600; }
  .gu-text.gu-sm { font-size: 0.86em; }
  .gu-text.tone-secondary { color: var(--fg-secondary, #6b7280); }
  .gu-form { display: flex; flex-direction: column; gap: 6px; margin: 8px 0 12px; padding: 12px 14px; border: 1px solid var(--line-soft, rgba(127,127,127,.25)); border-radius: 14px; break-inside: avoid; }
  .gu-q { font-weight: 600; margin-top: 2px; }
  .gu-sep { height: 1px; margin: 6px 0; background: var(--line-soft, rgba(127,127,127,.2)); }
  .gu-opt { display: flex; align-items: center; gap: 10px; }
  .gu-radio, .gu-box { flex: 0 0 auto; width: 16px; height: 16px; border: 1.5px solid var(--fg-secondary, #9ca3af); border-radius: 50%; }
  .gu-box { border-radius: 4px; }
  .gu-opt.on .gu-radio { border: 5px solid var(--fg, #111); }
  .gu-opt.on .gu-box { background: var(--fg, #111); border-color: var(--fg, #111); }
  .gu-btn { margin-top: 8px; padding: 8px 14px; border-radius: 999px; text-align: center; font-weight: 600; background: var(--fg, #111); color: var(--bg, #fff); }
  .answer ul, .answer ol { margin: 0 0 12px; padding-left: 22px; }
  tr { break-inside: avoid; } /* don't split a table row across a page boundary */
  .fn a { text-decoration: none; color: #0b5fff; font-size: 0.75em; }
  ol.src-list, ul.src-list { list-style: none; padding-left: 0; font-size: 13.5px; }
  ol.src-list li, ul.src-list li { margin-bottom: 10px; padding-left: 4px; }
  .fn-num { color: #0b5fff; font-weight: 600; margin-right: 4px; }
  ul.brand-list { list-style: none; padding-left: 0; font-size: 13.5px; }
  ul.brand-list li { margin-bottom: 8px; }
  .snippet { color: #555; font-size: 12.5px; margin-top: 2px; }
  .muted { color: #777; }
  .small { font-size: 12.5px; }
  .notice { background: #fff8e1; border: 1px solid #f0d878; border-radius: 6px; padding: 8px 12px; font-size: 12.5px; color: #6b5900; margin: 10px 0; }
  .toc { margin-bottom: 32px; padding: 16px; background: #f7f7f7; border-radius: 8px; }
  .toc h3 { margin-top: 0; border-top: none; padding-top: 0; }
  .toc ol { padding-left: 20px; }
  .toc a { color: #0b5fff; text-decoration: none; }
  .print-bar { margin-bottom: 20px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .print-bar button {
    font: inherit; padding: 8px 16px; border-radius: 6px; border: 1px solid #ccc;
    background: #fff; cursor: pointer;
  }
  /* Thumbnails (Products) and full images (Images section). External URLs
     (images.openai.com / merchant CDNs) — a sized, bordered box keeps the
     layout stable even if one 404s (onerror hides the broken <img>). */
  ul.thumb-list { list-style: none; padding-left: 0; font-size: 13.5px; }
  ul.thumb-list li.with-thumb { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 10px; }
  .thumb { width: 56px; height: 56px; object-fit: contain; border: 1px solid #e3e3e3; border-radius: 6px; background: #fafafa; flex-shrink: 0; }
  .img-grid { display: flex; flex-wrap: wrap; gap: 12px; }
  .img-grid figure { margin: 0; width: 130px; }
  .img-grid img { width: 130px; height: 130px; object-fit: contain; border: 1px solid #e3e3e3; border-radius: 6px; background: #fafafa; }
  .img-grid figcaption { font-size: 11.5px; color: #666; margin-top: 4px; }
  /* Diagonal, low-opacity brand watermark. Fixed-position elements are one
     of the few things Chrome's print engine repeats on EVERY printed page
     (unlike normal document flow) — this is what makes it show on all 4
     pages of a multi-page PDF, not just the first. pointer-events:none keeps
     it from intercepting clicks/selection on the real content underneath. */
  .watermark {
    position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-32deg);
    font-size: 90px; font-weight: 700; color: #000; opacity: 0.045;
    pointer-events: none; z-index: 9999; white-space: nowrap; user-select: none;
  }
  @media print {
    .print-bar { display: none; }
    body { padding: 0; max-width: none; background: #fff !important; color: #1a1a1a !important; }
    .conversation + .conversation { break-before: page; border-top: none; padding-top: 0; }
  }
`;

/**
 * Builds a full, self-contained, styled HTML document string from 1+ export
 * models. `withPrintBar` adds a "Print / Save as PDF" button (used by
 * ui/export.html, not the direct .html download).
 */
/*
 * What the saved report may do when it is opened (0.84.1).
 *
 * The file opens from disk, outside the extension, so none of the
 * extension's own protections are around it, and it is made from text that
 * came off the web or out of a shared campaign. Until now it carried no
 * policy at all: in the 10 Nov 2026 audit an imported source address of
 * "javascript:alert(document.domain)" was a working link in it. Addresses
 * are now checked where they are written (hrefOf); this is the second lock.
 * Nothing loads but pictures, nothing is sent anywhere, and the only script
 * allowed is the two one-line handlers this file writes itself, each named
 * by its hash: the Print button and "hide a picture that didn't load".
 * A "javascript:" link is script too, and matches neither.
 */
export const EXPORT_PRINT_HANDLER = "window.print()";
export const EXPORT_IMG_HANDLER = "this.style.display='none'";
export const EXPORT_CSP = "default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; script-src 'unsafe-hashes' 'sha256-MguIPR6qNR8D3B+eAlK+bIRTZe8t3wkOY4B/56Me9FU=' 'sha256-pwQduWxX3Cm7lLbQmAos7n73RLP4QrsCDFejmsBdZ78='; base-uri 'none'; form-action 'none'";

export function renderStandaloneHtml(models, { docTitle, withPrintBar = false } = {}) {
  const single = models.length === 1;
  const title = docTitle || (single ? models[0].prompt : `${models.length} conversations`);

  const toc = !single
    ? `<nav class="toc"><h3>Contents</h3><ol>${models
        .map((m, i) => `<li><a href="#c-${m.captureId}">${esc(m.prompt)}</a> <span class="muted small">(${esc(m.model)}, ${esc(fmtDate(m.capturedAt))})</span></li>`)
        .join("")}</ol></nav>`
    : "";

  const printBar = withPrintBar
    ? `<div class="print-bar">
        <button id="printBtn" onclick="${EXPORT_PRINT_HANDLER}">🖨️ Print / Save as PDF</button>
        <span class="muted small">Tip: in the print dialog, uncheck "Headers and footers" for a clean PDF (Chrome adds its own page URL/date otherwise).</span>
      </div>`
    : "";

  // Single-conversation exports repeated the prompt (once as the page <h1>,
  // again inside the conversation section) — found in a real export. Fix:
  // for a single conversation, drop the top-level <h1> entirely (below) and
  // let the section heading — which has the fuller context, model/date/title
  // right next to it — be the ONE place the prompt appears. Bulk exports
  // keep both: the top <h1> is a generic label ("N conversations") and each
  // section still needs its own prompt to tell them apart.
  const body = models.map((m) => renderOneConversation(m, { showPrompt: true })).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${EXPORT_CSP}">
<title>${esc(title)}</title>
<style>${DOC_STYLE}</style>
</head>
<body>
<div class="watermark" aria-hidden="true">CitoSkeleton</div>
${printBar}
<header class="doc-header">
  ${single ? "" : `<h1>${esc(title)}</h1>`}
  <div class="sub">Exported from <strong>CitoSkeleton</strong> · ${esc(fmtDate(Date.now()))} · Made by Shwetank Ojha</div>
</header>
${toc}
${body}
</body>
</html>`;
}
