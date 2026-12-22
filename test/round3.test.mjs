/*
 * round3.test.mjs — the 1.3.0 redesign the owner approved from the third
 * mockup ("Okay go ahead"), in a real browser: the full tab (1280 × 900) and
 * the popup (540 × 600).
 *
 *   1. Capturing lives in a status bar at the bottom, with the credit at its
 *      right: green and "Capturing" with a Pause action, amber and "Paused"
 *      with Resume. The header no longer carries it.
 *   2. The popup header is the logo, four pages (no Ask) and the pop-out;
 *      the name is hidden. Get started is hidden in the popup's Dashboard.
 *   3. A campaign run reads as one line of focus: "N of M answers", one
 *      segment per tag, the prompt being asked with each engine's state,
 *      the finished and next prompts around it, and the full list by tag
 *      folded away.
 *   4. Dashboard rows put the prompt first: one line of ink, then one quiet
 *      line (sites · whether it names you). No kind tile, no token chips;
 *      the checkbox and the trash can show on hover.
 *   5. Audit: the rails open with clip-path, not width; the range slider
 *      shows focus; the golden-ratio tokens exist.
 *
 * On 1.2.1 this fails from the first section: the capture switch sits in the
 * header and none of the rest exists.
 *
 * Prompts and the brand are made up.
 */
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const FIXDIR = path.join(HERE, "fixtures");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-round3-test";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nthe stylesheet (no browser)");
{
  const css = readFileSync(path.join(EXT_PATH, "ui/layout.css"), "utf8") + readFileSync(path.join(EXT_PATH, "ui/panel.css"), "utf8");
  for (const t of ["--ink:", "--ink-2:", "--f3:", "--f5:", "--hue-0:", "--hue-5:"]) check(`the token ${t.slice(0, -1)} exists`, css.includes(t));
}

let chromium;
try {
  const req = await import("node:module").then((m) => m.createRequire(import.meta.url));
  let pw = null;
  for (const c of ["playwright", "/opt/node22/lib/node_modules/playwright/index.js"]) {
    try { pw = req(c); break; } catch (_) { /* next */ }
  }
  if (!pw) throw new Error("playwright not resolvable");
  chromium = pw.chromium;
} catch (err) {
  console.log("\nround3: CANNOT RUN — playwright is not installed.");
  console.log(`This guards approved UI changes, so it fails rather than skips. Reason: ${err.message}`);
  process.exit(1);
}

const P = [["best phone under 20000", "Budget"], ["cheapest 5g phone", "Budget"], ["phone under 15000 for students", "Budget"], ["best value phone this year", "Budget"],
  ["best camera phone this year", "Camera"], ["phone for night photos", "Camera"], ["best phone for vlogging", "Camera"], ["phone with the best zoom", "Camera"], ["best selfie camera phone", "Camera"], ["phone for portrait photos", "Camera"],
  ["phone with the longest battery", "Battery"], ["fastest charging phone", "Battery"], ["best battery phone under 25000", "Battery"], ["phone that lasts two days", "Battery"]];

// A run halfway through: ChatGPT has 6 answers and asks the 7th; Gemini has 5
// (one missed) and asks the 6th, so the 6th prompt is the one in focus.
const status = (extra = {}) => {
  const mk = (n, fail) => P.map(([t], i) => ({ text: t, status: i < n ? (fail === i ? "failed" : "done") : i === n ? "running" : "pending", reason: fail === i ? "No answer in 90 s" : undefined }));
  return {
    ok: true, running: true, paused: false, userPaused: false, total: 28, done: 10, errors: 1, etaMs: 11 * 60000, etaAt: Date.now() + 11 * 60000, activeMs: 9 * 60000,
    profileId: "prof-r3", runId: "r3",
    platStats: {
      chatgpt: { done: 6, total: 14, failed: 0, legs: [{ tab: 1, current: P[6][0], elapsedMs: 42000, turnTimeoutMs: 90000 }], prompts: mk(6) },
      gemini: { done: 5, total: 14, failed: 1, legs: [{ tab: 2, current: P[5][0], elapsedMs: 12000, turnTimeoutMs: 90000 }], prompts: mk(5, 3) },
    },
    ...extra,
  };
};

rmSync(PROFILE_BASE, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(PROFILE_BASE, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
const errors = [];
try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const TAB = `chrome-extension://${extId}/ui/panel.html?mode=tab`;
  const POP = `chrome-extension://${extId}/ui/panel.html`;
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(TAB);
  await page.evaluate(() => localStorage.setItem("cito-tour-seen", "1"));
  const gpt = (q) => JSON.stringify({ messages: [{ author: { role: "user" }, content: { parts: [q] } }] });
  const gem = (q) => "f.req=" + encodeURIComponent(`[null,"[[\\"${q}\\",0,null]]"]`);
  const send = (m) => page.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  for (const [f, body, url, ago] of [
    ["chatgpt-phone-under.txt", gpt("best phone for a small budget"), "https://chatgpt.com/", 0.01],
    ["gemini-streamgenerate.txt", gem("best phone for a small budget"), "https://gemini.google.com/app", 0.02],
    ["chatgpt-tv.txt", gpt("a bright tv for a sunny room"), "https://chatgpt.com/", 1.1],
  ]) await send({ type: "raw-conversation", payload: { raw: readFileSync(path.join(FIXDIR, f), "utf8"), reqBody: body, pageUrl: url, capturedAt: Date.now() - ago * 864e5 } });

  console.log("\n1. the status bar");
  await page.goto(TAB);
  await page.waitForTimeout(1200);
  const bar = () => page.evaluate(() => {
    const b = document.getElementById("capToggle"), s = document.getElementById("appStatus");
    const r = s && s.getBoundingClientRect();
    return b && s && {
      inBar: s.contains(b), inHeader: !!b.closest("header, .header-actions"),
      act: b.querySelector(".sb-act")?.dataset.act, label: b.querySelector(".cap-label")?.textContent,
      paused: s.classList.contains("paused"), credit: !!s.querySelector("a.sb-credit[href*='oshwetank.com']"),
      bottom: r.bottom >= innerHeight - 2, h: Math.round(r.height),
      creditRight: s.querySelector(".sb-credit").getBoundingClientRect().left > b.getBoundingClientRect().right,
    };
  });
  const b0 = await bar();
  check("the capture status is in the bar at the bottom, not in the header", b0 && b0.inBar && !b0.inHeader && b0.bottom, JSON.stringify(b0));
  check("it says Capturing and offers Pause", b0 && b0.label === "Capturing" && b0.act === "Pause", JSON.stringify(b0));
  check("the credit sits at the bar's right and links to the maker", b0 && b0.credit && b0.creditRight);
  await page.evaluate(() => document.getElementById("capToggle").click());
  await page.waitForTimeout(500);
  const b1 = await bar();
  check("paused: the bar turns amber, says Paused and offers Resume", b1 && b1.paused && b1.label === "Paused" && b1.act === "Resume", JSON.stringify(b1));
  await page.evaluate(() => document.getElementById("capToggle").click());
  await page.waitForTimeout(500);
  check("clicked again: capturing", (await bar()).act === "Pause");

  console.log("\n4. Dashboard rows (full tab)");
  await page.evaluate(() => document.querySelector('[data-tab="dashboard"]').click());
  await page.waitForTimeout(1200);
  const rows = await page.evaluate(() => {
    const r = [...document.querySelectorAll("#dashboard .db-rows > .db-row")];
    const first = r[0];
    if (!first) return null;
    const cs = (q) => { const n = first.querySelector(q); return n ? getComputedStyle(n) : null; };
    const box = (q) => { const n = first.querySelector(q); return n ? n.getBoundingClientRect() : null; };
    return {
      n: r.length, kind: r.some((x) => x.querySelector(".db-kind, .db-toks")),
      prompt: first.querySelector(".db-prompt")?.textContent.trim(), promptSize: parseFloat(cs(".db-prompt")?.fontSize || 0),
      lineSize: parseFloat(cs(".db-line")?.fontSize || 99), cites: !!first.querySelector(".db-line .db-cites"),
      checkOp: cs(".db-check")?.opacity, trashOp: cs(".db-trash")?.opacity,
      check: box(".db-check") && Math.min(box(".db-check").width, box(".db-check").height), engine: box(".db-engine") && Math.min(box(".db-engine").width, box(".db-engine").height),
    };
  });
  check("there are rows", rows && rows.n >= 2, JSON.stringify(rows));
  check("no kind tile and no token chips in rows", rows && !rows.kind);
  check("the prompt is the largest text in the row", rows && rows.prompt && rows.promptSize > rows.lineSize, rows && `${rows.promptSize} vs ${rows.lineSize}`);
  check("one quiet line under it with the sites", rows && rows.cites);
  check("the checkbox and trash can wait for hover", rows && rows.checkOp === "0" && rows.trashOp === "0", rows && `${rows.checkOp} ${rows.trashOp}`);
  check("the checkbox and engine marks are at least 24 px", rows && rows.check >= 24 && rows.engine >= 24, rows && `${rows.check} ${rows.engine}`);
  await page.hover("#dashboard .db-rows > .db-row");
  await page.waitForTimeout(400);
  const hov = await page.evaluate(() => { const f = document.querySelector("#dashboard .db-rows > .db-row"); return [getComputedStyle(f.querySelector(".db-check")).opacity, getComputedStyle(f.querySelector(".db-trash")).opacity]; });
  check("on hover they show", hov.every((o) => parseFloat(o) > 0.5), hov.join(" "));

  console.log("\n5. audit");
  const audit = await page.evaluate(() => {
    const rail = document.querySelector(".at-rail");
    const range = document.querySelector(".ds-range");
    return { rail: rail ? getComputedStyle(rail).transitionProperty : "(none)", range: !!range };
  });
  check("the Analyze rail does not animate its width", !/width|all/.test(audit.rail), audit.rail);
  const css = readFileSync(path.join(EXT_PATH, "ui/panel.css"), "utf8");
  check("the range slider has a focus outline", /\.ds-range:focus-visible\s*\{[^}]*outline:\s*2px/.test(css));

  console.log("\n3. a campaign run (full tab)");
  await page.evaluate(async ({ P }) => {
    const dbh = await new Promise((res) => { const r = indexedDB.open("lcfc"); r.onsuccess = () => res(r.result); });
    const put = (st, v) => new Promise((res) => { const r = dbh.transaction(st, "readwrite").objectStore(st).put(v); r.onsuccess = () => res(); });
    await put("profiles", { id: "prof-r3", name: "Phones test", brand: { name: "Brightline", url: "brightline.example" }, competitors: [], engines: ["chatgpt", "gemini"], locked: true, createdAt: Date.now(), lastRunAt: null, deletedAt: null });
    let at = Date.now();
    for (const [t, g] of P) await put("trackedPrompts", { id: crypto.randomUUID(), profileId: "prof-r3", text: t, tags: [g], active: true, createdAt: at++ });
  }, { P });
  const stub = async (pg, st) => {
    await pg.evaluate((s) => {
      window.__st = s;
      if (!window.__hooked) {
        window.__hooked = 1;
        const real = chrome.runtime.sendMessage.bind(chrome.runtime);
        chrome.runtime.sendMessage = (m, cb) => { if (m && m.type === "loader-status" && window.__st) { cb && cb(window.__st); return; } return real(m, cb); };
      }
    }, st);
    await pg.waitForTimeout(2000);
  };
  await page.goto(TAB);
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]').click());
  await stub(page, status());
  const run = () => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return q(".lr") && {
      big: q(".lr-big")?.textContent.replace(/\s+/g, " ").trim(),
      finish: !!q(".lr-sub.loader-finish"), missed: q(".lr-missed")?.textContent || "",
      segs: document.querySelectorAll(".lr-segl > div").length,
      names: [...document.querySelectorAll(".lr-segn > div")].map((d) => d.textContent.trim()),
      focus: q(".lr-line.focus .lr-t")?.textContent, now: q(".lr-line.focus .lr-now")?.textContent.replace(/\s+/g, " ").trim(),
      lines: [...document.querySelectorAll(".lr-line")].map((l) => l.className.replace("lr-line ", "")),
      tags: [...document.querySelectorAll(".lr-tag")].map((t) => t.textContent),
      ms: q(".lr-line.miss .lr-ms")?.textContent || "",
      all: q(".lr-all summary")?.textContent, ledger: document.querySelectorAll(".lr-ledger .lr-row").length,
      chapters: [...document.querySelectorAll(".lr-ledger .lr-ch b")].map((b) => b.textContent),
      oldKpis: !!document.querySelector(".loader-kpis, .loader-bar"),
    };
  });
  const r0 = await run();
  check("the head says how many answers of how many", r0 && r0.big === "10 of 28 answers", r0 && r0.big);
  check("and when it should finish, with the missed count", r0 && r0.finish && /1 missed/.test(r0.missed), JSON.stringify(r0 && { finish: r0.finish, missed: r0.missed }));
  check("one segment per tag, named in run order", r0 && r0.segs === 3 && r0.names.length === 3 && /^Budget/.test(r0.names[0]) && /^Camera · 1 of 6/.test(r0.names[1]) && /^Battery/.test(r0.names[2]), JSON.stringify(r0 && r0.names));
  check("the prompt in focus is the one still being asked", r0 && r0.focus === P[5][0], r0 && r0.focus);
  check("it says each engine's state", r0 && /ChatGPT answered/.test(r0.now) && /Gemini asking…/.test(r0.now), r0 && r0.now);
  check("two finished lines above it and the next ones below", r0 && r0.lines.join("|").startsWith("done") && r0.lines.indexOf("focus") === 2 && r0.lines.slice(3).every((c) => /next|far/.test(c)), r0 && r0.lines.join("|"));
  check("a tag label opens its group", r0 && r0.tags.includes("Camera"), r0 && r0.tags.join());
  check("the full list is folded away, by tag", r0 && /See all 14 prompts, by tag/.test(r0.all) && r0.ledger === 14 && r0.chapters.join() === "Budget,Camera,Battery", JSON.stringify(r0 && { all: r0.all, ledger: r0.ledger, ch: r0.chapters }));
  check("the old per-engine counters and bar are gone", r0 && !r0.oldKpis);
  await stub(page, status({ paused: true, userPaused: true, etaAt: null }));
  const r1 = await run();
  check("paused: the head says nothing is asked until Resume", r1 && (await page.evaluate(() => /until you press Resume/.test(document.querySelector(".lr-head").textContent))));

  console.log("\n2 + 3. the popup");
  const pop = await context.newPage();
  pop.on("pageerror", (e) => errors.push(String(e)));
  await pop.setViewportSize({ width: 540, height: 600 });
  await pop.goto(POP);
  await pop.waitForTimeout(1200);
  const head = await pop.evaluate(() => ({
    name: (() => { const n = document.querySelector(".brand-text"); return n ? getComputedStyle(n).display : "none"; })(),
    tabs: [...document.querySelectorAll(".nav-tab")].filter((t) => t.getBoundingClientRect().width > 0).map((t) => t.dataset.tab),
    word: getComputedStyle(document.querySelector("#capToggle .cap-label")).display,
  }));
  check("the popup header hides the name", head.name === "none", head.name);
  check("four pages, no Ask", head.tabs.length === 4 && !head.tabs.includes("ask"), head.tabs.join());
  check("the status bar says the word", head.word !== "none");
  await pop.evaluate(() => document.querySelector('[data-tab="dashboard"]').click());
  await pop.waitForTimeout(1000);
  const gs = await pop.evaluate(() => [...document.querySelectorAll("#dashboard *")].some((n) => n.getBoundingClientRect().width > 0 && /^Get started$/.test((n.textContent || "").trim()) && n.children.length === 0));
  check("Get started is hidden in the popup's Dashboard", !gs);
  const prow = await pop.evaluate(() => { const r = document.querySelector("#dashboard .db-popup .db-rows > .db-row"); return r && { check: !!r.querySelector(".db-check"), prompt: !!r.querySelector(".db-prompt") }; });
  check("popup rows: the prompt, no checkbox", prow && prow.prompt && !prow.check, JSON.stringify(prow));
  await pop.evaluate(() => document.querySelector('[data-tab="loader"]').click());
  await stub(pop, status());
  const pr = await pop.evaluate(() => ({
    focus: document.querySelector(".lr-line.focus .lr-t")?.textContent,
    next: [...document.querySelectorAll(".lr-line:not(.focus) .lr-t")].map((t) => t.textContent),
    tags: document.querySelectorAll(".lr-tag").length,
  }));
  check("the popup shows the focus line first, then what's next", pr.focus === P[5][0] && pr.next.length >= 1 && pr.next.every((t) => t.startsWith("Next: ")), JSON.stringify(pr));

  console.log("\n3. a run with no tags is one unnamed segment");
  await page.evaluate(async () => {
    const dbh = await new Promise((res) => { const r = indexedDB.open("lcfc"); r.onsuccess = () => res(r.result); });
    const all = await new Promise((res) => { const r = dbh.transaction("trackedPrompts").objectStore("trackedPrompts").getAll(); r.onsuccess = () => res(r.result); });
    for (const p of all) await new Promise((res) => { const r = dbh.transaction("trackedPrompts", "readwrite").objectStore("trackedPrompts").put({ ...p, tags: [] }); r.onsuccess = () => res(); });
  });
  await page.reload();
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__hooked = 0; document.querySelector('[data-tab="loader"]').click(); });
  await stub(page, status());
  const r2 = await run();
  check("one segment, no names, no tag labels", r2 && r2.segs === 1 && r2.names.length === 0 && r2.tags.length === 0, JSON.stringify(r2 && { segs: r2.segs, names: r2.names, tags: r2.tags }));
  check("the list's summary does not mention tags", r2 && r2.all === "See all 14 prompts", r2 && r2.all);

  check("no page errors", errors.length === 0, errors.join(" | "));
} finally {
  await context.close();
  rmSync(PROFILE_BASE, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
