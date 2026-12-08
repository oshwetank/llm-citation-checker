/*
 * campaign-head-ui.test.mjs — the campaign bar's menus, Run's arrow and the
 * Advanced filter, in the real panel (1.1.5).
 *
 * Owner's screenshots, 4 Dec 2026: the ⋯ menu, Run's ▾ menu and the app
 * bar's share menu drew one letter per line. ui/layout.css set min-width: 0
 * on everything in the app bar and campaign bar, which also took the menus'
 * own min width, so the absolutely placed menus shrank to one character.
 * On 1.1.4 the ⋯ menu is 39 px wide and this fails.
 * Also asked: space between Run again and its arrow, a more visible arrow
 * after the campaign's name, the line under it organised, and an Advanced
 * filter (And/Or rules) in place of "More filters".
 */
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { seedCampaign } from "./helpers/campaign-seed.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_DIR = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-campaign-head-test";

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
  console.log(`\ncampaign-head-ui: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

rmSync(PROFILE_DIR, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(PROFILE_DIR, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  const { extId, seeded, seedPage } = await seedCampaign(context, path.join(HERE, "fixtures"));
  if (seeded.error) { console.log(`\ncampaign-head-ui: CANNOT RUN — ${seeded.error}`); process.exit(1); }
  await seedPage.evaluate(() => localStorage.removeItem("cito-board-mode"));
  const page = await context.newPage();
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForSelector("#cpHead .cp-more", { timeout: 15000 });
  await page.waitForSelector(".cd-fbar", { timeout: 15000 });

  // A menu is readable when it is wide enough for its words and every item is one or two lines.
  const menuShape = (sel) => page.evaluate((sel) => {
    const m = document.querySelector(sel);
    if (!m || m.hidden) return null;
    const items = [...m.querySelectorAll(":scope > button")];
    const lineH = (b) => parseFloat(getComputedStyle(b).lineHeight) || 18;
    return { w: Math.round(m.getBoundingClientRect().width), tallest: Math.max(...items.map((b) => b.getBoundingClientRect().height / lineH(b))), n: items.length };
  }, sel);

  console.log("menus");
  await page.click("#cpHead .cp-more");
  const more = await menuShape("#cpHead .cp-more-menu .cp-menu");
  check("⋯ opens a menu wide enough to read", more && more.w >= 180, JSON.stringify(more));
  check("each ⋯ item is on one line", more && more.tallest < 3, JSON.stringify(more));
  await page.keyboard.press("Escape");
  await page.click("#cpHead .cp-caret");
  const run = await menuShape("#cpHead .cp-run-menu .cp-menu");
  check("Run's arrow opens a menu wide enough to read", run && run.w >= 220, JSON.stringify(run));
  const sub = await page.evaluate(() => { const b = document.querySelector("#cpHead .cp-run-menu .cp-menu button"); const s = b.querySelector(".cp-menu-sub"); return { below: s.getBoundingClientRect().top >= b.firstChild.parentElement.getBoundingClientRect().top + 14, clipped: b.scrollWidth > b.clientWidth + 1 }; });
  check("“Run signed out” has its explanation underneath, not cut off", sub.below && !sub.clipped, JSON.stringify(sub));
  await page.keyboard.press("Escape");
  await page.click(".ho-btn");
  const share = await menuShape(".ho-menu");
  check("the app bar's share menu is wide enough to read", share && share.w >= 170 && share.tallest < 3, JSON.stringify(share));
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 300);

  console.log("\nthe campaign bar");
  const bar = await page.evaluate(() => {
    const run = document.querySelector("#cpHead .cp-run").getBoundingClientRect();
    const caret = document.querySelector("#cpHead .cp-caret").getBoundingClientRect();
    const pick = document.querySelector("#cpHead .cp-pick-caret");
    const pr = pick.getBoundingClientRect(), ps = getComputedStyle(pick);
    const items = [...document.querySelectorAll("#cpHead .cp-meta > .cp-meta-item:not([hidden])")];
    return { gap: Math.round(caret.left - run.right), sameH: Math.abs(caret.height - run.height) < 1, pick: { w: Math.round(pr.width), h: Math.round(pr.height), border: ps.borderTopWidth, svg: !!pick.querySelector("svg") }, items: items.map((x) => x.textContent.trim()), icons: items.filter((x) => !x.classList.contains("cp-meta-runs")).every((x) => x.querySelector("svg")), oneRow: ((cs) => Math.max(...cs) - Math.min(...cs) <= 2)(items.map((x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; })) };
  });
  check("space between Run again and its arrow", bar.gap >= 4 && bar.gap <= 12, `${bar.gap}px`);
  check("Run again and its arrow are the same height", bar.sameH);
  check("the arrow after the name is a bordered 24px+ button with a chevron", bar.pick.w >= 24 && bar.pick.h >= 24 && bar.pick.border !== "0px" && bar.pick.svg, JSON.stringify(bar.pick));
  check("under the name: brand, prompts × engines, last run, each with an icon", bar.items.length >= 3 && /^Tracking /.test(bar.items[0]) && /prompts × \d+ engines/.test(bar.items[1]) && /last run/i.test(bar.items[2]) && bar.icons, JSON.stringify(bar.items));
  check("they sit on one row at 1400 px", bar.oneRow);

  console.log("\nAdvanced filter");
  const scope = () => page.evaluate(() => [...document.querySelectorAll(".cd-fbar span")].map((s) => s.textContent).find((t) => /answers? ·/.test(t)));
  const before = await scope();
  const advBtn = page.locator(".cd-fbtn", { hasText: "Advanced filter" });
  check("the bar has “Advanced filter”, not “More filters”", (await advBtn.count()) === 1 && (await page.locator(".cd-fbtn", { hasText: "More filters" }).count()) === 0);
  await advBtn.click();
  const pop = await page.evaluate(() => { const p = document.querySelector(".cd-adv"); const r = p.getBoundingClientRect(); return { w: Math.round(r.width), inside: r.left >= 0 && r.right <= innerWidth, join: p.querySelector(".cd-adv-joinbtn")?.textContent.trim(), rows: p.querySelectorAll(".cd-adv-rule").length }; });
  check("it opens on screen with And and one empty rule", pop.inside && pop.w >= 500 && pop.join === "And" && pop.rows === 1, JSON.stringify(pop));
  await page.click(".cd-adv-col .cd-adv-field");
  const cols = await page.evaluate(() => [...document.querySelectorAll(".cd-adv-col .cd-adv-opt")].map((b) => b.textContent.trim()));
  check("the columns are listed", ["Prompt", "Tag", "Prompt intent", "Prompt type", "Type of answer", "Brand", "Cited domain"].every((c) => cols.includes(c)) && cols.some((c) => /^Position of /.test(c)), cols.join(" | "));
  await page.locator(".cd-adv-opt", { hasText: /^Prompt$/ }).click();
  await page.locator(".cd-adv-input").fill("tv");
  await page.click(".cd-adv-apply");
  await page.waitForTimeout(300);
  const after = await scope();
  const label = (await advBtn.textContent()).replace(/\s+/g, " ");
  check("Apply filters the answers", before !== after && /^1 answer · 1 prompt$/.test(after || ""), `${before} → ${after}`);
  check("the button counts the rule", /1 rule/.test(label), label);
  await page.locator(".cd-btn", { hasText: "Reset filters" }).click();
  await page.waitForTimeout(300);
  check("Reset filters brings every answer back", (await scope()) === before, await scope());
} finally {
  await context.close();
  rmSync(PROFILE_DIR, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
