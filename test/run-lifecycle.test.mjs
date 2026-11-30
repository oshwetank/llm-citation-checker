/*
 * run-lifecycle.test.mjs — the run's start, Pause, Resume and Stop when they
 * land while the service worker is still waiting on Chrome (ISM-01, 1.0.9).
 *
 * Each case slows one Chrome call down inside the service worker, so the
 * click lands in the gap every time rather than by luck:
 *   - two starts at once: one run, the other refused, and the claim released
 *   - Pause, or Stop, while the next prompt's tab is being checked: unsent
 *   - two Resume clicks at once: each prompt sent once
 *   - Stop while Resume is opening a tab: that tab is closed
 * A stub ChatGPT page answers with a made-up answer stream.
 * Run: node test/run-lifecycle.test.mjs
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-run-lifecycle-test";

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
} catch (err) { console.log(`\nrun-lifecycle: CANNOT RUN — playwright is not installed. ${err.message}`); process.exit(1); }

const fixture = fs.readFileSync(path.join(HERE, "fixtures", "chatgpt-phone-under.txt"), "utf8");
const SSE_BODY = fixture.slice(fixture.indexOf("\n\n") + 2);
const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});

let sent = 0;   // run navigations that carry a prompt (…&lcfc=1)
let asked = 0;  // questions the stub page actually received
try {
  await context.route(/^https:\/\/chatgpt\.com\//, (route) => {
    const req = route.request();
    if (/\/backend-api\/(f\/)?conversation/.test(req.url())) { asked++; return route.fulfill({ status: 200, contentType: "text/event-stream", body: SSE_BODY }); }
    if (req.isNavigationRequest() && /[?&]lcfc=1/.test(req.url())) sent++;
    return route.fulfill({
      status: 200, contentType: "text/html",
      body: `<body>
      <div id="prompt-textarea" contenteditable="true"></div>
      <button id="composer-submit-button">send</button><div id="convo"></div>
      <script>
        const box = document.getElementById('prompt-textarea');
        document.getElementById('composer-submit-button').addEventListener('click', () => {
          const t = box.innerText.trim(); if (!t) return;
          box.innerHTML = '';
          const d = document.createElement('div'); d.setAttribute('data-message-author-role', 'user');
          d.textContent = t; document.getElementById('convo').appendChild(d);
          fetch('/backend-api/f/conversation', { method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'next', messages: [{ author: { role: 'user' }, content: { content_type: 'text', parts: [t] } }] }) }).then((r) => r.text());
        });
      </script></body>`,
    });
  });

  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extId}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(1000);
  const ask = (msg) => page.evaluate((m) => new Promise((res) => chrome.runtime.sendMessage(m, (r) => res(r))), msg);
  const wait = (ms) => page.waitForTimeout(ms);
  // Slows one chrome.* call in the service worker by `ms` (0 puts it back).
  const slow = (api, fn, ms) => sw.evaluate(([api, fn, ms]) => {
    const o = chrome[api];
    self.__orig = self.__orig || {};
    const key = `${api}.${fn}`;
    if (!self.__orig[key]) self.__orig[key] = o[fn];
    const orig = self.__orig[key];
    o[fn] = ms ? (...a) => new Promise((r) => setTimeout(r, ms)).then(() => orig.apply(o, a)) : orig;
  }, [api, fn, ms]);
  const runTabs = () => context.pages().filter((p) => p.url().startsWith("https://chatgpt.com/")).length;
  const untilIdle = async (ms) => {
    const dl = Date.now() + ms;
    while (Date.now() < dl) { await wait(1500); const s = await ask({ type: "loader-status" }); if (!s.running) return s; }
    return null;
  };
  const ONE = { platforms: ["chatgpt"], skipAuthCheck: true };

  console.log("Two starts at once");
  await slow("cookies", "getAll", 1500);
  const [a, b] = await Promise.all([
    ask({ type: "loader-start", prompts: ["which phone has the best camera"], options: { platforms: ["chatgpt"] } }),
    page.waitForTimeout(200).then(() => ask({ type: "loader-start", prompts: ["which phone has the best camera"], options: ONE })),
  ]);
  await slow("cookies", "getAll", 0);
  check("the start that came second, while the first checked sign-in, is refused", b && b.ok === false && b.busy === true, JSON.stringify(b));
  check("(the first one gave its own answer)", a && typeof a.ok === "boolean", JSON.stringify(a));
  const st0 = await ask({ type: "loader-status" });
  if (st0.running) { await ask({ type: "loader-stop" }); await wait(500); }
  check("no run was left behind by the second start", !(a && a.ok) ? !st0.running : true, JSON.stringify({ running: st0.running }));

  console.log("\nPause while the next prompt's tab is being checked");
  sent = 0; asked = 0;
  await slow("tabs", "get", 2500);
  const r1 = await ask({ type: "loader-start", prompts: ["best camera phone under thirty thousand"], options: ONE });
  check("after that, a run starts (the start claim was released)", r1 && r1.ok, JSON.stringify(r1));
  await wait(1300); // the leg is inside its tab check now
  await ask({ type: "loader-pause" });
  await wait(4000);
  check("the paused run sent nothing", sent === 0 && asked === 0, `sent ${sent}, asked ${asked}`);

  console.log("\nTwo Resume clicks at once");
  await slow("tabs", "get", 1000);
  await Promise.all([ask({ type: "loader-resume" }), ask({ type: "loader-resume" })]);
  await slow("tabs", "get", 0);
  const fin = await untilIdle(90000);
  check("the run finished", !!fin, "still running after 90 s");
  check("its one prompt was sent once, not twice", sent === 1 && asked === 1, `sent ${sent}, asked ${asked}`);

  console.log("\nStop while the next prompt's tab is being checked");
  sent = 0; asked = 0;
  await slow("tabs", "get", 2500);
  const r2 = await ask({ type: "loader-start", prompts: ["which phone charges fastest"], options: ONE });
  check("a run starts", r2 && r2.ok, JSON.stringify(r2));
  await wait(1300);
  await ask({ type: "loader-stop" });
  await wait(4000);
  await slow("tabs", "get", 0);
  check("the stopped run sent nothing", sent === 0 && asked === 0, `sent ${sent}, asked ${asked}`);

  console.log("\nStop while Resume is opening a tab");
  const r3 = await ask({ type: "loader-start", prompts: ["which phone has the best battery", "which phone is lightest"], options: ONE });
  check("a run starts", r3 && r3.ok, JSON.stringify(r3));
  await wait(300);
  await ask({ type: "loader-pause" });
  await wait(1500);
  // Its tabs closed while paused, so Resume has to open new ones.
  for (const p of context.pages().filter((p) => /^(https:\/\/chatgpt\.com\/|about:blank)/.test(p.url()) && p !== page)) await p.close().catch(() => {});
  await slow("tabs", "create", 1500);
  const resumed = ask({ type: "loader-resume" });
  await wait(600);
  await ask({ type: "loader-stop" });
  await resumed;
  await slow("tabs", "create", 0);
  await wait(2500);
  check("the tab Resume opened for the stopped run was closed", runTabs() === 0, `${runTabs()} ChatGPT tab(s) open`);
  const st = await ask({ type: "loader-status" });
  check("and the run stays stopped", !st.running, JSON.stringify({ running: st.running, paused: st.paused }));
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
