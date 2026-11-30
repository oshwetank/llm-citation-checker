/*
 * campaign-switch-ui.test.mjs — picking a campaign from the menu while a
 * run's capture is refreshing the page (ISM-02), and the dashboard's request
 * reuse (ISM-03), 1.0.9.
 *
 * ISM-02: a refresh after a capture used to set a page-wide flag for as long
 * as it waited; a campaign picked meanwhile, if it was the running one, was
 * never drawn: the old page stayed, dimmed, under the new one's name.
 * ISM-03: a dashboard request that had already come back was reused for 3 s,
 * so a draw just after a run ended could show the rows from before it.
 * Run: node test/campaign-switch-ui.test.mjs
 */
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-campaign-switch-test";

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
} catch (err) { console.log(`\ncampaign-switch-ui: CANNOT RUN — playwright is not installed. ${err.message}`); process.exit(1); }

const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false, viewport: { width: 1280, height: 900 },
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});

try {
  // ChatGPT's page loads, but its answer never comes: the run stays going.
  await context.route(/^https:\/\/chatgpt\.com\//, (route) => {
    if (/\/backend-api\//.test(route.request().url())) return; // left hanging
    return route.fulfill({ status: 200, contentType: "text/html", body: `<body><div id="prompt-textarea" contenteditable="true"></div><button id="composer-submit-button">send</button></body>` });
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await helper.waitForTimeout(800);
  const ask = (msg) => helper.evaluate((m) => new Promise((res) => chrome.runtime.sendMessage(m, (r) => res(r))), msg);

  const mk = async (name, brand) => {
    const r = await ask({ type: "geo-profile-save", profile: { name, brand: { name: brand, url: `https://${brand.toLowerCase()}.example` }, engines: ["chatgpt"], locked: true } });
    await ask({ type: "geo-prompt-save", prompt: { profileId: r.profile.id, text: `best ${brand} phone` } });
    return r.profile.id;
  };
  const A = await mk("Running one", "Kovo");
  const B = await mk("Other one", "Zento");
  const run = await ask({ type: "geo-run-start", profileId: A, skipAuthCheck: true });
  check("campaign A's run starts", run && run.ok, JSON.stringify(run));

  const page = await context.newPage();
  const pick = (name) => page.evaluate((name) => {
    document.getElementById("cpPick").click();
    [...document.querySelectorAll(".cp-pick-menu .cp-pick-item")].find((b) => b.textContent.includes(name)).click();
  }, name);
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('[data-tab="loader"]')?.click());
  await page.waitForFunction(() => document.getElementById("cpHead"), null, { timeout: 15000 }).catch(async () => { console.log("NO HEAD:", await page.evaluate(() => (document.querySelector("#loader") || document.body).innerText.slice(0, 600))); });
  if ((await page.getAttribute("#cpHead", "data-profile-id")) !== B) await pick("Other one");
  await page.waitForFunction((id) => document.getElementById("cpHead")?.dataset.profileId === id, B, { timeout: 15000 });
  await page.waitForTimeout(2500); // the run's status poll has seen A running

  console.log("\nPick the running campaign while a capture's refresh is waiting");
  // That refresh waits on the project list: slowed so the pick lands inside it.
  await page.evaluate(() => {
    const orig = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (msg, ...rest) => (msg && msg.type === "project-list")
      ? new Promise((r) => setTimeout(r, 3000)).then(() => orig(msg, ...rest))
      : orig(msg, ...rest);
  });
  await helper.evaluate(() => chrome.runtime.sendMessage({ type: "new-capture" }).catch(() => {}));
  await page.waitForTimeout(900);
  await pick("Running one");
  await page.waitForTimeout(4500);
  const head = await page.evaluate(() => { const h = document.getElementById("cpHead"); return h && { id: h.dataset.profileId, switching: h.classList.contains("cp-switching"), name: (document.getElementById("cpName") || {}).textContent }; });
  check("the running campaign's page is drawn", head && head.id === A, JSON.stringify(head));
  check("and it isn't left dimmed", head && !head.switching, JSON.stringify(head));

  console.log("\nThe dashboard's request");
  const counts = await page.evaluate(async () => {
    const m = await import("./campaignDash.js");
    let n = 0;
    const send = () => { n++; return new Promise((r) => setTimeout(() => r({ ok: false, error: "test" }), 300)); };
    const deps = { send, openCapture() {}, toast() {} };
    const box = document.createElement("div");
    document.body.append(box);
    m.resetCampaignDash();
    await Promise.all([m.renderCampaignDash(box, { id: "dash-test" }, deps), m.renderCampaignDash(box, { id: "dash-test" }, deps)]);
    const together = n;
    await m.renderCampaignDash(box, { id: "dash-test" }, deps);
    const after = n;
    const p = m.renderCampaignDash(box, { id: "dash-test" }, deps);
    m.forgetCampaignDashRequest();
    await Promise.all([p, m.renderCampaignDash(box, { id: "dash-test" }, deps)]);
    box.remove();
    m.resetCampaignDash();
    return { together, after, forgot: n };
  });
  check("two draws at once share one request", counts.together === 1, JSON.stringify(counts));
  check("a draw after it came back asks again", counts.after === 2, JSON.stringify(counts));
  check("after a run ends, the request in flight isn't reused", counts.forgot === 4, JSON.stringify(counts));

  await ask({ type: "loader-stop" });
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
