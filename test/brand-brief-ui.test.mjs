/*
 * brand-brief-ui.test.mjs — names and the brand brief, in the real panel (1.4.0).
 *
 * On a locked campaign seeded from the fixtures:
 *   1. a rival saved under a longer name than the answers use is offered its
 *      short name on the board; "Yes, count it" adds it, logged, and it isn't
 *      offered again;
 *   2. setup lists every brand's other names and adds one typed in;
 *   3. the brand brief: the engines' replies (stubbed here: a test can't sign
 *      in to them) are listed with their sources, a rival one engine named
 *      starts unticked, and "Use this brief" puts the picks into the campaign.
 *
 * On 1.3.0 none of this exists.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { seedCampaign } from "./helpers/campaign-seed.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-brand-brief-ui-test";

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
  console.log(`\nbrand-brief-ui: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  const { extId, seeded, seedPage } = await seedCampaign(context, path.join(HERE, "fixtures"));
  if (seeded.error) { console.log(`\nbrand-brief-ui: CANNOT RUN — ${seeded.error}`); process.exit(1); }
  await seedPage.close();

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.evaluate(() => { localStorage.setItem("cito-tour-seen", "1"); localStorage.setItem("cito-board-mode", "classic"); });
  await page.waitForTimeout(1000);
  const msg = (m) => page.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  const profile = async () => ((await msg({ type: "geo-profile-list" })).profiles || [])[0];
  const openBoard = async () => { await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click()); await page.waitForTimeout(2500); };

  // A rival saved under a longer name than the answers write.
  let p = await profile();
  const board0 = await msg({ type: "campaign-board", profileId: p.id });
  const short = ((board0.suggested || [])[0] || {}).name;
  if (!short) { console.log("\nbrand-brief-ui: CANNOT RUN — the fixtures name no other brand"); process.exit(1); }
  const longName = `${short} Goodness`;
  await msg({ type: "geo-profile-save", profile: { ...p, competitors: [{ name: longName, url: "" }] } });

  console.log(`\n1. "Is ${short} the same brand as ${longName}?"`);
  await page.evaluate(() => document.querySelector('[data-tab="analyze"]')?.click());
  await openBoard();
  const offered = await page.evaluate(() => [...document.querySelectorAll("#cbNames .cb-name-sugg")].map((li) => li.querySelector(".cb-name-q").textContent));
  check("the board asks about the short name", offered.some((t) => t.includes(short) && t.includes(longName)), JSON.stringify(offered));
  await page.evaluate((s) => { const li = [...document.querySelectorAll("#cbNames .cb-name-sugg")].find((x) => x.querySelector(".cb-name-q b")?.textContent === s); li?.querySelector(".btn.primary")?.click(); }, short);
  await page.waitForTimeout(2500);
  p = await profile();
  const rival = p.competitors.find((c) => c.name === longName);
  check("yes adds it to that rival", rival && (rival.aliases || []).includes(short), JSON.stringify(rival));
  check("the campaign stays locked, and the change is logged", p.locked && (p.changes || []).some((c) => c.kind === "name-added" && c.name === short));
  const offered2 = await page.evaluate(() => [...document.querySelectorAll("#cbNames .cb-name-q b:first-child")].map((b) => b.textContent));
  check("it isn't offered again", !offered2.includes(short), offered2.join(", "));
  const board1 = await msg({ type: "campaign-board", profileId: p.id });
  check("the rival is counted under its new name", (board1.brands || []).some((b) => b.name === longName));

  console.log("\n2. other names in setup");
  await page.waitForSelector("#cpHead .cp-more", { timeout: 20000 });
  await page.click("#cpHead .cp-more");
  await page.click('#cpHead button:has-text("Edit setup")');
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelector("#csNames").open = true; });
  const namesSum = await page.textContent("#csNames summary");
  check("setup lists the names", /Other names \(1\)/.test(namesSum) && (await page.evaluate((s) => [...document.querySelectorAll("#csNames .cs-name-chip")].some((c) => c.textContent.includes(s)), short)), namesSum);
  await page.fill("#cs-name-add-0", "Own Short");
  await page.press("#cs-name-add-0", "Enter");
  await page.waitForTimeout(1500);
  p = await profile();
  check("a name typed for your brand is saved", (p.brand.aliases || []).includes("Own Short"), JSON.stringify(p.brand));
  check("and the rival's names are kept", (p.competitors.find((c) => c.name === longName).aliases || []).includes(short));

  console.log("\n3. the brand brief");
  // The engines can't be asked from a test: their replies are stubbed, and
  // the site isn't allowed (so it is skipped, as when a user says no).
  await page.evaluate(() => {
    const real = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.permissions.contains = async () => false;
    chrome.permissions.request = async () => false;
    chrome.runtime.sendMessage = (m, cb) => {
      if (m && m.type === "brand-brief-start") { window.__briefAsked = m; return cb({ ok: true, runId: "r-test" }); }
      if (m && m.type === "brand-brief-status") {
        const cat = (list) => [{ category: "Body care", competitors: list }];
        return cb({ ok: true, running: false, replies: [
          { engine: "chatgpt", data: { brand: "Seeded Brand Co", otherNames: ["SB"], productLines: ["Body Mists"], categories: cat([{ name: "Rival One", url: "rivalone.com" }, { name: "Rival Two", url: "rivaltwo.com" }]) } },
          { engine: "gemini", data: { brand: "", otherNames: [], productLines: [], categories: cat([{ name: "Rival One", url: "rivalone.com" }]) } },
        ] });
      }
      return real(m, cb);
    };
  });
  await page.click("#csBrief");
  await page.waitForSelector("#bbStart", { timeout: 5000 });
  check("the brief says what it will do before anything happens", await page.evaluate(() => document.querySelectorAll(".bb-plan li").length === 3));
  await page.click("#bbStart");
  await page.waitForSelector("#bbUse", { timeout: 15000 });
  const asked = await page.evaluate(() => window.__briefAsked);
  check("it asked the engines picked, for this brand", asked && asked.brand && asked.brand.name === p.brand.name && Array.isArray(asked.engines) && asked.engines.length >= 1, JSON.stringify(asked));
  const items = await page.evaluate(() => [...document.querySelectorAll(".bb-item")].map((li) => ({ name: li.querySelector(".bb-name").textContent, on: li.querySelector("input").checked, src: [...li.querySelectorAll(".bb-src")].map((s) => s.textContent) })));
  const it = (n) => items.find((x) => x.name === n);
  check("each finding shows where it came from", it("Rival One") && it("Rival One").src.length === 2, JSON.stringify(items));
  check("a rival both engines named is ticked; one engine alone is not", it("Rival One").on && it("Rival Two") && !it("Rival Two").on);
  check("a short name starts unticked", it("SB") && !it("SB").on && it("Seeded Brand Co") && it("Seeded Brand Co").on);
  await page.click("#bbUse");
  await page.waitForTimeout(1500);
  p = await profile();
  check("Use this brief adds the ticked rival", p.competitors.some((c) => c.name === "Rival One" && c.url === "rivalone.com") && !p.competitors.some((c) => c.name === "Rival Two"), p.competitors.map((c) => c.name).join(", "));
  check("and the ticked names and product lines", (p.brand.aliases || []).includes("Seeded Brand Co") && !(p.brand.aliases || []).includes("SB") && (p.brand.lines || []).includes("Body Mists"), JSON.stringify(p.brand));
  check("the dialog is closed", await page.evaluate(() => !document.querySelector("#bbBackdrop")));

  check("no page errors", errors.length === 0, errors.join(" | "));
} finally {
  await context.close();
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
