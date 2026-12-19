/*
 * UI audit fixes (19 Dec 2026). Run: node test/ui-audit-fixes.test.mjs
 *
 * An audit of every tab (popup 540px, full tab 768 and 1280px, light and
 * dark: screenshots plus a DOM check) found layout and copy defects. Each
 * check below failed on 1.2.0 before the fix:
 *  - Analyze → Brands mentioned: the "×1" count wrapped onto two lines.
 *  - Places on the map: the header broke a word ("Mentione / d in the text").
 *  - About: closed folds kept an 18px gap under their title.
 *  - About: "Optional: the built-in AI" printed twice, heading and lead.
 *  - Ask: "Everything works without it" pointed at nothing.
 *  - Ask: the message box had no visible focus ring.
 */
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
// A fresh folder per run, so no earlier captures leak in (HANDOFF rule 9).
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-ui-audit-test";
let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
let chromium;
try {
  const req = await import("node:module").then((m) => m.createRequire(import.meta.url));
  let pw = null;
  for (const c of ["playwright", "/opt/node22/lib/node_modules/playwright/index.js"]) { try { pw = req(c); break; } catch (_) { /* next */ } }
  if (!pw) throw new Error("playwright not resolvable");
  chromium = pw.chromium;
} catch (err) { console.log(`\nui-audit-fixes: CANNOT RUN — ${err.message}`); process.exit(1); }

const fixture = (name) => {
  const lines = readFileSync(path.join(HERE, "fixtures", name), "utf8").split(/\r?\n/);
  return { raw: lines.filter((l) => !l.startsWith("# ")).join("\n"), reqBody: (lines.find((l) => l.startsWith("# reqBody:")) || "").replace("# reqBody: ", "") };
};

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false, args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.evaluate(() => localStorage.setItem("cito-tour-seen", "1"));
  const msg = (m) => page.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  // A Gemini map answer: brands, places and one web search.
  const { raw, reqBody } = fixture("gemini-hotels.txt");
  const res = await msg({ type: "raw-conversation", payload: { raw, reqBody, pageUrl: "https://gemini.google.com/app", capturedAt: Date.now() } });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab&capture=${res.captureId}`);
  await page.waitForSelector(".at-glance-n", { timeout: 15000 }).catch(() => {});

  console.log("\nAnalyze");
  const counts = await page.evaluate(() => [...document.querySelectorAll(".at-glance-n")].map((n) => {
    const lh = parseFloat(getComputedStyle(n).lineHeight) || parseFloat(getComputedStyle(n).fontSize) * 1.4;
    return { text: n.textContent, lines: Math.round(n.getBoundingClientRect().height / lh) };
  }));
  check("Brands mentioned has counts to check", counts.length > 0, counts.length);
  check("every \"×n\" count stays on one line", counts.every((c) => c.lines <= 1), JSON.stringify(counts.filter((c) => c.lines > 1)));

  const head = await page.evaluate(() => {
    const cell = [...document.querySelectorAll(".at-place-table .at-th [role=columnheader]")].find((c) => /Mentioned/.test(c.textContent));
    if (!cell) return null;
    const probe = document.createElement("span");
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(cell).font}`;
    probe.textContent = "Mentioned";
    document.body.append(probe);
    const word = probe.getBoundingClientRect().width;
    probe.remove();
    return { word, width: cell.clientWidth, wrap: getComputedStyle(cell).overflowWrap, brk: getComputedStyle(cell).wordBreak };
  });
  check("the places table has its \"Mentioned in the text\" header", !!head);
  if (head) {
    check("that header's column fits the word \"Mentioned\"", head.width >= head.word, `${head.width}px for a ${Math.ceil(head.word)}px word`);
    check("headers wrap between words, never inside one", head.wrap === "normal" && head.brk === "normal", `${head.wrap} / ${head.brk}`);
  }

  console.log("\nAbout");
  await page.evaluate(() => document.querySelector('[data-tab="about"]')?.click());
  await page.waitForSelector(".ab-fold", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const about = await page.evaluate(() => {
    const fold = document.querySelector(".ab-fold:not([open])");
    const ai = document.getElementById("abAiSetup");
    return {
      gap: fold ? getComputedStyle(fold).rowGap : null,
      leads: ai ? [...ai.querySelectorAll("b")].map((b) => b.textContent) : null,
      aiText: ai ? ai.textContent : "",
    };
  });
  check("a closed fold has no gap under its title", about.gap === "0px" || about.gap === "normal", about.gap);
  check("the built-in AI step doesn't repeat its heading", about.leads && !about.leads.some((t) => /Optional: the built-in AI/.test(t)), JSON.stringify(about.leads));
  check("its sentence names what it is about", /without the built-in AI/.test(about.aiText) || /Built-in AI is on|Setting up/.test(about.aiText), about.aiText.slice(0, 120));

  console.log("\nAsk");
  await page.evaluate(() => document.querySelector('[data-tab="ask"]')?.click());
  await page.waitForSelector(".ask-chat .ask-input", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const askText = await page.evaluate(() => document.querySelector(".ai-setup")?.textContent || "");
  check("the AI card has no dangling \"without it\"", !/Everything works without it\b/.test(askText), askText.slice(0, 160));
  // The ring must be something focus adds, not the card's resting shadow.
  const shadow = () => page.evaluate(() => { const f = document.querySelector(".ask-chat .ask-form"); return f ? getComputedStyle(f).boxShadow : null; });
  const before = await shadow();
  await page.focus(".ask-chat .ask-input").catch(() => {});
  const ring = await shadow();
  check("focusing the message box adds a ring", ring && ring !== "none" && ring !== before, `${before} → ${ring}`);

} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
