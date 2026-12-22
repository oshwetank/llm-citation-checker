/*
 * intro-boot.js — the brand moment (1.3.0).
 *
 * The owner: people should remember the icon; "when a person opens the tool
 * in the big mode, the first the overall icon appears, and then it just
 * disappears", but only "after an extended amount of time has passed", never
 * while they keep using it. So: the logo settles, the name wipes in and the
 * app rises into place, about 1.1 s, and only when the full tab opens after
 * 6 hours or more without the tool. Never in the toolbar popup (it must
 * open at once), never twice in a tab, never with Motion off or the system's
 * "reduce motion", and any click or key skips it. The app loads underneath;
 * nothing waits for it.
 *
 * A plain script in <head>, like display-boot.js, so the choice is made
 * before the first paint. The last time the tool was used is kept in this
 * browser (localStorage), and nowhere else.
 */
(function (g) {
  var LAST_KEY = "cito-last-used";
  var SEEN_KEY = "cito-intro-seen";
  var GAP = 6 * 3600 * 1000;

  /** Whether the intro plays. last: when the tool was last used (ms) or null. */
  function shouldPlay(o) {
    if (!o || !o.isTab || o.motion !== "on" || o.seen) return false;
    var last = Number(o.last);
    if (!last || !isFinite(last)) return false; // first open: the tour greets you instead
    return o.now - last >= GAP;
  }

  function play(doc) {
    var root = doc.documentElement;
    var box = doc.createElement("div");
    box.className = "brand-intro";
    box.setAttribute("aria-hidden", "true");
    var mark = doc.createElement("div");
    mark.className = "bi-mark";
    var img = doc.createElement("img");
    img.src = "../icons/icon128.png";
    img.alt = "";
    img.width = 56;
    img.height = 56;
    var word = doc.createElement("span");
    word.className = "bi-word";
    word.textContent = "CitoSkeleton";
    mark.appendChild(img);
    mark.appendChild(word);
    box.appendChild(mark);
    // The cover goes when its fade ends (1 s); the app's rise ends at 1.24 s.
    var done = function () {
      if (box.parentNode) box.parentNode.removeChild(box);
      g.setTimeout(function () { root.removeAttribute("data-intro"); }, 260);
      g.removeEventListener("pointerdown", done, true);
      g.removeEventListener("keydown", done, true);
    };
    g.addEventListener("pointerdown", done, true);
    g.addEventListener("keydown", done, true);
    doc.body.appendChild(box);
    g.setTimeout(done, 1000);
  }

  function boot() {
    var doc = g.document, ls = g.localStorage, ss = g.sessionStorage;
    var now = Date.now();
    var isTab = g.innerWidth > 640 || String(g.location && g.location.href).indexOf("mode=tab") >= 0;
    var motion = doc.documentElement.getAttribute("data-motion") || "on";
    var last = null, seen = false;
    try { last = ls.getItem(LAST_KEY); } catch (_) {}
    try { seen = ss.getItem(SEEN_KEY) === "1"; } catch (_) {}
    var on = shouldPlay({ isTab: isTab, motion: motion, seen: seen, last: last, now: now });
    var mark = function () { try { ls.setItem(LAST_KEY, String(Date.now())); } catch (_) {} };
    mark();
    // While it's in use: at most once a minute, and when it closes.
    var t = 0;
    var touch = function () { var n = Date.now(); if (n - t > 60000) { t = n; mark(); } };
    g.addEventListener("pointerdown", touch, true);
    g.addEventListener("keydown", touch, true);
    g.addEventListener("pagehide", mark);
    if (!on) return;
    try { ss.setItem(SEEN_KEY, "1"); } catch (_) {}
    doc.documentElement.setAttribute("data-intro", "1");
    if (doc.body) play(doc);
    else doc.addEventListener("DOMContentLoaded", function () { play(doc); }, { once: true });
  }

  g.CitoIntro = { LAST_KEY: LAST_KEY, SEEN_KEY: SEEN_KEY, GAP: GAP, shouldPlay: shouldPlay };
  try { if (g.document && g.localStorage) boot(); } catch (_) { /* storage blocked: no intro */ }
})(globalThis);
