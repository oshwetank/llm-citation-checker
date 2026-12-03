/*
 * aio-capture.test.mjs — the AI Overview on an ordinary Google results page,
 * captured by the real extension (1.0.9).
 *
 * Reported: "in a normal Google search … there was AIO within the SERP
 * result, but the tool is not able to pick that up". A mock
 * www.google.com/search page writes the overview in (test/helpers/
 * aio-block.mjs) part first, the rest a moment later, as Google streams it.
 * Checks: one record, engine "aio", the whole answer (not the part first
 * written), sources with real URLs; opening the page again adds no second
 * copy; an Images results page and a page with no overview capture nothing;
 * the Dashboard names the engine.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { aioBlock } from "./helpers/aio-block.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-aio-capture-test";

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
  console.log(`\naio-capture: CANNOT RUN — playwright is not installed. ${err.message}`);
  process.exit(1);
}

const BLOCK = aioBlock();
// The block's first sentence at once, the rest 1.5 s later.
const first = BLOCK.slice(0, BLOCK.indexOf("</strong>.</div>") + 16) + "</div></div>";
const PAGE = (withOverview) => `<!doctype html><html><body><div id="rso">
  <div><div role="heading" aria-level="1">AI Overview</div><div id="slot"></div></div>
  <div class="g"><a href="https://example.org/">An organic result</a></div></div>
  ${withOverview ? `<script>
    document.getElementById("slot").innerHTML = ${JSON.stringify(first)};
    setTimeout(() => { document.getElementById("slot").innerHTML = ${JSON.stringify(BLOCK)}; }, 1500);
  </script>` : ""}</body></html>`;

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
try {
  await context.route(/^https:\/\/www\.google\.com\//, (route) => {
    const u = new URL(route.request().url());
    if (u.pathname !== "/search") return route.fulfill({ status: 204, body: "" });
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: PAGE(u.searchParams.get("q") !== "no overview here") });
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
    await g.waitForTimeout(6500);
    return g;
  };

  console.log("\nan ordinary results page with an AI Overview");
  const g = await search("best sneakers for men under 2000");
  const recs = await aio();
  check("one AI Overview record", recs.length === 1, recs.length);
  const r = (recs[0] && ((await msg({ type: "get-record", captureId: recs[0].captureId })) || {}).record) || {};
  check("its question", r.userPrompt === "best sneakers for men under 2000", r.userPrompt);
  check("the whole answer, not the part written first", /Rivet offers solid value\.$/.test(r.answerText || "") && /\*\*Rivet Low\*\*/.test(r.answerText || ""), (r.answerText || "").slice(-120));
  check("its sources, with the real URLs", (r.sources || []).map((s) => s.url).join() === "https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/,https://shop.stride.example", JSON.stringify((r.sources || []).map((s) => s.url)));
  check("its product cards", (r.products || []).map((p) => p.name).join() === "Rivet Low,Pacer Mesh", JSON.stringify((r.products || []).map((p) => p.name)));

  console.log("\nthe same page again");
  await g.reload();
  await g.waitForTimeout(6500);
  await g.close();
  check("opening it again adds no second copy", (await aio()).length === 1, (await aio()).length);

  console.log("\npages without one");
  await (await search("best sneakers for men under 2000", "&udm=2")).close();
  check("the Images results capture nothing", (await aio()).length === 1);
  await (await search("no overview here")).close();
  check("a results page with no overview captures nothing", (await aio()).length === 1);

  console.log("\nthe Dashboard");
  await tab.reload();
  await tab.waitForTimeout(1500);
  const row = await tab.evaluate(() => [...document.querySelectorAll("#dashboard .db-row")].map((x) => x.textContent).find((t) => /best sneakers for men under 2000/.test(t)) || "");
  check("lists the question", !!row, row.slice(0, 120));
  const named = await tab.evaluate(() => [...document.querySelectorAll("#dashboard [aria-label], #dashboard [title]")].some((x) => /AI Overview/.test(x.getAttribute("aria-label") || x.getAttribute("title") || "")));
  check("and names the engine AI Overview", named);
  check("no page error", !errors.length, errors.slice(0, 2).join(" | "));
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
