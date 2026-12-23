/*
 * brand-brief-run.test.mjs — the brand brief's question, really asked (1.4.0).
 *
 * A stub ChatGPT page answers the brief. Its reply must reach the setup
 * dialog and then be gone: until this it stayed in the store as an ordinary
 * answer, and every brand in it counted in History and the Dashboard.
 *   - asked in a temporary chat, so the account's memory never holds it;
 *     once more in an ordinary chat if that gets no reply;
 *   - the reply is read, the capture, the run and the notice don't stay;
 *   - an ordinary question asked afterwards is stored as always;
 *   - what is kept goes with the brand's last campaign.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-brand-brief-run-test";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
let chromium;
try {
  const req = createRequire(import.meta.url);
  let pw = null;
  for (const c of ["playwright", "/opt/node22/lib/node_modules/playwright/index.js"]) { try { pw = req(c); break; } catch (_) { /* next */ } }
  if (!pw) throw new Error("playwright not resolvable");
  chromium = pw.chromium;
} catch (err) { console.log(`\nbrand-brief-run: CANNOT RUN — playwright is not installed. ${err.message}`); process.exit(1); }

const REPLY = JSON.stringify({ brand: "Fig Orchard", website: "figorchard.in", otherNames: ["Fig & Orchard Co"], notToConfuse: [], productLines: ["Dew Drops"], categories: [{ category: "Lotions", competitors: [{ name: "Quincy", website: "quincymeadows.com", otherNames: ["Quincy SkinJoy"] }] }] });
let n = 0;
const sse = (q, a) => {
  const id = ++n;
  const ev = (o) => `event: delta\ndata: ${JSON.stringify(o)}\n\n`;
  const msg = (mid, role, text) => ({ v: { message: { id: mid, author: { role }, status: "finished_successfully", end_turn: true, content: { content_type: "text", parts: [text] } }, conversation_id: `conv-${id}` } });
  return ev(msg(`user-${id}`, "user", q)) + ev(msg(`reply-${id}`, "assistant", a)) + "data: [DONE]\n\n";
};
const context = await chromium.launchPersistentContext(`${PROFILE_BASE}-${Date.now()}`, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
let navs = [], blockTemp = false;
try {
  await context.route(/^https:\/\/chatgpt\.com\//, (route) => {
    const req = route.request();
    if (/\/backend-api\/(f\/)?conversation$/.test(req.url())) {
      const q = JSON.parse(req.postData()).messages[0].content.parts[0];
      return route.fulfill({ status: 200, contentType: "text/event-stream", body: sse(q, /reference facts/.test(q) ? REPLY : "Zento and Kovo make good lamps for reading at night.") });
    }
    if (req.isNavigationRequest()) {
      navs.push(req.url());
      if (blockTemp && /temporary-chat=true/.test(req.url())) return route.abort();
    }
    return route.fulfill({ status: 200, contentType: "text/html", body: `<body>
      <div id="prompt-textarea" contenteditable="true"></div><button id="composer-submit-button">send</button><div id="convo"></div>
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
      </script></body>` });
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${sw.url().split("/")[2]}/ui/panel.html?mode=tab`);
  await page.waitForTimeout(1000);
  const ask = (msg) => page.evaluate((m) => new Promise((res) => chrome.runtime.sendMessage(m, (r) => res(r))), msg);
  const count = () => page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open("lcfc"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const out = {};
    for (const s of ["raw", "derived", "runs"]) out[s] = await new Promise((res) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => res(r.result); });
    // The demo answer every fresh install opens with isn't ours.
    out.derived -= await new Promise((res) => { const r = db.transaction("derived").objectStore("derived").getAllKeys(); r.onsuccess = () => res(r.result.filter((k) => /^demo-/.test(k)).length); });
    db.close();
    return out;
  });
  const until = async (fn, ms) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await page.waitForTimeout(1000); } return null; };
  const brand = { name: "figorchard", url: "figorchard.in" };
  const brief = async () => {
    const s = await ask({ type: "brand-brief-start", brand, rivals: ["Quincy Meadows"], engines: ["chatgpt"], skipAuthCheck: true });
    if (!s || !s.ok) return { s };
    const st = await until(async () => { const r = await ask({ type: "brand-brief-status", runId: s.runId }); return r.running ? null : r; }, 150000);
    return { s, st };
  };

  console.log("The brief, asked");
  const a = await brief();
  const data = a.st && a.st.replies[0] && a.st.replies[0].data;
  check("its reply reaches the dialog", data && data.brand === "Fig Orchard" && data.categories[0].competitors[0].otherNames[0] === "Quincy SkinJoy", JSON.stringify(a));
  check("asked in a temporary chat", navs.length >= 1 && navs.filter((u) => /lcfc=1/.test(u)).every((u) => /[?&]temporary-chat=true/.test(u)), navs.map((u) => u.slice(0, 60)).join(" "));
  await page.waitForTimeout(3000);
  const c1 = await count();
  check("nothing of it stays: no answer, no raw copy, no run", c1.raw === 0 && c1.derived === 0 && c1.runs === 0, JSON.stringify(c1));

  console.log("\nA temporary chat that doesn't open");
  blockTemp = true; navs = [];
  await page.waitForTimeout(500);
  const b = await brief();
  check("it is asked once more in an ordinary chat", b.st && b.st.replies[0] && b.st.replies[0].data && navs.some((u) => /lcfc=1/.test(u) && !/temporary-chat/.test(u)), JSON.stringify({ st: b.st, navs: navs.length }));
  await page.waitForTimeout(3000);
  const c2 = await count();
  check("and still nothing stays", c2.raw === 0 && c2.derived === 0 && c2.runs === 0, JSON.stringify(c2));
  blockTemp = false;

  console.log("\nAn ordinary question afterwards");
  navs = [];
  const r = await ask({ type: "loader-start", prompts: ["which reading lamp is best"], options: { platforms: ["chatgpt"], skipAuthCheck: true } });
  check("a run starts", r && r.ok, JSON.stringify(r));
  await until(async () => { const s = await ask({ type: "loader-status" }); return !s.running; }, 90000);
  const c3 = await count();
  check("is stored as always, in an ordinary chat", c3.derived === 1 && c3.runs === 1 && !navs.some((u) => /temporary-chat/.test(u)), JSON.stringify(c3));

  console.log("\nKept, then deleted");
  const saved = await ask({ type: "geo-profile-save", profile: { name: "Fig", brand } });
  await ask({ type: "brand-brief-keep", brand, at: Date.now(), site: null, replies: a.st.replies, picks: {} });
  check("the brand's next campaign can start from it", !!(await ask({ type: "brand-brief-kept", brand })).kept);
  check("another brand can't", !(await ask({ type: "brand-brief-kept", brand: { name: "Alder", url: "alder.example" } })).kept);
  await ask({ type: "geo-profile-delete", id: saved.profile.id });
  check("it goes with the brand's last campaign, even on the day it was asked", !(await ask({ type: "brand-brief-kept", brand })).kept);
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
