/*
 * aio-own-search-ui.test.mjs — an AI Overview on a Google search you made
 * yourself is saved (1.0.10).
 *
 * Reported by the owner: "in a normal Google search … there was AIO within
 * the SERP result, but the tool is not able to pick that up" (1.0.8 read
 * overviews only on a campaign run's searches). A mock www.google.com/search
 * page writes the box in (<div data-scope-id="turn" data-aioc>, the shape of
 * test/aio-stream.test.mjs) part first, the rest a moment later, as Google
 * streams it. Checks: one "aio" record with the whole answer and its
 * sources; opening the page again adds no second copy; the Images results
 * and a page with no overview save nothing (no "no overview" record either:
 * that finding is a campaign's, not your browsing's).
 */
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-aio-own-search-ui-test";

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
  console.log(`\naio-own-search: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

const chip = (site, n) => `<span class="notranslate"><a aria-label="${site}" href="https://${site.toLowerCase()}.example/x"></a><button aria-label="${site} (+${n}) – related results"><span>${site}</span><span> +${n}</span></button></span>`;
const FIRST = `<div data-subtree="aimc"><div><span>Good sneakers for men under ₹2,000 include the </span><strong>Rivet Low</strong><span> and the Pacer Mesh.</span></div></div>`;
const FULL = `<div data-subtree="aimc"><div><span>Good sneakers for men under ₹2,000 include the </span><strong>Rivet Low</strong><span> and the Pacer Mesh.</span>${chip("Threadly", 1)}</div>
<ul><li><strong>Rivet Low:</strong> An all-white casual sneaker, light for all-day wear.</li>
<li><strong>Pacer Mesh:</strong> A breathable mesh trainer, rated well for comfort.</li></ul>
<div>Users on Threadly agree that Rivet offers solid value in this budget.</div>
<ul class="hJYS7c"><li><div><a aria-label="Best budget pair? : r/Kicks - Threadly" href="https://www.threadly.example/r/Kicks/best_budget_pair/"><span>Threadly</span><div>Best budget pair? : r/Kicks - Threadly</div></a><div>Value: commenters recommend the Rivet Low.</div></div></li>
<li><div><a aria-label="Sneakers under 2000 | Stride Store" href="https://shop.stride.example/under-2000">Stride Store Sneakers under 2000</a></div></li></ul></div>`;
// 1.1.9: Google's box with no overview in it, only ads and a carousel.
const ADS_ONLY = `<!doctype html><html><head><title>q - Google Search</title></head><body><div id="search">
  <div class="CKgc1d" data-scope-id="turn" data-aioc="abp_y"><div role="heading">Sponsored</div>
  <div class="pla"><a href="https://shop.stride.example/p/1">Stride Pacer Mesh Running Shoe</a><span>₹2,499</span><span>Stride Store</span></div>
  <div class="pla"><a href="https://kicks.example/p/2">Rivet Low Trainer for Men</a><span>₹1,899</span><span>Kicks Mart</span></div></div>
  <div class="r">An organic result</div></div></body></html>`;
const PAGE = (withOverview) => `<!doctype html><html><head><title>q - Google Search</title></head><body><div id="search">
  <div class="r">An organic result</div>
  ${withOverview ? `<div class="CKgc1d" data-scope-id="turn" data-aioc="abp_x"><div role="heading">AI Overview</div><div id="slot"></div></div>
  <script>
    document.getElementById("slot").innerHTML = ${JSON.stringify(FIRST)};
    setTimeout(() => { document.getElementById("slot").innerHTML = ${JSON.stringify(FULL)}; }, 1500);
  </script>` : ""}
  <div class="r">More results</div></div></body></html>`;

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  await context.route(/^https:\/\/www\.google\.com\//, (route) => {
    const u = new URL(route.request().url());
    if (u.pathname !== "/search") return route.fulfill({ status: 204, body: "" });
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: u.searchParams.get("q") === "ads only here" ? ADS_ONLY : PAGE(u.searchParams.get("q") !== "no overview here") });
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const tab = await context.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e)));
  await tab.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await tab.evaluate(() => localStorage.setItem("cito-tour-seen", "1"));
  await tab.waitForTimeout(800);
  const msg = (m) => tab.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  const aio = async () => ((((await msg({ type: "get-records" })) || {}).records || []).filter((r) => r.platform === "aio"));
  const search = async (q, extra = "") => {
    const g = await context.newPage();
    await g.goto(`https://www.google.com/search?q=${encodeURIComponent(q)}&hl=en&gl=in${extra}`);
    await g.waitForTimeout(8000);
    return g;
  };

  console.log("\na search of your own with an AI Overview");
  const g = await search("best sneakers for men under 2000");
  const recs = await aio();
  check("one AI Overviews record", recs.length === 1, recs.length);
  const r = (recs[0] && ((await msg({ type: "get-record", captureId: recs[0].captureId })) || {}).record) || {};
  check("its question", r.userPrompt === "best sneakers for men under 2000", r.userPrompt);
  check("the whole answer, not the part written first", /\*\*Rivet Low\*\*/.test(r.answerText || "") && /Rivet offers solid value/.test(r.answerText || ""), (r.answerText || "").slice(-160));
  const urls = (r.sources || []).map((s) => s.url);
  check("its sources", urls.includes("https://www.threadly.example/r/Kicks/best_budget_pair/") && urls.includes("https://shop.stride.example/under-2000"), JSON.stringify(urls));
  check("not tied to any campaign", !r.projectId && !r.runId);

  console.log("\nthe same page again");
  await g.reload();
  await g.waitForTimeout(8000);
  await g.close();
  check("opening it again adds no second copy", (await aio()).length === 1, (await aio()).length);

  console.log("\npages without one");
  await (await search("best sneakers for men under 2000", "&udm=2")).close();
  check("the Images results save nothing", (await aio()).length === 1);
  await (await search("no overview here")).close();
  check("a results page with no overview saves nothing", (await aio()).length === 1, (await aio()).length);
  console.log("\na box with only ads and a carousel in it (1.1.9)");
  await (await search("ads only here")).close();
  await tab.waitForTimeout(4000);
  const adRecs = (await aio()).filter((x) => x.userPrompt === "ads only here");
  const adFull = await Promise.all(adRecs.map(async (x) => ((await msg({ type: "get-record", captureId: x.captureId })) || {}).record || {}));
  check("no ad or carousel saved as an AI Overview", adFull.every((x) => !/Stride Pacer|Rivet Low Trainer|Sponsored/.test(x.answerText || "") && !(x.sources || []).length && (x.platformSpecific || {}).overview !== "shown"), JSON.stringify(adFull.map((x) => [(x.platformSpecific || {}).overview, (x.answerText || "").slice(0, 60)])));
  check("no page error", !errors.length, errors.slice(0, 2).join(" | "));
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
