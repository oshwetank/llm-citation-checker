/*
 * polish.test.mjs — the 1.3.0 polish, in a real browser: the full tab
 * (1280 × 900) and the popup (540 × 600).
 *
 * The owner approved seven changes from the polish mockup ("Build all
 * seven"):
 *   1. Capturing is a status with a pause button, on the right beside Share:
 *      green and "Capturing" while on, amber and "Paused" with a play button
 *      while not; its dot pulses when the state changes. The version left the
 *      header for About and the logo's tooltip.
 *   2. Universal actions are icons: Export is a download icon on the
 *      Dashboard; PDF and Raw data have an icon and keep their word (in the
 *      popup they are in the ⋯ menu); Remove has a trash can.
 *   3. A brand moment in the full tab after 6+ hours unused, never in the
 *      popup, never twice in a tab, never with Motion off.
 *   4. Motion: the Dashboard's numbers count up once per session; a removed
 *      row closes up and the Undo toast's line drains; Undo opens the row
 *      again; a new capture glows once; a page switch is a 150 ms fade.
 *   5. Six corner sizes; 16 between cards in the tab and 12 in the popup.
 *   6. The capture dot is green while on (it was grey: a later rule for the
 *      capture check's rows painted every .cap-dot).
 *   7. Panes that scroll keep their scrollbar's room; muted text is at least
 *      4.5:1 in both styles.
 *
 * On 1.2.1 this fails from the first section: the switch sits beside the
 * name, its dot is grey, and none of the rest exists.
 *
 * Prompts are made up; the answers come from the existing test fixtures.
 */
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(HERE, "..");
const FIXDIR = path.join(HERE, "fixtures");
const PROFILE_BASE = process.env.UI_TEST_PROFILE_DIR || "/tmp/citoskeleton-polish-test";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

console.log("\nthe brand moment's rule (no browser)");
{
  let src = "";
  try { src = readFileSync(path.join(EXT_PATH, "ui/intro-boot.js"), "utf8"); } catch (_) { /* not there before 1.3.0 */ }
  const g = {};
  vm.runInNewContext(src, { globalThis: g, Date, Number, isFinite, String });
  const I = g.CitoIntro;
  const now = 1_800_000_000_000, H = 3600e3;
  const base = { isTab: true, motion: "on", seen: false, now };
  check("plays in the tab after 6 hours unused", I && I.shouldPlay({ ...base, last: now - 7 * H }) === true);
  check("not after 5 hours", I && I.shouldPlay({ ...base, last: now - 5 * H }) === false);
  check("not on the very first open (the tour greets you)", I && I.shouldPlay({ ...base, last: null }) === false);
  check("not in the popup", I && I.shouldPlay({ ...base, isTab: false, last: now - 9 * H }) === false);
  check("not with Motion off", I && I.shouldPlay({ ...base, motion: "off", last: now - 9 * H }) === false);
  check("not twice in a tab", I && I.shouldPlay({ ...base, seen: true, last: now - 9 * H }) === false);
}

console.log("\nmuted text contrast (both styles, light)");
{
  const css = readFileSync(path.join(EXT_PATH, "ui/panel.css"), "utf8");
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
  const classic = vars(css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {"))));
  const sAt = css.indexOf(':root[data-style="studio"] {');
  const studio = vars(css.slice(sAt, css.indexOf("}", sAt)));
  for (const [name, v] of [["Classic", classic], ["Studio", studio]]) {
    const r = v["fg-muted"] && v.bg ? ratio(v["fg-muted"], v.bg) : 0;
    check(`${name}: muted text on the page is at least 4.5:1`, r >= 4.5, `${v["fg-muted"]} on ${v.bg} = ${r.toFixed(2)}`);
  }
}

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
  console.log("\npolish: CANNOT RUN — playwright is not installed.");
  console.log(`This guards approved UI changes, so it fails rather than skips. Reason: ${err.message}`);
  process.exit(1);
}

rmSync(PROFILE_BASE, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(PROFILE_BASE, {
  headless: false,
  args: [`--disable-extensions-except=${EXT_PATH}`, `--load-extension=${EXT_PATH}`, "--headless=new", "--no-sandbox"],
});
const errors = [];
try {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const extId = sw.url().split("/")[2];
  const TAB = `chrome-extension://${extId}/ui/panel.html?mode=tab`;
  const POP = `chrome-extension://${extId}/ui/panel.html`;
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(TAB);
  await page.evaluate(() => localStorage.setItem("cito-tour-seen", "1"));
  const gpt = (q) => JSON.stringify({ messages: [{ author: { role: "user" }, content: { parts: [q] } }] });
  const gem = (q) => "f.req=" + encodeURIComponent(`[null,"[[\\"${q}\\",0,null]]"]`);
  const send = (m) => page.evaluate((m) => new Promise((r) => chrome.runtime.sendMessage(m, r)), m);
  const D = 864e5;
  for (const [f, body, url, ago] of [
    ["chatgpt-phone-under.txt", gpt("best phone for a small budget"), "https://chatgpt.com/", 0.01],
    ["gemini-streamgenerate.txt", gem("best phone for a small budget"), "https://gemini.google.com/app", 0.02],
    ["chatgpt-tv.txt", gpt("a bright tv for a sunny room"), "https://chatgpt.com/", 1.1],
    ["chatgpt-watches.txt", gpt("watches with a long battery"), "https://chatgpt.com/", 2.2],
    ["gemini-hotels.txt", gem("quiet hotels by the sea"), "https://gemini.google.com/app", 3.3],
  ]) await send({ type: "raw-conversation", payload: { raw: readFileSync(path.join(FIXDIR, f), "utf8"), reqBody: body, pageUrl: url, capturedAt: Date.now() - ago * D } });

  const fresh = async (url, w = 1280, h = 900) => { await page.setViewportSize({ width: w, height: h }); await page.goto(url); await page.waitForTimeout(1200); };
  const go = (t) => page.evaluate((t) => document.querySelector(`[data-tab="${t}"]`).click(), t);
  const rgb = (s) => (s.match(/\d+/g) || []).slice(0, 3).map(Number);

  console.log("\n1 + 6. capture status");
  await fresh(TAB);
  const cap = () => page.evaluate(() => {
    const b = document.getElementById("capToggle");
    const vis = (n) => n && getComputedStyle(n).display !== "none" && n.getBoundingClientRect().width > 0;
    return b && {
      parent: b.parentElement.className, next: b.nextElementSibling && b.nextElementSibling.id,
      dot: getComputedStyle(b.querySelector(".cap-dot")).backgroundColor,
      label: b.querySelector(".cap-label").textContent, pause: vis(b.querySelector(".cap-ico-pause")), play: vis(b.querySelector(".cap-ico-play")),
      pulse: b.classList.contains("cap-pulse"), right: b.getBoundingClientRect().left > innerWidth / 2,
    };
  });
  const c0 = await cap();
  // 1.3.0 (owner picked the status bar): it sits at the bottom-left, the credit at the right.
  check("it sits in the status bar at the bottom, before the credit", c0 && /app-status/.test(c0.parent) && !c0.right && await page.evaluate(() => { const b = document.getElementById("capToggle").getBoundingClientRect(); return b.top > innerHeight / 2; }), JSON.stringify(c0));
  const [r0, g0, b0] = rgb(c0 ? c0.dot : "");
  check("its dot is green while capturing", g0 > r0 + 60 && g0 > b0, c0 && c0.dot);
  check("it shows a pause icon and the word Capturing", c0 && c0.pause && !c0.play && c0.label === "Capturing", JSON.stringify(c0));
  check("no pulse on the first paint", c0 && !c0.pulse);
  await page.evaluate(() => document.getElementById("capToggle").click());
  await page.waitForTimeout(300);
  const c1 = await cap();
  const [r1, g1, b1] = rgb(c1 ? c1.dot : "");
  check("paused: an amber dot, a play icon and the word Paused", r1 > 180 && g1 > 100 && b1 < 80 && c1.play && !c1.pause && c1.label === "Paused", JSON.stringify(c1));
  check("the dot pulses when the state changes", c1 && c1.pulse);
  await page.evaluate(() => document.getElementById("capToggle").click());
  await page.waitForTimeout(300);
  const hdr = await page.evaluate(() => ({ badge: [...document.querySelectorAll(".app-header .version-badge")].filter((n) => n.getBoundingClientRect().width > 0).length, tip: document.getElementById("brandIcon").getAttribute("data-tip") || "" }));
  const ver = JSON.parse(readFileSync(path.join(EXT_PATH, "manifest.json"), "utf8")).version;
  check("the header shows no version badge", hdr.badge === 0, String(hdr.badge));
  check("the logo's tooltip carries the version", hdr.tip.includes(`v${ver}`), hdr.tip);

  console.log("\n2. icons for universal actions");
  const pdf = await page.evaluate(() => [...document.querySelectorAll(".at-hero-acts .at-btn")].map((b) => ({ t: b.textContent.trim(), svg: !!b.querySelector("svg") })));
  check("Analyze: PDF and Raw data each have an icon and a word", pdf.some((b) => b.t === "PDF" && b.svg) && pdf.some((b) => b.t === "Raw data" && b.svg), JSON.stringify(pdf));
  await go("dashboard");
  await page.waitForTimeout(800);
  const ex = await page.evaluate(() => { const b = document.querySelector(".db-list-head .menu-wrap > .at-btn"); return b && { text: b.textContent.trim(), name: b.getAttribute("aria-label"), svg: !!b.querySelector("svg"), w: Math.round(b.getBoundingClientRect().width) }; });
  check("Dashboard: Export is a download icon with a name", ex && ex.text === "" && ex.name === "Export" && ex.svg && ex.w <= 32, JSON.stringify(ex));
  await page.evaluate(() => document.querySelector(".db-row .db-check input").click());
  await page.waitForTimeout(400);
  const rm = await page.evaluate(() => { const b = [...document.querySelectorAll(".db-selbar .at-btn")].find((x) => x.textContent.trim() === "Remove"); return b && !!b.querySelector("svg"); });
  check("Remove in the selection bar has a trash icon", rm === true, String(rm));
  await page.evaluate(() => document.querySelector(".db-selbar .db-clear").click());

  console.log("\n5. corners and gaps (tab)");
  const shape = () => page.evaluate(() => {
    const painted = (cs) => cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.borderTopWidth !== "0px" || cs.boxShadow !== "none";
    const radii = new Set();
    for (const e of document.querySelectorAll(".app-wrapper *")) {
      const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6) continue;
      if (e.closest(".si, img, svg, .db-kstack, .bi-mark")) continue;
      const cs = getComputedStyle(e); const v = cs.borderTopLeftRadius;
      if (!v.endsWith("px") || v === "0px" || !painted(cs)) continue;
      const n = Math.round(parseFloat(v)); if (n >= 200) continue; // pills
      radii.add(n);
    }
    const kids = (sel) => { const p = document.querySelector(sel); if (!p) return []; const k = [...p.children].filter((c) => c.getBoundingClientRect().height > 0 && getComputedStyle(c).position !== "fixed"); const g = []; for (let i = 1; i < k.length; i++) g.push(Math.round(k[i].getBoundingClientRect().top - k[i - 1].getBoundingClientRect().bottom)); return g; };
    return { radii: [...radii].sort((a, b) => a - b), db: kids("#dashboard .db") };
  });
  const s1 = await shape();
  const SCALE = [4, 6, 10, 14, 18];
  check("Dashboard: every corner is on the scale (4 6 10 14 18, pills)", s1.radii.every((r) => SCALE.includes(r)), s1.radii.join(" "));
  check("Dashboard: 16 between its cards", s1.db.length >= 2 && s1.db.every((g) => g === 16), s1.db.join(" "));
  await go("analyze");
  await page.waitForTimeout(600);
  const s2 = await shape();
  check("Analyze: every corner is on the scale", s2.radii.every((r) => SCALE.includes(r)), s2.radii.join(" "));
  const nest = await page.evaluate(() => { const c = document.querySelector(".at-img-card"), t = c && c.querySelector(".at-img-thumb"); if (!c || !t) return null; const pad = t.getBoundingClientRect().left - c.getBoundingClientRect().left; return { out: parseFloat(getComputedStyle(c).borderTopLeftRadius), in: parseFloat(getComputedStyle(t).borderTopLeftRadius), pad: Math.round(pad) }; });
  check("an image card's corner is its thumbnail's plus the padding (±3)", nest && Math.abs(nest.out - (nest.in + nest.pad)) <= 3, JSON.stringify(nest));
  await go("about");
  await page.waitForTimeout(500);
  const ab = await page.evaluate(() => { const s = [...document.querySelectorAll("#about .ab-sec")].find((x) => x.getBoundingClientRect().height > 0); const k = s ? [...s.children].filter((c) => c.getBoundingClientRect().height > 0) : []; return k.length > 1 ? Math.round(k[1].getBoundingClientRect().top - k[0].getBoundingClientRect().bottom) : null; });
  check("About: 16 between its cards", ab === null || ab === 16, String(ab));

  console.log("\n7. scroll panes keep their scrollbar's room");
  await go("analyze");
  await page.waitForTimeout(500);
  const gut = await page.evaluate(() => { const n = document.querySelector(".at-answer-body"); return n && getComputedStyle(n).scrollbarGutter; });
  check("the answer pane reserves its scrollbar", gut === "stable", String(gut));

  console.log("\n4. motion");
  const tabFade = await page.evaluate(() => { document.querySelector('[data-tab="about"]').click(); const p = document.getElementById("about"); const cs = getComputedStyle(p); return { name: cs.animationName, dur: cs.animationDuration }; });
  check("a page switch is one 150 ms fade", tabFade.name === "cito-fade" && tabFade.dur === "0.15s", JSON.stringify(tabFade));
  // A fresh tab session: the first time the Dashboard shows, it animates once.
  const p2 = await context.newPage();
  p2.on("pageerror", (e) => errors.push(String(e)));
  await p2.setViewportSize({ width: 1280, height: 900 });
  await p2.goto(TAB);
  await p2.waitForTimeout(1200);
  await p2.evaluate(() => document.querySelector('[data-tab="dashboard"]').click());
  await p2.waitForTimeout(80);
  const a1 = await p2.evaluate(() => ({ anim: !!document.querySelector("#dbSummary.db-anim"), v: [...document.querySelectorAll(".db-kpi-v")].map((n) => n.textContent) }));
  await p2.waitForTimeout(900);
  const a2 = await p2.evaluate(() => [...document.querySelectorAll(".db-kpi-v")].map((n) => n.textContent));
  check("the first Dashboard of a session counts its numbers up", a1.anim && a1.v.join() !== a2.join(), `${a1.v} → ${a2}`);
  await p2.evaluate(() => document.querySelector('.db-qseg-btn[data-period="30d"]').click());
  await p2.waitForTimeout(150);
  check("a filter change after that does not animate again", await p2.evaluate(() => !document.querySelector(".db-anim")));
  const n0 = await p2.evaluate(() => document.querySelectorAll(".db-row").length);
  await p2.evaluate(() => document.querySelector(".db-row .db-trash").click());
  await p2.waitForTimeout(110);
  const mid = await p2.evaluate(() => { const r = [...document.querySelectorAll(".db-row")][0]; return r ? +getComputedStyle(r).opacity : 1; });
  check("a removed row fades and closes up before it goes", mid < 0.9, String(mid));
  await p2.waitForTimeout(400);
  const t = await p2.evaluate(() => { const b = document.querySelector(".db-toast .db-toast-bar"); return { rows: document.querySelectorAll(".db-row").length, bar: b && getComputedStyle(b).animationName, dur: b && getComputedStyle(b).animationDuration }; });
  check("the row is gone and the Undo toast's line drains over 7 s", t.rows === n0 - 1 && t.bar === "db-drain" && t.dur === "7s", JSON.stringify(t));
  await p2.evaluate(() => [...document.querySelectorAll(".db-toast button")].find((b) => b.textContent === "Undo").click());
  await p2.waitForTimeout(60);
  const back = await p2.evaluate(() => ({ rows: document.querySelectorAll(".db-row").length, back: document.querySelectorAll(".db-row.db-row-back").length }));
  check("Undo brings the row back, opening up", back.rows === n0 && back.back === 1, JSON.stringify(back));
  await send({ type: "raw-conversation", payload: { raw: readFileSync(path.join(FIXDIR, "chatgpt-tv.txt"), "utf8"), reqBody: gpt("which tv is the brightest"), pageUrl: "https://chatgpt.com/", capturedAt: Date.now() } });
  await p2.waitForTimeout(1800);
  const nw = await p2.evaluate(() => [...document.querySelectorAll(".db-row.db-row-new")].map((r) => r.dataset.key));
  check("a capture that arrives while the Dashboard is open glows once", nw.length === 1 && /brightest/.test(nw[0]), JSON.stringify(nw));
  await p2.close();

  console.log("\n3. the brand moment");
  // Set "last used" from a page that doesn't load the panel, so the panel's
  // own pagehide can't overwrite it.
  const longAgo = async (pg) => { await pg.goto(`chrome-extension://${extId}/manifest.json`); await pg.evaluate(() => localStorage.setItem("cito-last-used", String(Date.now() - 7 * 3600e3))); };
  const p3 = await context.newPage();
  p3.on("pageerror", (e) => errors.push(String(e)));
  await p3.setViewportSize({ width: 1280, height: 900 });
  await p3.goto(TAB);
  await p3.waitForTimeout(400);
  check("not when the tool was just used", await p3.evaluate(() => !document.querySelector(".brand-intro")));
  await longAgo(p3);
  await p3.goto(TAB);
  await p3.waitForTimeout(250);
  const bi = await p3.evaluate(() => { const b = document.querySelector(".brand-intro"); return b && { word: b.textContent, img: !!b.querySelector("img"), cover: getComputedStyle(b).position === "fixed" }; });
  check("after 6+ hours, the full tab opens on the logo and the name", bi && bi.img && bi.word === "CitoSkeleton" && bi.cover, JSON.stringify(bi));
  await p3.waitForTimeout(1300);
  check("then it's gone, about a second later", await p3.evaluate(() => !document.querySelector(".brand-intro") && !document.documentElement.hasAttribute("data-intro")));
  await longAgo(p3);
  await p3.goto(TAB);
  await p3.waitForTimeout(250);
  check("not twice in the same tab", await p3.evaluate(() => !document.querySelector(".brand-intro")));
  const p4 = await context.newPage();
  await p4.setViewportSize({ width: 1280, height: 900 });
  await longAgo(p4);
  await p4.goto(TAB);
  await p4.waitForTimeout(150);
  await p4.mouse.click(640, 450);
  await p4.waitForTimeout(80);
  check("a click skips it", await p4.evaluate(() => !document.querySelector(".brand-intro")));
  await p4.close();
  const p5 = await context.newPage();
  await p5.setViewportSize({ width: 540, height: 600 });
  await longAgo(p5);
  await p5.goto(POP);
  await p5.waitForTimeout(200);
  check("never in the popup", await p5.evaluate(() => !document.querySelector(".brand-intro")));

  console.log("\n2 + 5. the popup");
  await p5.waitForTimeout(1200);
  const pop = await p5.evaluate(() => ({
    acts: [...document.querySelectorAll(".at-hero-acts .at-btn")].map((b) => b.textContent.trim()),
    capLabel: getComputedStyle(document.querySelector("#capToggle .cap-label")).display,
  }));
  check("the popup's Analyze bar has no PDF or Raw data buttons", !pop.acts.includes("PDF") && !pop.acts.includes("Raw data"), JSON.stringify(pop.acts));
  const menuBtn = await p5.$('.at-hero-acts [aria-label="More actions"], .ap-menu-btn');
  if (menuBtn) { await menuBtn.click(); await p5.waitForTimeout(300); }
  const items = await p5.evaluate(() => [...document.querySelectorAll(".ap-menu .ap-menu-item")].map((b) => b.textContent.trim()));
  check("they are in its ⋯ menu", items.includes("Save as PDF") && (items.includes("Raw data") || items.includes("Download raw payload")), JSON.stringify(items));
  check("the popup's status bar says the word (1.3.0)", pop.capLabel !== "none", pop.capLabel);
  await p5.evaluate(() => document.querySelector('[data-tab="dashboard"]').click());
  await p5.waitForTimeout(800);
  const pg = await p5.evaluate(() => { const p = document.querySelector("#dashboard .db"); const k = [...p.children].filter((c) => c.getBoundingClientRect().height > 0 && getComputedStyle(c).position !== "fixed"); const g = []; for (let i = 1; i < k.length; i++) g.push(Math.round(k[i].getBoundingClientRect().top - k[i - 1].getBoundingClientRect().bottom)); return g; });
  check("popup Dashboard: 12 between its cards", pg.length >= 1 && pg.every((x) => x === 12), pg.join(" "));
  await p5.close();
  await p3.close();

  check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await context.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
