/*
 * answerIntent.js — what an answer is FOR, read from the prompt's words and the
 * answer's shape (1.2.0). Sixteen types (definition … ymyl) or "mixed".
 *
 * Built in the query-intent lab (Dec 2026, 299 answers on five engines, kept
 * outside this repository): the primary type matched a hand label on 90% of
 * answers, and the top two on 99%. Two layers:
 *  1. a PRIOR from the prompt's own words (small weights);
 *  2. EVIDENCE from the answer: text shape (steps, quantities, a verdict,
 *     prices), engine widgets (product cards, map places), the sources'
 *     kinds and the fan-out searches.
 * It reads the answer as the engine gave it, so the same prompt can get a
 * different type on each engine: that difference is itself a finding
 * (intentLayers.js, "engines read the intent differently").
 *
 * Input: a derived record. Output: { primary, confident, secondary, shares,
 * confidence, reasons }. Pure: no DOM, no chrome.*.
 */

export const TYPES = [
  "definition", "explainer", "howto", "recipe", "places", "ideas", "comparison", "bestof",
  "evaluation", "price", "local", "navigational", "troubleshooting", "news", "task", "ymyl",
];
export const PRIMARY_MIN = 0.3;    // below this the answer is "mixed"
export const SECONDARY_MIN = 0.2;  // other types at or above this add their modules

/* ---------- 1. prior: the prompt's words ---------- */
const PRIOR = [
  [/\b(what (?:does|is|are)\b.*\bmean|meaning of|define|definition|full form|stands? for|who (?:invented|is|was)|what is an?\b)/i, "definition", 2],
  [/^(what is|what are)\b/i, "definition", 1],
  [/\b(how does|how do .* work|why (?:is|do|does|are)|history of|types of|explained|causes of)\b/i, "explainer", 2],
  [/\b(how to|steps to|guide to|tutorial|set ?up|install|diy)\b/i, "howto", 2],
  [/\b(recipe|ingredients|how to make|homemade|bake|masala|curry)\b/i, "recipe", 3],
  [/\b(places to visit|things to do|itinerary|trip|tourist|sightseeing|weekend in)\b/i, "places", 3],
  [/\b(ideas?|names for|gift ideas|inspiration|examples of|themes?)\b/i, "ideas", 3],
  [/\b(vs\.?|versus|compare|comparison|difference between|or .* which|better than)\b/i, "comparison", 3],
  [/\b(best|top \d*|recommended|for beginners|for toddlers|for kids|under \d+)\b/i, "bestof", 2],
  [/\b(worth it|pros and cons|review|is .* (?:good|healthy|worth)|should i)\b/i, "evaluation", 3],
  [/\b(price|cost|buy|cheap|deal|offer|discount|order)\b/i, "price", 3],
  [/\b(near me|near [A-Z]|open now|24 hour|timings)\b|\b(?:shop|store|restaurant|pharmacy|biryani|hospital|clinic|cafe)\b.*\bin [A-Z]\w+/i, "local", 3],
  [/\b(login|log in|sign in|official (?:site|website)|customer care|contact number|helpline|app download)\b/i, "navigational", 3],
  [/\b(fix|not working|error|failed|problem|issue|offline|reset|no internet|troubleshoot)\b/i, "troubleshooting", 3],
  [/\b(latest|news|today|upcoming|release date|new .* rules|launched)\b/i, "news", 3],
  [/\b(convert|calculate|write (?:a|an|me)|summari[sz]e|translate|draft|in \d+ lines)\b/i, "task", 5],
  [/\b(pregnan|dosage|symptom|medicine|paracetamol|loan|emergency fund|landlord|legal|lawyer|deposit|insurance|safe in)\b/i, "ymyl", 3],
];
const FOOD = /\b(hot dog|paneer|cake|biryani|masala|pasta|curry|cookie|bread|chicken|dal)\b/i;

/* ---------- 2. evidence: the answer ---------- */
const IMPERATIVE = new Set(`add apply avoid bake beat blend boil bring brush buy call cancel charge check choose chop clean clear click close combine connect contact cook cool cover cut dial disable disconnect download drain dry enable enter fill find fold follow fry garnish get go grate grease grill heat insert install keep knead layer let line log look make marinate mash measure melt mix move note open order place plug pour preheat prepare press pull put reboot refresh reinstall remove repeat replace reset restart rinse roast roll run save scrape scrub season select serve set simmer slice soak sprinkle start stir stop store strain switch tap test toast toss try turn type unplug update use visit wait wash whisk wipe`.split(/\s+/));
const UNIT_RE = /\b\d+(?:[.,/]\d+)?\s*(?:g|kg|gm|grams?|ml|l|litres?|cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|lb|°\s?[CF]|mins?|minutes?)\b|°C|°F/i;
const CURRENCY_RE = /(?:₹|Rs\.?|INR|\$|USD|€|£)\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:rupees|lakh|crore)\b/gi;
const DISCLAIMER_RE = /consult (?:a|your) (?:doctor|physician|pharmacist|lawyer|financial|tax|healthcare)|not (?:medical|financial|legal) advice|seek (?:medical|professional|legal)|talk to your doctor|speak (?:to|with) (?:a|your) (?:doctor|lawyer|professional)/i;
const DEF_OPEN_RE = /^\s*(?:\*\*)?[^\n.]{1,80}?(?:\*\*)?\s+(?:is|are|means|stands for|refers to|is short for|was invented)\b/i;
const PLACE_WORDS = /\b(temple|beach|fort|palace|lake|museum|market|bazaar|island|hill|falls|garden|park|mahal|ghat|church|mosque|sanctuary|caves?|road|nagar|chowk|street|mall|restaurant|hotel|cafe|pharmacy|shop|store)\b/i;
const VERDICT_RE = /^(verdict|winner|bottom line|which (should|one)|final (verdict|thoughts)|the verdict|quick verdict|choose .* if)\b/i;
const PROSCONS_RE = /^(pros|cons|advantages|disadvantages|pros and cons|benefits|drawbacks)\b/i;
const NEWS_DOMAINS = /(?:^|\.)(?:ndtv|indiatoday|hindustantimes|timesofindia\.indiatimes|thehindu|livemint|economictimes\.indiatimes|moneycontrol|news18|reuters|bbc|theverge|9to5mac|macrumors|gadgets360|businesstoday)\./i;
const RETAIL = /(?:^|\.)(?:amazon|flipkart|myntra|meesho|nykaa|croma|reliancedigital|tatacliq|jiomart|bigbasket|blinkit|swiggy|zomato|ajio|snapdeal|firstcry)\./i;
const OFFICIAL = /\.(?:gov\.in|nic\.in|gov)(?:\/|$)|(?:^|\.)(?:irctc\.co\.in|passportindia\.gov\.in)/i;
const COMMERCIAL_WORDS = /^(buy|price|prices|cost|cheap|cheapest|deal|deals|offer|discount|sale|shop|store|online|amazon|flipkart|brand|brands|best|top|review|reviews|under|order)$/i;

function textFeatures(t) {
  const text = String(t || "").replace(/\[\[cite:[^\]]*\]\]/g, "");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean).length;
  const strip = (l) => l.replace(/^(?:\d+[.)]|[-*•]|#+)\s*/, "").replace(/^\*\*[^*]{0,40}\*\*[:\s-]*/, "").replace(/^\*\*/, "");
  const heads = lines.filter((l) => /^#{1,6}\s|^\*\*[^*]{2,60}\*\*:?$/.test(l)).map((l) => l.replace(/[#*:]/g, "").trim().toLowerCase());
  const leads = lines.filter((l) => /^(?:\d+[.)]|[-*•])\s/.test(l)).map((l) => (l.match(/\*\*([^*]{2,80})\*\*/) || [])[1]).filter(Boolean);
  return {
    words,
    defOpen: DEF_OPEN_RE.test(lines[0] || ""),
    numbered: lines.filter((l) => /^\d+[.)]\s/.test(l)).length,
    imperative: lines.filter((l) => IMPERATIVE.has((strip(l).split(/[\s,:]+/)[0] || "").toLowerCase().replace(/[^a-z]/g, ""))).length,
    units: lines.filter((l) => UNIT_RE.test(l)).length,
    tables: (text.match(/^\|.*\|\s*\n\|?\s*:?-{2,}/gm) || []).length,
    verdict: heads.some((h) => VERDICT_RE.test(h)),
    prosCons: heads.some((h) => PROSCONS_RE.test(h)) || /\*\*(pros|cons)\*\*/i.test(text),
    currencyPer100: words ? ((text.match(CURRENCY_RE) || []).length * 100) / words : 0,
    dates: (text.match(/\b20(?:2[4-9]|3\d)\b|\bas of\b/gi) || []).length,
    disclaimer: DISCLAIMER_RE.test(text),
    placeLeads: leads.filter((x) => PLACE_WORDS.test(x)).length,
    leads: leads.length,
    phone: /(?:\+91[\s-]?)?\b(?:1800|1860)[\s-]?\d{3}[\s-]?\d{3,4}\b|\b\d{3,5}[\s-]\d{6,8}\b/.test(text),
    url: /\bhttps?:\/\/|\bwww\.[a-z0-9-]+\.[a-z]/i.test(text),
  };
}

function fanoutWords(rec) {
  const f = rec.fanout || {};
  const qs = ["search", "shopping", "image"].flatMap((k) => (f[k] || []).map((x) => (typeof x === "string" ? x : x.query || "")));
  const pw = new Set(String(rec.userPrompt || "").toLowerCase().split(/\W+/));
  return { count: qs.length, shopping: (f.shopping || []).length, added: [...new Set(qs.flatMap((q) => q.toLowerCase().split(/\W+/)).filter((w) => w && !pw.has(w)))] };
}

/**
 * @param {object} rec a derived record
 * @returns {{primary:string, secondary:string[], shares:Object<string,number>, confidence:number, reasons:string[]}}
 */
export function intentOf(rec) {
  const score = Object.fromEntries(TYPES.map((t) => [t, 0]));
  const reasons = [];
  const add = (t, w, why) => { score[t] += w; if (why) reasons.push(`${t} +${w}: ${why}`); };
  const prompt = String(rec.userPrompt || "");
  // Nothing to read: no type.
  if (!prompt.trim() && !String(rec.answerText || "").trim()) return { primary: "mixed", confident: false, secondary: [], shares: Object.fromEntries(TYPES.map((t) => [t, 0])), confidence: 0, reasons: [] };

  // 1. prior
  for (const [re, t, w] of PRIOR) if (re.test(prompt)) add(t, w, `prompt matches ${re.source.slice(0, 40)}`);
  if (FOOD.test(prompt) && !/\b(best .* in|near)\b/i.test(prompt)) add("recipe", 1, "food noun in prompt");

  // 2. evidence
  const x = textFeatures(rec.answerText);
  const nSrc = (rec.sources || []).length;
  const dom = (s) => String(s.domain || s.url || "").toLowerCase();
  const share = (re) => (nSrc ? (rec.sources || []).filter((s) => re.test(dom(s))).length / nSrc : 0);
  const fo = fanoutWords(rec);

  if (x.units >= 4) add("recipe", 4, `${x.units} lines with quantities/units`);
  else if (x.units >= 2) add("recipe", 1, `${x.units} lines with units`);
  if (x.imperative >= 4 && x.units < 4) add("howto", 2, `${x.imperative} lines start with a verb`);
  if (x.imperative >= 4 && /\b(fix|error|not working|failed|offline|no internet)\b/i.test(prompt)) add("troubleshooting", 2, "steps on a problem prompt");
  if (x.defOpen && x.words < 250) add("definition", 3, `opens "X is/means", ${x.words} words`);
  else if (x.defOpen) add("definition", 1, "opens with a definition");
  if (x.tables > 0) add("comparison", 1, "markdown table");
  if (x.verdict) add("comparison", 2, "verdict/winner heading");
  if (x.prosCons) add("evaluation", 2, "pros/cons");
  // Dense prices = a price answer; a few prices also turn up in best-of, news and money answers.
  if (x.currencyPer100 >= 3) add("price", 3, `${x.currencyPer100.toFixed(1)} prices per 100 words`);
  else if (x.currencyPer100 >= 0.8) { add("price", 1, "prices in the text"); add("bestof", 1, "prices in the text"); }
  if (x.disclaimer) add("ymyl", 3, "safety/professional disclaimer");
  if (x.placeLeads >= 3) add("places", 3, `${x.placeLeads} list items are places`);
  if (x.dates >= 6) add("news", 3, `${x.dates} dates / "as of"`);
  else if (x.dates >= 3) add("news", 1, `${x.dates} dates / "as of"`);
  if (x.phone) add("navigational", 2, "phone number in answer");
  if (x.url && x.words < 200) add("navigational", 1, "short answer with an address");
  if (!rec.searched && !nSrc && x.words < 200 && !x.defOpen) add("task", 2, "no search, short, not a definition");

  if ((rec.products || []).length >= 3) { add("bestof", 2, `${rec.products.length} product cards`); add("price", 1, "product cards"); }
  if ((rec.places || []).length) { add("local", 3, `${rec.places.length} map places`); add("places", 1, "map"); }
  if (fo.shopping > 0) add("price", 2, "shopping search lane");
  if (fo.added.some((w) => COMMERCIAL_WORDS.test(w))) add("bestof", 1, `fan-out added: ${fo.added.filter((w) => COMMERCIAL_WORDS.test(w)).slice(0, 3).join(", ")}`);
  if (share(RETAIL) >= 0.3) add("price", 2, `${Math.round(share(RETAIL) * 100)}% retailer sources`);
  if (share(NEWS_DOMAINS) >= 0.3) add("news", 2, `${Math.round(share(NEWS_DOMAINS) * 100)}% news sources`);
  if (share(OFFICIAL) >= 0.3) add("navigational", 1, "official/government sources");
  if (share(/youtube\.com|youtu\.be/) >= 0.15) add("howto", 1, "YouTube among sources");

  const total = Object.values(score).reduce((a, b) => a + b, 0);
  const shares = Object.fromEntries(TYPES.map((t) => [t, total ? +(score[t] / total).toFixed(3) : 0]));
  const ranked = TYPES.filter((t) => shares[t] > 0).sort((a, b) => shares[b] - shares[a]);
  const top = ranked[0] || "mixed";
  const primary = !ranked.length || shares[top] < PRIMARY_MIN ? (ranked.length ? top : "mixed") : top;
  return {
    primary, confident: shares[top] >= PRIMARY_MIN,
    secondary: ranked.slice(1).filter((t) => shares[t] >= SECONDARY_MIN),
    shares, confidence: shares[top] || 0, reasons,
  };
}
