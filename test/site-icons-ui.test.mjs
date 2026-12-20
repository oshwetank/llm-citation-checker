/*
 * Site and brand icons in the panel (1.2.1). Run: node test/site-icons-ui.test.mjs
 *
 * On a ChatGPT answer: each cited site in Analyze shows its icon from Google's
 * icon service, brands show a letter badge, the name's text stays the name
 * (the badge letter is CSS, not text), and with icons off in Settings →
 * Display no icon is asked for. Google's icon service is answered by the test
 * itself (a 64px PNG), so it runs without the network.
 */
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-site-icons-test";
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
} catch (err) { console.log(`\nsite-icons-ui: CANNOT RUN — ${err.message}`); process.exit(1); }

// A 64×64 PNG: a real icon's size (Google's "no icon" globe is 16px).
const PNG64 = await (async () => {
  const zlib = await import("node:zlib");
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const b of buf) x = t[(x ^ b) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(64, 0); ihdr.writeUInt32BE(64, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = Buffer.alloc(64 * (1 + 64 * 3)); for (let y = 0; y < 64; y++) rows[y * 193] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
})();

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false, args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  // Google's icon service, answered here and counted.
  const cdp = await context.newCDPSession(page);
  let asked = 0;
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "https://t3.gstatic.com/faviconV2*" }] });
  cdp.on("Fetch.requestPaused", (e) => { asked++; cdp.send("Fetch.fulfillRequest", { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "image/png" }], body: PNG64.toString("base64") }).catch(() => {}); });

  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.evaluate(() => localStorage.setItem("cito-tour-seen", "1"));
  const msg = (m) => page.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  const raw = readFileSync(path.join(HERE, "fixtures", "chatgpt-phone-under.txt"), "utf8");
  const reqBody = JSON.stringify({ messages: [{ author: { role: "user" }, content: { parts: ["best smartphone under 50000"] } }] });
  const res = await msg({ type: "raw-conversation", payload: { raw, reqBody, pageUrl: "https://chatgpt.com/", capturedAt: Date.now() } });
  const open = async () => {
    await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab&capture=${res.captureId}`);
    await page.waitForSelector(".at-glance-page", { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
  };
  await open();

  console.log("\nIcons on");
  const on = await page.evaluate(() => ({
    pages: [...document.querySelectorAll(".at-glance-page .at-site-chip")].map((c) => ({ text: c.textContent, img: !!c.querySelector(".si.has-img > img[src^='https://t3.gstatic.com/faviconV2']") })),
    brands: [...document.querySelectorAll(".at-glance-brand")].map((b) => ({ name: b.getAttribute("data-focus-brand"), text: b.querySelector(".at-glance-name")?.textContent, badge: !!b.querySelector(".at-glance-name .si[data-l]") })),
    sites: [...document.querySelectorAll(".site-name")].map((n) => !!n.querySelector(".si")),
  }));
  check("Pages cited lists pages", on.pages.length > 0, on.pages.length);
  check("each cited site shows its icon from Google's icon service", on.pages.every((p) => p.img), JSON.stringify(on.pages));
  check("the site's text is just its address", on.pages.every((p) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(p.text)), JSON.stringify(on.pages.map((p) => p.text)));
  check("every brand has an icon or a letter badge", on.brands.length > 0 && on.brands.every((b) => b.badge), JSON.stringify(on.brands));
  check("a brand's text is just its name (the letter is CSS)", on.brands.every((b) => b.text === b.name), JSON.stringify(on.brands.filter((b) => b.text !== b.name)));
  check("every domain in Every domain it read has its icon", on.sites.length > 0 && on.sites.every(Boolean), JSON.stringify(on.sites));
  check("the icons were asked for", asked > 0, asked);

  console.log("\nIcons off (Settings → Display)");
  await page.evaluate(() => document.querySelector('[data-tab="about"]')?.click());
  await page.waitForSelector('#dsIcons [data-value="off"]', { timeout: 10000 }).catch(() => {});
  const hasSwitch = await page.evaluate(() => !!document.querySelector('#dsIcons [data-value="off"]'));
  check("Settings → Display has the icons switch", hasSwitch);
  // The Display block sits in a closed section: pressed as a person would after opening it.
  if (hasSwitch) await page.evaluate(() => document.querySelector('#dsIcons [data-value="off"]').click());
  check("turning it off is remembered", await page.evaluate(() => localStorage.getItem("cito-site-icons") === "off" && document.documentElement.getAttribute("data-icons") === "off"));
  asked = 0;
  await open();
  const off = await page.evaluate(() => ({ imgs: document.querySelectorAll(".si > img").length, badges: document.querySelectorAll(".si[data-l]").length }));
  check("no icon is asked for", asked === 0 && off.imgs === 0, `${asked} requests, ${off.imgs} images`);
  check("letter badges stay", off.badges > 0, off.badges);
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
