/*
 * Popup speed fixes (19 Dec 2026). Run: node test/popup-speed.test.mjs
 *
 * Opening the toolbar popup loaded about 2.4 MB of scripts, of which the
 * campaign board, the campaign dashboard (with its 185 KB template) and the
 * 150 KB list of throwaway-mail domains came to ~610 KB that most opens never
 * use. They now load on first use. Each check below failed on 1.2.0:
 *  - those modules were fetched and run on every popup open;
 *  - 13 rules used `transition: all`, which animates any property a state
 *    changes, layout ones included;
 *  - the AI download bar grew by width (a re-layout per step), not transform.
 * The places they are used still work: campaign-dash-ui, campaign-view-ui and
 * tour-once (the email Save) run them.
 */
import { fileURLToPath } from "node:url";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
// A fresh folder per run (HANDOFF rule 9).
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-popup-speed-test";
let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nStylesheets");
const uiDir = path.join(EXT_PATH, "ui");
const alls = [];
for (const f of readdirSync(uiDir).filter((n) => n.endsWith(".css"))) {
  readFileSync(path.join(uiDir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).split("\n")
    .forEach((l, i) => { if (/transition(-property)?\s*:\s*all\b/.test(l)) alls.push(`${f}:${i + 1}`); });
}
check("no rule animates `all` properties", alls.length === 0, alls.join(", "));

let chromium;
try {
  const req = await import("node:module").then((m) => m.createRequire(import.meta.url));
  let pw = null;
  for (const c of ["playwright", "/opt/node22/lib/node_modules/playwright/index.js"]) { try { pw = req(c); break; } catch (_) { /* next */ } }
  if (!pw) throw new Error("playwright not resolvable");
  chromium = pw.chromium;
} catch (err) { console.log(`\npopup-speed: CANNOT RUN — ${err.message}`); process.exit(1); }

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false, args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const page = await context.newPage();
  // The toolbar popup's size (manifest default_popup).
  await page.setViewportSize({ width: 540, height: 600 });
  // Every script the page runs, as the debugger sees it parsed (resource
  // timing leaves out an extension's own module files).
  const cdp = await context.newCDPSession(page);
  const loaded = [];
  cdp.on("Debugger.scriptParsed", (e) => { if (e.url.startsWith("chrome-extension://")) loaded.push(new URL(e.url).pathname); });
  await cdp.send("Debugger.enable");
  await page.goto(`chrome-extension://${extId}/ui/panel.html`);
  await page.waitForSelector(".nav-tab", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);

  console.log("\nPopup open");
  check("the popup drew its tabs", loaded.some((p) => p.endsWith("/ui/panel.js")), loaded.length);
  for (const mod of ["/ui/campaignDash.js", "/ui/campaignDashTemplate.js", "/ui/dcRender.js", "/ui/campaignView.js", "/src/lib/disposableDomains.js", "/src/lib/emailCheck.js"]) {
    check(`${mod} waits until it is used`, !loaded.includes(mod));
  }

  console.log("\nDownload bar");
  const bar = await page.evaluate(() => {
    const box = document.createElement("div");
    box.className = "ai-progress";
    box.innerHTML = "<i></i>";
    document.body.append(box);
    const cs = getComputedStyle(box.querySelector("i"));
    const out = { prop: cs.transitionProperty };
    box.remove();
    return out;
  });
  check("the fill animates transform, not width", bar.prop === "transform", bar.prop);
  const src = ["modelSwitches.js", "aiSettings.js"].map((f) => readFileSync(path.join(uiDir, f), "utf8")).join("\n");
  check("the bars set a scale, not a width", !/h\("i", \{ style: `width:/.test(src) && /scaleX\(/.test(src));
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
