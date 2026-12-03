/*
 * Tests for the GEO tracking metrics engine (src/lib/geo.js).
 * Run: node test/geo.test.mjs
 *
 * The Visibility and Share-of-Voice cases below reproduce the worked examples
 * published in Peec.ai's own docs, so the numbers this tool reports are
 * verifiably the same calculation and not a lookalike.
 */
import {
  makeProfile, makeTrackedPrompt, makeGeoRun,
  computeMetrics, computeSeries, brandPresence, trackedBrandsOf,
  isTracked, partitionRecords, selectTracked,
  normName, domainOfUrl, domainMatches, bucketKey, runDue, runVolume,
  allTags, availableEngines, ENGINES, MAX_PROFILES,
  hasSignal, turnAnswered, usageLimitOf, countCompletedForRun, latestAnswers,
} from "../src/lib/geo.js";
import { adapt as adaptChatGpt } from "../src/adapters/chatgpt.js";
import { makeRecord } from "../src/schema.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
let failures = 0;
function check(label, cond, detail = "") {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}  ${detail}`); }
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// Minimal record factory — only the fields the metrics engine reads.
function rec({ answerText = "", brands = [], sources = [], geo = null, at = Date.now(), platform = "chatgpt" } = {}) {
  return {
    captureId: Math.random().toString(36).slice(2),
    platform,
    capturedAt: at,
    answerText,
    brandMentions: brands,
    sources,
    geo,
  };
}
const G = (extra = {}) => ({ profileId: "p1", runId: "r1", promptId: "q1", tags: [], ...extra });

/* ---------------- tags: any or all (0.67.0) ---------------- */
console.log("a group of tags: prompts with any of them, or all of them");
{
  const t = (id, tags) => ({ ...rec({ geo: G({ promptId: id, tags }), at: 1 }), answerChars: 100 });
  const recs = [t("a", ["buying"]), t("b", ["buying", "tv"]), t("c", ["tv"]), t("d", ["watches"])];
  const ids = (o) => selectTracked(recs, { profileId: "p1", tags: ["buying", "tv"], ...o }).map((r) => r.geo.promptId).sort().join(",");
  check("any of them, by default", ids({}) === "a,b,c", ids({}));
  check("all of them, when asked", ids({ tagMode: "all" }) === "b", ids({ tagMode: "all" }));
  check("one tag is the same either way", selectTracked(recs, { profileId: "p1", tags: ["tv"], tagMode: "all" }).length === 2);
}

/* ---------------- one capture per prompt ---------------- */
console.log("one capture per prompt, per engine, per run");
{
  const src = (n) => Array.from({ length: n }, (_, i) => ({ url: `https://s${i}.example/` }));
  const a = { ...rec({ geo: G(), sources: src(1), at: 1 }), answerChars: 900 };
  const b = { ...rec({ geo: G(), sources: src(3), at: 2 }), answerChars: 400 };
  const c = { ...rec({ geo: G(), sources: src(3), at: 3 }), answerChars: 800 };
  const other = { ...rec({ geo: G({ promptId: "q2" }), at: 4 }), answerChars: 10 };
  const gem = { ...rec({ geo: G(), platform: "gemini", at: 5 }), answerChars: 10 };
  const run2 = { ...rec({ geo: G({ runId: "r2" }), at: 6 }), answerChars: 10 };
  const old = { ...rec({ geo: { profileId: "p1" }, at: 7 }), answerChars: 10 };
  const picked = selectTracked([a, b, c, other, gem, run2, old], { profileId: "p1" });
  const same = picked.filter((r) => r.platform === "chatgpt" && r.geo.runId === "r1" && r.geo.promptId === "q1");
  check("three captures of one prompt count once", same.length === 1, same.length);
  check("the kept one has the most sources, then the longest answer", same[0] === c, same[0] && same[0].capturedAt);
  check("another prompt, engine or run is its own capture", picked.includes(other) && picked.includes(gem) && picked.includes(run2));
  check("a capture with no run or prompt is kept as it is", picked.includes(old));
  check("allCaptures keeps every copy, for diagnostics",
    selectTracked([a, b, c], { profileId: "p1", allCaptures: true }).length === 3);
  const m = computeMetrics(picked, { brand: { name: "Acme" }, competitors: [] });
  check("metrics count the prompt once", m.totalResponses === picked.length && picked.length === 5, `${m.totalResponses}/${picked.length}`);
}

/* ---------------- normalisation ---------------- */
console.log("normalisation helpers");
{
  check("normName folds case/punctuation", normName("Angel One!") === normName("angel-one"));
  check("normName collapses spacing", normName("  Zerodha  ") === "zerodha");
  check("domainOfUrl strips protocol + www", domainOfUrl("https://www.Zerodha.com/charges") === "zerodha.com");
  check("domainOfUrl accepts a bare host", domainOfUrl("groww.in") === "groww.in");
  check("domainOfUrl survives junk", domainOfUrl("::::") === "" || typeof domainOfUrl("::::") === "string");
  check("domainMatches exact", domainMatches("zerodha.com", "zerodha.com"));
  check("domainMatches subdomain", domainMatches("support.zerodha.com", "zerodha.com"));
  // The bug a naive endsWith() check would introduce:
  check("domainMatches rejects a lookalike suffix", !domainMatches("notzerodha.com", "zerodha.com"));
  check("domainMatches rejects unrelated", !domainMatches("groww.in", "zerodha.com"));
}

/* ---------------- engine registry ---------------- */
console.log("\nengine registry reflects what can actually run");
{
  const avail = availableEngines().map((e) => e.id);
  // Claude tracking was removed entirely (manifest host permission, content
  // scripts, and adapter all gone) rather than gated — it is not in ENGINES
  // at all, not even as a disabled/"coming soon" entry.
  check("chatgpt, gemini, perplexity and grok are all available",
    ["chatgpt", "gemini", "perplexity", "grok"].every((id) => avail.includes(id)),
    avail.join(",")
  );
  check("claude is not registered at all", !ENGINES.some((e) => e.id === "claude"));
  check("all 6 registered engines are available (AI Mode 1.0.5, AI Overviews 1.0.8)",
    ENGINES.filter((e) => e.available).length === 6 && ENGINES.length === 6);
  // AI Overviews is off until a campaign ticks it (owner's decision, 1.0.8).
  check("a new campaign starts with AI Overviews and AI Mode (1.0.8)", makeProfile({ name: "x", ownBrand: "Acme" }).engines.includes("aio") && makeProfile({ name: "x", ownBrand: "Acme" }).engines.includes("aimode"));
  check("…and keeps it when ticked", makeProfile({ name: "x", ownBrand: "Acme", engines: ["aio", "chatgpt"] }).engines.includes("aio"));
  // A profile requesting an engine that isn't registered must have it
  // silently dropped, not silently kept — this is the save-time backstop
  // for a value that reached makeProfile some other way (a hand-built
  // message, a profile object carried over from an older build that still
  // had claude in it).
  const saved = makeProfile({ engines: ["chatgpt", "perplexity", "claude", "grok"] });
  check("an unregistered engine (claude) has it dropped on save",
    !saved.engines.includes("claude"), saved.engines.join(","));
  check("the other three requested engines all survive",
    ["chatgpt", "perplexity", "grok"].every((id) => saved.engines.includes(id)));
}

/* ---------------- isolation ---------------- */
console.log("\nisolation: tracking data and ad-hoc browsing data never mix");
{
  const tracked = rec({ geo: G() });
  const adhoc = rec({ geo: null });
  check("isTracked distinguishes the two", isTracked(tracked) && !isTracked(adhoc));
  const { tracked: t, adhoc: a } = partitionRecords([tracked, adhoc, adhoc]);
  check("partitionRecords splits correctly", t.length === 1 && a.length === 2);

  const mixed = [
    rec({ geo: G({ profileId: "p1" }) }),
    rec({ geo: G({ profileId: "p2" }) }),
    rec({ geo: null }),
  ];
  check("selectTracked scopes to one profile", selectTracked(mixed, { profileId: "p1" }).length === 1);
  check("selectTracked never returns ad-hoc records",
    selectTracked(mixed, {}).every(isTracked));

  const tagged = [
    // Tags belong to tracked prompts, so differently tagged records are
    // different prompts.
    rec({ geo: G({ promptId: "q-brand", tags: ["brand", "top-funnel"] }) }),
    rec({ geo: G({ promptId: "q-comp", tags: ["competitor"] }) }),
    rec({ geo: G({ promptId: "q-none", tags: [] }) }),
  ];
  check("selectTracked filters by tag", selectTracked(tagged, { tags: ["competitor"] }).length === 1);
  check("selectTracked matches ANY supplied tag",
    selectTracked(tagged, { tags: ["brand", "competitor"] }).length === 2);
  check("selectTracked filters by engine",
    selectTracked([rec({ geo: G(), platform: "chatgpt" }), rec({ geo: G(), platform: "gemini" })],
      { engines: ["gemini"] }).length === 1);
  check("selectTracked filters by time window",
    selectTracked([rec({ geo: G(), at: 1000 }), rec({ geo: G(), at: 9000 })],
      { since: 5000 }).length === 1);
}

/* ---------------- Visibility (Peec's published worked example) ---------------- */
console.log("\nVisibility — reproduces Peec's worked example (45 of 100 = 45%)");
{
  const profile = makeProfile({ brand: { name: "Acme", url: "acme.com" } });
  const records = [];
  for (let i = 0; i < 45; i++) records.push(rec({ answerText: "Acme is good", brands: [{ brand: "Acme", count: 1 }] }));
  for (let i = 0; i < 55; i++) records.push(rec({ answerText: "no brand here", brands: [] }));
  const m = computeMetrics(records, profile);
  check("total responses counted", m.totalResponses === 100, m.totalResponses);
  check("visibility = 45%", near(m.own.visibility, 45), m.own.visibility);
  check("responsesPresent = 45", m.own.responsesPresent === 45, m.own.responsesPresent);
}

/* ---------------- Share of Voice (Peec's published worked example) ---------------- */
console.log("\nShare of Voice — reproduces Peec's worked example (4 vs 12 = 25%)");
{
  const profile = makeProfile({
    brand: { name: "Acme", url: "acme.com" },
    competitors: [{ name: "Rival", url: "rival.com" }],
  });
  const records = [
    rec({ answerText: "Acme and Rival", brands: [{ brand: "Acme", count: 4 }, { brand: "Rival", count: 12 }] }),
  ];
  const m = computeMetrics(records, profile);
  check("mention pool = 16", m.mentionPool === 16, m.mentionPool);
  check("own SoV = 25%", near(m.own.shareOfVoice, 25), m.own.shareOfVoice);
  const rival = m.brands.find((b) => b.name === "Rival");
  check("competitor SoV = 75%", near(rival.shareOfVoice, 75), rival.shareOfVoice);
  check("SoV across all tracked brands sums to 100%",
    near(m.brands.reduce((n, b) => n + b.shareOfVoice, 0), 100, 1e-6));
  // The distinction Peec's docs make explicit — both brands appear in the one
  // response, so both are 100% visible even though SoV splits 25/75.
  check("visibility and SoV are genuinely different metrics",
    near(m.own.visibility, 100) && near(m.own.shareOfVoice, 25));
}

/* ---------------- Visibility counts carousel-only appearances ---------------- */
console.log("\nVisibility counts a shown-but-not-named brand; SoV does not");
{
  const profile = makeProfile({ brand: { name: "Noise", url: "gonoise.com" } });
  // count:0 is this project's "shown in a product carousel, never written in
  // the prose" case — a real appearance the user saw, worth 0 mentions.
  const records = [rec({ answerText: "some answer", brands: [{ brand: "Noise", count: 0 }] })];
  const m = computeMetrics(records, profile);
  check("counts toward visibility", near(m.own.visibility, 100), m.own.visibility);
  check("contributes nothing to the mention pool", m.mentionPool === 0, m.mentionPool);
  check("no position (never appears in the prose)", m.own.avgPosition === null, m.own.avgPosition);
}

/* ---------------- Position ---------------- */
console.log("\nPosition — average rank among tracked brands, over responses where it appears");
{
  const profile = makeProfile({
    brand: { name: "Beta", url: "beta.com" },
    competitors: [{ name: "Alpha", url: "alpha.com" }],
  });
  const records = [
    rec({ answerText: "Alpha first, then Beta.", brands: [{ brand: "Alpha", count: 1 }, { brand: "Beta", count: 1 }] }),
    rec({ answerText: "Beta leads, Alpha follows.", brands: [{ brand: "Alpha", count: 1 }, { brand: "Beta", count: 1 }] }),
  ];
  const m = computeMetrics(records, profile);
  check("own avg position = 1.5 (2nd then 1st)", near(m.own.avgPosition, 1.5), m.own.avgPosition);
  const alpha = m.brands.find((b) => b.name === "Alpha");
  check("competitor avg position = 1.5 (1st then 2nd)", near(alpha.avgPosition, 1.5), alpha.avgPosition);

  // Peec states position averages only over responses where the brand appears.
  const sparse = [
    rec({ answerText: "Beta only.", brands: [{ brand: "Beta", count: 1 }] }),
    rec({ answerText: "nothing relevant", brands: [] }),
  ];
  const m2 = computeMetrics(sparse, profile);
  check("absent responses are excluded, not scored as a penalty rank",
    near(m2.own.avgPosition, 1), m2.own.avgPosition);
  check("but they still drag visibility down to 50%", near(m2.own.visibility, 50), m2.own.visibility);
}

/* ---------------- Citations + Source Visibility ---------------- */
console.log("\nCitations and Source Visibility key off the brand's own domain");
{
  const profile = makeProfile({ brand: { name: "Zerodha", url: "https://zerodha.com" } });
  const records = [
    rec({ answerText: "Zerodha charges…", brands: [{ brand: "Zerodha", count: 1 }],
      sources: [{ domain: "zerodha.com", outcome: "cited" }] }),
    rec({ answerText: "Zerodha again…", brands: [{ brand: "Zerodha", count: 1 }],
      sources: [{ domain: "support.zerodha.com", outcome: "fetched" }] }),
    rec({ answerText: "Zerodha thrice…", brands: [{ brand: "Zerodha", count: 1 }],
      sources: [{ domain: "groww.in", outcome: "cited" }] }),
  ];
  const m = computeMetrics(records, profile);
  check("citations count only CITED own-domain sources", m.own.citations === 1, m.own.citations);
  check("source visibility counts cited OR fetched own-domain", near(m.own.sourceVisibility, (2 / 3) * 100), m.own.sourceVisibility);
  check("a competitor's domain never counts as ours", m.own.sourceResponses === 2, m.own.sourceResponses);
}

/* ---------------- empty / degenerate input ---------------- */
console.log("\ndegenerate input never divides by zero or throws");
{
  const profile = makeProfile({ brand: { name: "Acme", url: "acme.com" } });
  const m = computeMetrics([], profile);
  check("no responses → 0 visibility, not NaN", m.own.visibility === 0 && !Number.isNaN(m.own.visibility));
  check("no responses → 0 SoV, not NaN", m.own.shareOfVoice === 0 && !Number.isNaN(m.own.shareOfVoice));
  check("no responses → null position", m.own.avgPosition === null);
  const noBrand = computeMetrics([rec({})], makeProfile({}));
  check("a profile with no brand set doesn't throw", noBrand.brands.length === 0 && noBrand.own === null);
}

/* ---------------- sentiment is deliberately absent ---------------- */
console.log("\nsentiment is reported as unmeasured rather than fabricated");
{
  const m = computeMetrics([rec({})], makeProfile({ brand: { name: "Acme", url: "acme.com" } }));
  check("sentiment is null, not a made-up number", m.sentiment === null);
}

/* ---------------- trend series ---------------- */
console.log("\ntrend series buckets by day");
{
  const profile = makeProfile({ brand: { name: "Acme", url: "acme.com" } });
  const day1 = Date.UTC(2026, 0, 1, 10);
  const day2 = Date.UTC(2026, 0, 2, 10);
  const records = [
    rec({ at: day1, answerText: "Acme", brands: [{ brand: "Acme", count: 1 }] }),
    rec({ at: day1, answerText: "nope", brands: [] }),
    rec({ at: day2, answerText: "Acme", brands: [{ brand: "Acme", count: 1 }] }),
  ];
  const s = computeSeries(records, profile, "day");
  check("two day buckets", s.length === 2, s.length);
  check("buckets are chronological", s[0].key < s[1].key, s.map((x) => x.key).join(","));
  check("day 1 visibility 50%", near(s[0].own.visibility, 50), s[0].own.visibility);
  check("day 2 visibility 100%", near(s[1].own.visibility, 100), s[1].own.visibility);
  check("bucketKey is stable for the same day", bucketKey(day1) === bucketKey(day1 + 3600000));
}

/* ---------------- run cadence + volume ---------------- */
console.log("\nrun cadence and volume disclosure");
{
  check("a never-run profile is due", runDue(makeProfile({}), Date.now()));
  const now = Date.UTC(2026, 0, 2, 10);
  check("a profile run today is not due", !runDue(makeProfile({ lastRunAt: Date.UTC(2026, 0, 2, 1) }), now));
  check("a profile last run yesterday is due", runDue(makeProfile({ lastRunAt: Date.UTC(2026, 0, 1, 23) }), now));

  const prompts = [
    makeTrackedPrompt({ text: "a" }), makeTrackedPrompt({ text: "b" }),
    makeTrackedPrompt({ text: "c", active: false }),
  ];
  const v = runVolume(prompts, ["chatgpt", "gemini"]);
  check("volume counts only active prompts", v.prompts === 2, v.prompts);
  check("volume multiplies prompts × engines", v.submissions === 4, v.submissions);
}

/* ---------------- prompts + tags ---------------- */
console.log("\ntracked prompts and tags");
{
  const p = makeTrackedPrompt({ text: "  best broker  ", tags: ["Brand", "Brand", " money "] });
  check("prompt text is trimmed", p.text === "best broker", JSON.stringify(p.text));
  check("tags are de-duplicated and trimmed", p.tags.length === 2 && p.tags.includes("money"), JSON.stringify(p.tags));
  check("prompts default to active", p.active === true);
  check("allTags collects across prompts",
    allTags([makeTrackedPrompt({ tags: ["b"] }), makeTrackedPrompt({ tags: ["a", "b"] })]).join(",") === "a,b");
}

/* ---------------- profile guards ---------------- */
console.log("\nprofile shape");
{
  check("MAX_PROFILES is 3", MAX_PROFILES === 3);
  const pr = makeProfile({ competitors: [{ name: "A", url: "a.com" }, { name: "" }, null] });
  check("competitors without a name are dropped", pr.competitors.length === 1);
  check("profiles start unlocked", makeProfile({}).locked === false);
  check("a run records what it expected to do", makeGeoRun({ expected: 40 }).expected === 40);
  check("trackedBrandsOf puts the own brand first",
    trackedBrandsOf(makeProfile({ brand: { name: "Me" }, competitors: [{ name: "Them" }] }))[0].isOwn === true);
}

/* ---------------- against a REAL captured record ---------------- */
console.log("\nreal capture: metrics run end-to-end on actual adapter output");
{
  const txt = readFileSync(join(FIX, "chatgpt-finance-trading.txt"), "utf8");
  const lines = txt.split(/\r?\n/);
  const reqBody = (lines.find((l) => l.startsWith("# reqBody:")) || "").replace("# reqBody: ", "") || "{}";
  const raw = lines.filter((l) => !l.startsWith("# ")).join("\n");
  const real = await adaptChatGpt({ captureId: "fin", raw, reqBody, capturedAt: Date.now() }, {});
  real.geo = G();

  const profile = makeProfile({
    brand: { name: "Zerodha", url: "zerodha.com" },
    competitors: [{ name: "Groww", url: "groww.in" }, { name: "Upstox", url: "upstox.com" }],
  });
  const m = computeMetrics([real], profile);
  check("own brand detected in a real answer", m.own.responsesPresent === 1, JSON.stringify(m.own));
  check("real mention count is non-zero", m.own.mentions > 0, m.own.mentions);
  check("real capture yields a position", m.own.avgPosition !== null, m.own.avgPosition);
  check("own domain citation detected from real sources", m.own.citations >= 1, m.own.citations);
  check("competitors also measured", m.brands.length === 3, m.brands.length);
  check("SoV still totals 100% on real data",
    near(m.brands.reduce((n, b) => n + b.shareOfVoice, 0), 100, 1e-6));
  check("the record is correctly seen as tracked, not ad-hoc", isTracked(real));
}

/* ---------------- schema wiring ----------------
 * The isolation guarantee is only real if `geo` actually survives into the
 * stored record. makeRecord is an explicit allow-list — a field not named
 * there is silently dropped, which is exactly how `answerText` went missing
 * for weeks earlier in this project. Guard it.
 */
console.log("\nschema carries the geo provenance bag (allow-list regression guard)");
{
  const geo = { profileId: "p1", runId: "r1", promptId: "q1", tags: ["brand"] };
  const withGeo = makeRecord({ geo });
  check("makeRecord preserves geo", withGeo.geo && withGeo.geo.profileId === "p1", JSON.stringify(withGeo.geo));
  check("geo tags survive", (withGeo.geo.tags || []).includes("brand"));
  const without = makeRecord({});
  check("an ordinary capture has geo === null", without.geo === null, JSON.stringify(without.geo));
  check("a record with no geo reads as ad-hoc", !isTracked(without));
  check("a record with geo reads as tracked", isTracked(withGeo));
  // Pre-v4 records predate the field entirely — they must degrade to ad-hoc,
  // not throw or be mistaken for tracking data.
  check("a legacy record with no geo key at all is treated as ad-hoc",
    !isTracked({ captureId: "old", capturedAt: 1, sources: [], brandMentions: [] }));
}

/*
 * brandPresence located brands with a plain indexOf(), so any tracked brand
 * whose name is a substring of ordinary English inflated its own Visibility
 * and took rank 1. "HP" matched inside "shipping"; the brand "Nothing" matched
 * the word "nothing". Both are real brands a user would track.
 */
console.log("\nbrand presence does not fire on substrings or ordinary words");
{
  const mk = (answerText, brandMentions = []) => ({
    geo: { profileId: "p" }, platform: "chatgpt", capturedAt: Date.now(),
    answerText, brandMentions, sources: [],
  });
  const brands = [{ name: "HP", url: "hp.com", isOwn: true }, { name: "Nothing", url: "nothing.tech" }];

  const trap = brandPresence(mk("There is nothing better; free shipping on all orders."), brands);
  check("'HP' does not match inside 'shipping'", trap[0].present === false, JSON.stringify(trap[0]));
  check("'Nothing' does not match the lowercase word", trap[1].present === false, JSON.stringify(trap[1]));
  check("no bogus position is assigned", trap.every((p) => p.firstIndex === null));

  const real = brandPresence(mk("The Nothing Phone 3 beats the HP Omen on battery life."), brands);
  check("a genuine 'HP Omen' mention still counts", real[0].present === true);
  check("a genuine 'Nothing Phone' mention still counts", real[1].present === true);
  check("positions reflect real order", real[1].firstIndex < real[0].firstIndex);

  // The substring bug doubled Visibility; both brands appear in 1 of 2 answers.
  const m = computeMetrics(
    [mk("There is nothing better; free shipping on all orders."), mk("The Nothing Phone 3 beats the HP Omen.")],
    { brand: { name: "HP", url: "hp.com" }, competitors: [{ name: "Nothing", url: "nothing.tech" }] }
  );
  check("visibility is 50%, not 100%", m.brands.every((b) => near(b.visibility, 50)),
    m.brands.map((b) => `${b.name}:${b.visibility}`).join(" "));

  // A count-0 carousel hit is "present" but has no place in the prose, so it
  // must not be handed a rank — its firstIndex is a sort sentinel, not an offset.
  const shown = brandPresence(
    mk("Only Samsung is discussed here.", [{ brand: "Noise", count: 0, firstIndex: Number.MAX_SAFE_INTEGER, passages: [] }]),
    [{ name: "Noise", url: "gonoise.com" }]
  )[0];
  check("carousel-only brand is present", shown.present === true);
  check("carousel-only brand has no position", shown.firstIndex === null, String(shown.firstIndex));
}

/*
 * mergeAiNames() (ai-brands.js) upgrades a truncated deterministic name to a
 * fuller AI-expanded one IN PLACE ("Ant" -> "Ant Esports"), storing the
 * pre-upgrade name as `originalName`. Before this, a brand tracked under its
 * original short name silently stopped being found the moment it was
 * upgraded: the exact match here compared against the NEW name only, count
 * dropped to 0, and only presence recovered via the raw-text fallback.
 */
console.log("\nbrand presence still finds a brand after mergeAiNames upgrades its name");
{
  const mk = (answerText, brandMentions = []) => ({
    geo: { profileId: "p" }, platform: "chatgpt", capturedAt: Date.now(),
    answerText, brandMentions, sources: [],
  });
  const upgraded = brandPresence(
    mk("The Ant Esports GM100 V2 is the cheapest decent option.", [
      { brand: "Ant Esports", originalName: "Ant", count: 1, firstIndex: 4, passages: [] },
    ]),
    [{ name: "Ant", url: "antesports.com" }]
  )[0];
  check("tracked as 'Ant' still matches the upgraded 'Ant Esports' entry", upgraded.present === true, JSON.stringify(upgraded));
  check("count is the real 1, not silently 0", upgraded.mentions === 1, upgraded.mentions);

  // A brand can be upgraded MORE than once in the same answer ("Ant" ->
  // "Ant Esports" -> "Ant Esports India") — originalName only ever holds
  // the very first form, so a brand tracked under that MIDDLE form is
  // neither the original nor the current name. It survives only in
  // aliases[], which mergeAiNames accumulates on every rename.
  const middleForm = brandPresence(
    mk("Ant Esports India also makes keyboards.", [
      { brand: "Ant Esports India", originalName: "Ant", aliases: ["Ant", "Ant Esports"], count: 1, firstIndex: 0, passages: [] },
    ]),
    [{ name: "Ant Esports", url: "antesports.com" }]
  )[0];
  check("tracked under the MIDDLE form 'Ant Esports' still matches via aliases", middleForm.present === true, JSON.stringify(middleForm));
  check("count is the real 1, not silently 0", middleForm.mentions === 1, middleForm.mentions);
}

{
  console.log("\nhasSignal (mirror of the loader's advance guard — background.js re-exports this same function)");
  const real = makeRecord({ userPrompt: "hi", sources: [{ url: "https://x.com" }] });
  check("a real turn has signal", hasSignal(real) === true);
  check("an empty race-loser has no signal", hasSignal(makeRecord({})) === false);
  check("null capture has no signal", hasSignal(null) === false);
  check("a prompt-only capture still counts", hasSignal(makeRecord({ userPrompt: "hi" })) === true);
}

{
  // countCompletedForRun is the ground-truth check a restarted service worker
  // uses instead of trusting a possibly-stale persisted `idx` (see the
  // "SURVIVING SERVICE-WORKER RESTARTS" section of background.js). It must
  // count real completions from the derived store itself, and nothing else —
  // not other runs, not other platforms, not signal-less race-losers.
  console.log("\ncountCompletedForRun: service-worker-restart reconciliation");
  const done = (runId, platform, i) => ({
    ...makeRecord({ runId, platform, userPrompt: `p${i}`, answerChars: 10 }),
  });
  const raceLoser = (runId, platform) => ({ ...makeRecord({ runId, platform }) }); // no signal

  const records = [
    done("run-A", "chatgpt", 1),
    done("run-A", "chatgpt", 2),
    raceLoser("run-A", "chatgpt"), // must not be counted
    done("run-A", "gemini", 1), // different platform, same run
    done("run-B", "chatgpt", 1), // different run entirely
  ];

  check("counts only real completions for the given run+platform",
    countCompletedForRun(records, "run-A", "chatgpt") === 2);
  check("a signal-less race-loser is not counted", countCompletedForRun(records, "run-A", "chatgpt") !== 3);
  check("platforms within the same run are counted independently",
    countCompletedForRun(records, "run-A", "gemini") === 1);
  check("a different run's captures never leak in",
    countCompletedForRun(records, "run-B", "chatgpt") === 1);
  check("an unknown/missing runId counts nothing", countCompletedForRun(records, null, "chatgpt") === 0);
  check("a run with zero completions counts as zero",
    countCompletedForRun(records, "run-C", "chatgpt") === 0);
}

// 0.55.0: setup's "What this campaign should measure". Saving a campaign
// goes through makeProfile, which used to drop the choice on the floor.
console.log("\nwhat a campaign measures survives a save");
{
  const p = makeProfile({ name: "M", measure: { citations: true, products: 1, images: false, local: false, junk: true } });
  check("the choice is kept", p.measure && p.measure.citations === true && p.measure.products === true && p.measure.images === false && p.measure.local === false, JSON.stringify(p.measure));
  check("only the known views, as booleans", p.measure && Object.keys(p.measure).join() === "citations,products,images,local", JSON.stringify(p.measure));
  check("a campaign from before the choice has none (every view offered)", makeProfile({ name: "Old" }).measure === null);
  check("a save of an old campaign doesn't invent one", makeProfile({ ...makeProfile({ name: "Old" }), locked: true }).measure === null);
}

console.log("\nwhen a campaign turn is answered (0.62.2)");
{
  const gw = (ps, extra = {}) => ({ platform: "grok", userPrompt: "best phone", sources: [{ url: "https://a.example" }], platformSpecific: { transport: "gateway", ...ps }, ...extra });
  check("a Grok gateway capture with only the prompt and search results is not an answer", hasSignal(gw({})) && !turnAnswered(gw({})));
  check("nor one Grok cut off", !turnAnswered(gw({ gatewayStatus: "incomplete" }, { answerChars: 0 })));
  check("one Grok completed, with text, is", turnAnswered(gw({ gatewayStatus: "completed" }, { answerChars: 900 })));
  check("other engines keep the old rule", turnAnswered({ platform: "perplexity", userPrompt: "q", answerChars: 10 }));
  // 0.69.0: Gemini's stream went quiet while it searched; that hand-over has
  // the prompt and no answer, and finished the turn on an empty answer.
  const gem = (chars) => ({ platform: "gemini", userPrompt: "best linen shirt", platformSpecific: { transport: "webchannel" }, answerChars: chars });
  check("a Gemini stream with no answer yet doesn't finish the turn", hasSignal(gem(0)) && !turnAnswered(gem(0)));
  check("with its answer it does", turnAnswered(gem(1400)));
  check("Grok's usage limit is read off the capture", usageLimitOf(gw({ gatewayError: "usage_limit_reached" })) === "usage_limit_reached" && usageLimitOf(gw({ gatewayError: "stream_error" })) === null);
}

console.log("\nmentions of a tracked brand count what the answer writes (1.0.2)");
{
  // Live campaign, 22 Nov 2026: an answer naming DTDC once that the detector
  // missed counted for Visibility with 0 mentions, and "DTDC & Delhivery" as
  // one detected name took both brands' mentions.
  const brands = [{ name: "Delhivery", isOwn: true }, { name: "DTDC" }, { name: "Noise" }];
  const rec = (answerText, brandMentions) => ({ answerText, brandMentions, sources: [] });
  const p1 = brandPresence(rec("Compare DTDC with Shiprocket before you sign; DTDC is cheapest.", []), brands);
  check("a brand the detector missed has its written mentions", p1.find((p) => p.name === "DTDC").mentions === 2, JSON.stringify(p1));
  const p2 = brandPresence(rec("**DTDC & Delhivery** are cheapest. Delhivery covers more PIN codes.", [{ brand: "DTDC & Delhivery", count: 1, firstIndex: 2 }]), brands);
  check("a name glued to another still counts for each", p2.find((p) => p.name === "Delhivery").mentions === 2 && p2.find((p) => p.name === "DTDC").mentions === 1, JSON.stringify(p2.map((p) => [p.name, p.mentions])));
  const p3 = brandPresence(rec("Strong noise cancellation matters more than noise floor specs.", []), brands);
  check("a capitalised brand written all lowercase is still the word, not the brand", p3.find((p) => p.name === "Noise").mentions === 0, JSON.stringify(p3));
  const p4 = brandPresence(rec("Use Delhivery.[[cite:https://delhivery.com/x]] Delhivery is fast.", [{ brand: "Delhivery", count: 3, firstIndex: 4 }]), brands);
  check("the detector's higher count stands", p4.find((p) => p.name === "Delhivery").mentions === 3, JSON.stringify(p4));
}

console.log("\nAn empty copy never stands in for the answer (live run, 23 Nov 2026)");
{
  // ChatGPT's /conversation/resume: same conversation, same sources, no text
  // or question, captured 3 s after the real answer.
  const geo = { profileId: "p", runId: "r1", promptId: "q24" };
  const real = { captureId: "real", platform: "chatgpt", geo, capturedAt: 1000, answerChars: 2252, answerText: "x", userPrompt: "Best CRM", sources: new Array(14).fill({ url: "https://a.com" }) };
  const empty = { captureId: "empty", platform: "chatgpt", geo, capturedAt: 4000, answerChars: 0, answerText: "", userPrompt: null, sources: new Array(15).fill({ url: "https://a.com" }) };
  const one = selectTracked([real, empty], { profileId: "p" });
  check("one copy per prompt keeps the answer, even when the empty copy has more sources", one.length === 1 && one[0].captureId === "real", JSON.stringify(one.map((r) => r.captureId)));
  const latest = latestAnswers([real, empty]);
  check("the newest-answer view keeps the answer over a newer empty copy", latest.length === 1 && latest[0].captureId === "real", JSON.stringify(latest.map((r) => r.captureId)));
  const newer = { ...real, captureId: "newer", capturedAt: 9000, geo: { ...geo, runId: "r2" } };
  check("a newer answer still replaces an older one", latestAnswers([real, empty, newer])[0].captureId === "newer");
}

console.log(failures ? `\nFAILED (${failures})` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
