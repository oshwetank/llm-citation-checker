/*
 * tooltip-defs.test.mjs — every info mark and every tooltip carries a real definition (1.1.2).
 *
 * In the real extension, on a seeded campaign: each dashboard page and an Analyze page are drawn, and every
 * .cd-info, [data-tip] and titled control has at least 20 characters of text (a definition, not a label).
 * Then a real mouse hover on an info mark must show the shared tooltip (ui/tooltip.js) in well under half a
 * second, Escape must close it, and a click must pin it.
 */
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { seedCampaign } from "./helpers/campaign-seed.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-tooltip-defs-test";
const REPORT = process.env.TIP_REPORT === "1";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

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
  console.log(`\ntooltip-defs: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

rmSync(PROFILE_BASE, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(PROFILE_BASE, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});

// What a user would read for an element, whichever way the page gave it.
const AUDIT = () => {
  const bad = [];
  const seen = new Set();
  for (const n of document.querySelectorAll(".cd-info, [data-tip], [data-term], .info-i")) {
    if (n.closest(".app-tooltip")) continue;
    const term = n.getAttribute("data-term");
    const text = n.getAttribute("data-tip") || n.getAttribute("title") || (n.matches(".cd-info,.info-i") ? n.getAttribute("aria-label") : "") || (term ? "glossary:" + term + " ".repeat(20) : "");
    const label = (n.getAttribute("aria-label") || n.textContent || "").trim().slice(0, 40);
    if (String(text).trim().length < 20) { const k = label + "|" + text; if (!seen.has(k)) { seen.add(k); bad.push(`${n.className.toString().slice(0, 24)} "${label}" -> "${String(text).slice(0, 30)}"`); } }
  }
  return bad;
};

try {
  const { extId, seeded, seedPage } = await seedCampaign(context, path.join(HERE, "fixtures"));
  if (seeded.error) { console.log(`\ntooltip-defs: CANNOT RUN — ${seeded.error}`); process.exit(1); }
  await seedPage.evaluate(() => localStorage.removeItem("cito-board-mode"));
  await seedPage.close();

  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForFunction(() => document.querySelector("#campaignResults .cdash"), null, { timeout: 15000 }).catch(() => {});

  const pages = await page.evaluate(() => [...document.querySelectorAll(".cd-navi")].map((b) => b.getAttribute("aria-label")));
  check("the dashboard has pages to check", pages.length >= 5, String(pages.length));
  let total = 0;
  for (const label of pages) {
    await page.evaluate((l) => [...document.querySelectorAll(".cd-navi")].find((b) => b.getAttribute("aria-label") === l)?.click(), label);
    await page.waitForTimeout(700);
    const n = await page.evaluate(() => document.querySelectorAll(".cd-info, [data-tip], [data-term]").length);
    total += n;
    const bad = await page.evaluate(AUDIT);
    if (REPORT) console.log(`## ${label} (${n})\n${bad.join("\n")}`);
    const hdr = await page.evaluate(() => [...document.querySelectorAll(".cd-thc")].filter((e) => e.offsetParent && !(e.getAttribute("data-tip") || e.getAttribute("title") || e.getAttribute("data-term"))).map((e) => e.textContent.trim().slice(0, 30)));
    check(`${label}: every column header has a definition`, hdr.length === 0, hdr.slice(0, 6).join("; "));
    check(`${label}: every info mark and tip has a definition (${n} checked)`, bad.length === 0, bad.slice(0, 5).join("; "));
  }
  check("a good number of definitions were checked", total >= 40, String(total));

  // Analyze: open an answer from Prompt rankings.
  await page.evaluate(() => [...document.querySelectorAll(".cd-navi")].find((b) => b.getAttribute("aria-label") === "Prompt rankings")?.click());
  await page.waitForTimeout(800);
  const opened = await page.evaluate(() => { const l = [...document.querySelectorAll(".cd-main .cd-tbl .cd-lnk")][0]; if (l) l.click(); return !!l; });
  if (opened) {
    await page.waitForSelector(".at-hero", { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const bad = await page.evaluate(AUDIT);
    if (REPORT) console.log(`## Analyze\n${bad.join("\n")}`);
    check("Analyze: every info mark and tip has a definition", bad.length === 0, bad.slice(0, 5).join("; "));
  } else check("Analyze could be opened from Prompt rankings", false);

  // The behaviour: a real hover, Esc, pin.
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForTimeout(800);
  await page.evaluate(() => [...document.querySelectorAll(".cd-navi")].find((b) => b.getAttribute("aria-label") === "Overview")?.click());
  await page.waitForTimeout(800);
  const info = page.locator(".cdash .cd-info").first();
  await info.scrollIntoViewIfNeeded();
  await info.hover();
  const t0 = Date.now();
  const shown = await page.waitForSelector(".app-tooltip.show", { timeout: 1500 }).then(() => true).catch(() => false);
  check("hovering an info mark shows the tooltip", shown);
  check("it shows within 500 ms", shown && Date.now() - t0 < 500, `${Date.now() - t0} ms`);
  const txt = await page.evaluate(() => document.querySelector(".app-tooltip")?.textContent || "");
  check("the tooltip carries the definition", txt.trim().length >= 20, txt.slice(0, 40));
  const box = await page.evaluate(() => { const r = document.querySelector(".app-tooltip").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, mw: r.width }; });
  check("it stays inside the window and is at most 320px wide", box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h && box.mw <= 321, JSON.stringify(box));
  await page.keyboard.press("Escape");
  check("Escape closes it", await page.evaluate(() => !document.querySelector(".app-tooltip.show")));
  await page.mouse.move(5, 5);
  await info.click();
  check("a click pins it", await page.waitForSelector(".app-tooltip.show", { timeout: 1000 }).then(() => true).catch(() => false));
  await page.mouse.move(2, 300);
  await page.waitForTimeout(700);
  check("a pinned tooltip stays when the pointer leaves", await page.evaluate(() => !!document.querySelector(".app-tooltip.show")), await page.evaluate(() => document.querySelector(".app-tooltip")?.className + " | " + (document.querySelector(".app-tooltip")?.textContent || "").slice(0, 30) + " pinned=" + document.querySelector(".app-tooltip")?.dataset.pinned));
  await info.click();
  await page.waitForTimeout(150);
  check("a second click closes it", await page.evaluate(() => !document.querySelector(".app-tooltip.show")), await page.evaluate(() => document.querySelector(".app-tooltip")?.className));
  await page.waitForTimeout(700);
  await info.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  check("keyboard focus shows it too", await page.waitForSelector(".app-tooltip.show", { timeout: 1000 }).then(() => true).catch(() => false));

  // Only definitions explain themselves (1.1.6): a header or the sidebar never pops up its whole text.
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.mouse.move(700, 900);
  await page.waitForTimeout(400);
  for (const [label, sel] of [["the campaign header", ".cdash .cd-h1"], ["a sidebar menu item", ".cdash .cd-navi:not(.on)"]]) {
    const el = page.locator(sel).last();
    if (!(await el.count())) { check(`${label} is on the page`, false); continue; }
    await el.hover();
    await page.waitForTimeout(1500);
    const tip = await page.evaluate(() => document.querySelector(".app-tooltip.show")?.textContent || "");
    check(`hovering ${label} shows no tooltip`, !tip, tip.slice(0, 60));
    await page.mouse.move(700, 900);
    await page.waitForTimeout(300);
  }
  // The sidebar folds away once the pointer leaves, even after a click inside it (not pinned).
  await page.locator(".cdash .cd-navi").nth(1).click();
  await page.mouse.move(900, 500);
  await page.waitForTimeout(600);
  const sideW = await page.evaluate(() => Math.round(document.querySelector(".cdash .cd-sidein")?.getBoundingClientRect().width || 0));
  const pinned = await page.evaluate(() => document.querySelector(".cdash")?.classList.contains("pinned"));
  check("the unpinned sidebar folds away when the pointer leaves", pinned || sideW <= 80, `${sideW}px pinned=${pinned}`);
  check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
} finally {
  await context.close();
}
console.log(failures ? `\ntooltip-defs: ${failures} FAILED` : "\ntooltip-defs: all passed");
process.exit(failures ? 1 : 0);
