/*
 * campaign-dash-ui.test.mjs — the campaign dashboard in the real extension
 * (1.0.6): a seeded campaign (test/helpers/campaign-seed.mjs, two runs) opens
 * on the dashboard in the full tab, every page in its menu draws without an
 * error, the answers drawer opens and Escape closes it, answer search asks the
 * background, and the switch goes to the classic board and back.
 */
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { seedCampaign } from "./helpers/campaign-seed.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-campaign-dash-test";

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
  console.log(`\ncampaign-dash-ui: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

rmSync(PROFILE_BASE, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(PROFILE_BASE, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});

try {
  const { extId, seeded, seedPage } = await seedCampaign(context, path.join(HERE, "fixtures"));
  if (seeded.error) { console.log(`\ncampaign-dash-ui: CANNOT RUN — ${seeded.error}`); process.exit(1); }
  // The seed picks the classic board for the older tests; this one wants the default.
  await seedPage.evaluate(() => localStorage.removeItem("cito-board-mode"));
  await seedPage.close();
  console.log(`\nseeded: ${seeded.answers} answers, own brand "${seeded.own}", two runs`);

  const page = await context.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && /campaign dashboard/i.test(m.text())) errs.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForFunction(() => document.querySelector("#campaignResults .cdash"), null, { timeout: 15000 }).catch(() => {});

  console.log("\nthe dashboard is the default");
  check("a campaign's results open as the dashboard", await page.evaluate(() => !!document.querySelector("#campaignResults .cdash .cd-navi")));
  // 1.0.8: 1.0.7 builds the page off-screen first, and the switch was lost from its header.
  check("no Dashboard / Classic board switch (1.0.8: the dashboard is the only results view)", await page.evaluate(() => !document.querySelector(".cb-mode")));
  const nav = await page.$$eval(".cd-navi", (bs) => bs.map((b) => b.getAttribute("aria-label")));
  check("its menu lists every page (25 with Intent layers, 1.2.0)", nav.length === 25 && nav.includes("Prompts & fan-outs") && nav.includes("Cards, images & maps") && nav.includes("Intent layers"), nav.length);

  console.log("\nevery page");
  const bad = [];
  for (const label of nav) {
    await page.$eval(`.cd-navi[aria-label="${label}"]`, (el) => el.click());
    await page.waitForTimeout(60);
    const ok = await page.evaluate(() => {
      const t = document.querySelector("#campaignResults .cdash")?.textContent || "";
      return !!document.querySelector(".cd-h1") && !/NaN|undefined|\[object Object\]/.test(t);
    });
    if (!ok) bad.push(label);
  }
  check("each draws a heading and no NaN or object text", !bad.length, bad.join(", "));
  check("with no errors", !errs.length, errs.slice(0, 3).join(" | "));

  console.log("\nthe filters, with a real mouse");
  // 1.0.8: the filter bar's menus sat under their own click-away layer, so a
  // click on an option only closed the menu ("campaign filter is not working
  // at all"); a script's el.click() went straight through, so tests passed.
  await page.$eval('.cd-navi[aria-label="Overview"]', (el) => el.click());
  // 1.1.9: engines are chips on the filter row; the menus that are left are
  // checked with "Viewing as".
  const viewBtn = page.locator(".cd-fbar button", { hasText: "Viewing as" }).first();
  const before = (await viewBtn.textContent()).replace(/\s+/g, " ");
  await viewBtn.click();
  await page.locator(".cd-pop button.cd-opt").nth(1).click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const after = (await page.locator(".cd-fbar button", { hasText: "Viewing as" }).first().textContent()).replace(/\s+/g, " ");
  check("a click on a menu option changes the filter", after !== before, `${before} → ${after}`);
  await page.keyboard.press("Escape");
  await page.locator(".cd-fbar button", { hasText: "Viewing as" }).first().click();
  await page.locator(".cd-pop button.cd-opt").first().click({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press("Escape");
  const scopeNow = () => page.evaluate(() => [...document.querySelectorAll(".cd-fbar span")].map((s) => s.textContent).find((t) => /answers? ·/.test(t)) || "");
  const sc0 = await scopeNow();
  await page.locator(".cd-fbar .cd-fchip.on", { has: page.locator(".cd-edot") }).first().click();
  await page.waitForTimeout(300);
  const sc1 = await scopeNow();
  check("an engine chip, clicked, narrows the answers", sc1 !== sc0, `${sc0} → ${sc1}`);
  await page.locator(".cd-fbar .cd-fchip:not(.on)", { has: page.locator(".cd-edot") }).first().click();
  await page.waitForTimeout(300);
  check("and clicked again, puts them back", (await scopeNow()) === sc0, await scopeNow());

  console.log("\ntwo runs");
  await page.$eval('.cd-navi[aria-label="Overview"]', (el) => el.click());
  check("the trend opens at two runs", (await page.$$eval(".cd-gate", (x) => x.length)) > 0 && (await page.$$eval(".cd-gate.locked", (x) => x.length)) === 0);
  const stab = await page.$$eval(".cd-navi", (bs) => bs.map((b) => b.getAttribute("aria-label")).find((l) => /stab/i.test(l)));
  await page.$eval(`.cd-navi[aria-label="${stab}"]`, (el) => el.click());
  const tip = await page.$eval(".cd-gate.locked .cd-gatetip", (el) => el.textContent).catch(() => "");
  check("the flip rate waits for a third run, and says so", /3 runs\. It has 2 runs so far: run it once more\./.test(tip), tip);

  console.log("\nthe answers drawer");
  await page.$eval('.cd-navi[aria-label="Prompt rankings"]', (el) => el.click());
  await page.$eval(".cd-tr.click .cd-btn", (el) => el.click()).catch(() => {});
  check("a row's All engines button opens its answers", !!(await page.$(".cd-drawer")));
  await page.keyboard.press("Escape");
  check("Escape closes them", !(await page.$(".cd-drawer")));

  console.log("\na prompt opens Analyze, and Back finds the dashboard as it was left (1.0.9)");
  await page.$eval(".cd-tr.click .cd-lnk", (el) => el.click());
  await page.waitForFunction(() => document.querySelector(".panel.active")?.id === "analyze", null, { timeout: 8000 }).catch(() => {});
  check("a prompt opens its newest answer in Analyze", await page.evaluate(() => document.querySelector(".panel.active")?.id === "analyze"));
  await page.evaluate(() => document.querySelector(".analyze-context-back")?.click());
  await page.waitForTimeout(500);
  check("Back returns to Campaigns on the same page", await page.evaluate(() => document.querySelector(".panel.active")?.id === "loader" && document.querySelector(".cd-navi.on")?.getAttribute("aria-label") === "Prompt rankings"));
  await page.$eval(".cd-tr.click .cd-lnk", (el) => el.click());
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForTimeout(700);
  check("clicking Campaigns returns to it too", await page.evaluate(() => document.querySelector(".cd-navi.on")?.getAttribute("aria-label") === "Prompt rankings"));

  console.log("\nPrompts & fan-outs, the switch and the cited-page popup (1.0.9)");
  await page.$eval('.cd-navi[aria-label="Prompts & fan-outs"]', (el) => el.click());
  const fanRows = await page.$$eval(".cd-tbl .cd-tr:not(.th)", (r) => r.length);
  check("the fan-out map lists prompts", fanRows > 0, fanRows);
  check("it has the Type column and the filter", await page.evaluate(() => /Type/.test(document.querySelector(".cd-tr.th")?.textContent || "") && [...document.querySelectorAll(".cd-tab")].some((b) => /Informational/.test(b.textContent))));
  await page.$eval('.cd-navi[aria-label="Overview"]', (el) => el.click());
  check("the Overview has the Branded / Informational switch", await page.evaluate(() => [...document.querySelectorAll(".cd-tab")].filter((b) => /^(All prompts|Branded|Informational)/.test(b.textContent)).length === 3));
  await page.evaluate(() => [...document.querySelectorAll(".cd-tab")].find((b) => /^Informational/.test(b.textContent)).click());
  check("Informational shows its own cards", await page.evaluate(() => /Surfaced unprompted|No answers match/.test(document.querySelector("#campaignResults .cdash")?.textContent || "")));
  await page.evaluate(() => [...document.querySelectorAll(".cd-tab")].find((b) => /^All prompts/.test(b.textContent)).click());
  await page.$eval('.cd-navi[aria-label="Source analysis"]', (el) => el.click());
  check("Source analysis has Most-cited pages", await page.evaluate(() => /Most-cited pages/.test(document.querySelector("#campaignResults .cdash")?.textContent || "")));
  const hasPage = await page.$(".cd-tr.click .cd-lnk");
  if (hasPage) {
    await page.$eval(".cd-tr.click .cd-lnk", (el) => el.click());
    check("a cited page opens a full-screen popup", !!(await page.$(".cd-urlpop")));
    check("with an open-in-new-tab link", await page.evaluate(() => !!document.querySelector('.cd-urlpop a[target="_blank"]')));
    await page.keyboard.press("Escape");
    check("Escape closes it", !(await page.$(".cd-urlpop")));
  }

  console.log("\nanswer search");
  await page.$eval('.cd-navi[aria-label="Answer search"]', (el) => el.click());
  const word = String(seeded.competitors[0]);
  await page.fill("#ansq", word);
  await page.press("#ansq", "Enter");
  await page.waitForFunction(() => document.querySelectorAll(".cd-hit").length > 0, null, { timeout: 5000 }).catch(() => {});
  check("finds a rival's name in the answers", (await page.$$eval(".cd-hit", (x) => x.length)) > 0);

  // 1.0.8 (approved mockup https://claude.ai/artifact/TuYKCnmYRHXQjQAMw9bqNg):
  // one compact campaign bar, results straight under it, no classic board.
  console.log("\nthe campaign bar");
  const bar = await page.evaluate(() => {
    const head = document.getElementById("cpHead");
    const res = document.getElementById("campaignResults");
    return {
      headH: head ? head.offsetHeight : 0,
      gap: head && res ? Math.round(res.getBoundingClientRect().top - head.getBoundingClientRect().bottom) : -1,
      chips: document.querySelectorAll("#loader .geo-switcher").length,
      trash: /Recently deleted/.test(document.getElementById("loader").innerText),
      classic: !!document.querySelector(".cb-mode") || [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Classic board"),
    };
  });
  check("the bar is one row, and the results start right under it", bar.headH < 220 && bar.gap >= 0 && bar.gap < 40, JSON.stringify(bar));
  check("no row of campaign chips and no Recently deleted card on the page", !bar.chips && !bar.trash, JSON.stringify(bar));
  check("no classic board and no switch to it", !bar.classic);
  await page.click("#cpPick");
  const menu = await page.evaluate(() => (document.querySelector(".cp-pick-menu:not([hidden])") || {}).innerText || "");
  check("the campaign's name opens a menu: campaigns, New, Import", /Your campaigns/i.test(menu) && /New campaign/.test(menu) && /Import/.test(menu), menu.slice(0, 200));
  await page.keyboard.press("Escape");
  check("Escape closes it", await page.evaluate(() => !document.querySelector(".cp-pick-menu:not([hidden])")));
} finally {
  await context.close();
}

console.log(failures ? `\n${failures} failing` : "\nall passed");
process.exit(failures ? 1 : 0);
