/*
 * The brand brief dialog (1.4.0; lib/brandBrief.js has the why).
 *
 * Three steps, each shown as it happens: read the brand's site, ask one
 * structured question in the engines picked, then (on request) check each
 * rival's site. Then every finding is listed with where it came from, to be
 * ticked or unticked, and "Use this brief" puts the picks into the setup
 * form. Nothing is saved from here: the form saves as it always does.
 */
import { hostOf, siteFacts, siteNames, mergeBrief } from "../src/lib/brandBrief.js";

// Engines that answer in their own words; AI Overviews only summarises a search.
const ASKABLE = ["chatgpt", "gemini", "perplexity", "grok", "aimode"];
const TIMEOUT_MS = 6 * 60 * 1000;

async function fetchText(url, ms = 10000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, credentials: "omit", redirect: "follow" });
    if (!r.ok) return "";
    return (await r.text()).slice(0, 800000);
  } catch (_) { return ""; } finally { clearTimeout(t); }
}

const originsFor = (hosts) => [...new Set(hosts.filter(Boolean).flatMap((h) => [`https://${h}/*`, `https://www.${h}/*`]))];
async function askHosts(hosts) {
  const origins = originsFor(hosts);
  if (!origins.length || !chrome.permissions) return false;
  try { return (await chrome.permissions.contains({ origins })) || (await chrome.permissions.request({ origins })); } catch (_) { return false; }
}
async function readSite(host) {
  return (await fetchText(`https://${host}/`)) || (await fetchText(`https://www.${host}/`));
}

/**
 * deps: { el, send, showToast, showSignInGate, wireModalDismiss, engineLabel, engineIcon }
 * brand: { name, url, aliases }; engines: the campaign's picked engine ids;
 * onApply({ aliases, lines, rivals: [{ name, url }] }).
 */
export function openBrandBrief(deps, { brand, engines, onApply }) {
  const { el, send, showToast, showSignInGate, wireModalDismiss, engineLabel, engineIcon } = deps;
  const host = hostOf(brand.url);
  const askable = (engines || []).filter((e) => ASKABLE.includes(e));
  const picked = new Set(askable.slice(0, 2));

  const backdrop = el("div", { className: "modal-backdrop", id: "bbBackdrop" });
  const modal = el("div", { className: "modal-content bb", role: "dialog", "aria-modal": "true", "aria-labelledby": "bbTitle" });
  const closeBtn = el("button", { className: "modal-close-btn", type: "button", title: "Close", "aria-label": "Close" }, "×");
  const header = el("div", { className: "modal-header" }, el("h3", { className: "modal-title", id: "bbTitle" }, `Brand brief for ${brand.name}`), closeBtn);
  const body = el("div", { className: "modal-body bb-body" });
  const footer = el("div", { className: "modal-footer" });
  modal.append(header, body, footer);
  backdrop.append(modal);
  document.body.append(backdrop);
  let stopped = false;
  const close0 = wireModalDismiss(backdrop, modal);
  const close = () => { stopped = true; close0(); };
  closeBtn.onclick = close;

  /* ---- step 0: what will happen ---- */
  const intro = () => {
    body.textContent = "";
    footer.textContent = "";
    body.append(
      el("p", { className: "bb-lede" }, "Before the first run, find the other names this brand is written as and who it competes with, so every answer is counted."),
      el("ol", { className: "bb-plan" },
        el("li", {}, el("b", {}, "Read your website"), el("span", { className: "muted" }, ` ${host || brand.url}: its title, site name and structured data. Chrome asks to allow this one site.`)),
        el("li", {}, el("b", {}, "Ask the engines"), el("span", { className: "muted" }, " one question in each engine picked below. It shows in that engine's chat history.")),
        el("li", {}, el("b", {}, "Check rivals' sites"), el("span", { className: "muted" }, " optional, after the replies: a rival only one engine named is kept only if its site carries its name."))));
    const engRow = el("div", { className: "bb-engines", role: "group", "aria-label": "Engines to ask" });
    if (!askable.length) engRow.append(el("p", { className: "muted small" }, "Pick ChatGPT, Gemini, Perplexity, Grok or AI Mode in the campaign first; AI Overviews can't be asked a question."));
    askable.forEach((id) => {
      const b = el("button", { type: "button", className: "bb-eng", "aria-pressed": String(picked.has(id)) }, engineIcon(id), el("span", {}, engineLabel(id)));
      b.onclick = () => { if (picked.has(id)) picked.delete(id); else picked.add(id); b.setAttribute("aria-pressed", String(picked.has(id))); go.disabled = !picked.size; };
      engRow.append(b);
    });
    body.append(el("p", { className: "bb-label" }, "Ask"), engRow, el("p", { className: "muted small" }, "Two engines are enough: a rival both name is more likely real."));
    const go = el("button", { type: "button", className: "btn primary", id: "bbStart", disabled: !picked.size }, "Build the brief");
    const cancel = el("button", { type: "button", className: "btn ghost" }, "Cancel");
    cancel.onclick = close;
    go.onclick = () => start(false);
    footer.append(cancel, go);
  };

  /* ---- steps 1 and 2 ---- */
  let site = null;
  const start = async (skipAuthCheck) => {
    // Asked from the click itself: Chrome only shows its prompt from one.
    const allowed = host ? await askHosts([host]) : false;
    body.textContent = "";
    footer.textContent = "";
    const s1 = el("li", { className: "bb-step is-busy" }, el("b", {}, "Reading your website"), el("span", { className: "bb-step-note muted" }, " …"));
    const s2 = el("li", { className: "bb-step is-busy" }, el("b", {}, `Asking ${[...picked].map(engineLabel).join(" and ")}`), el("span", { className: "bb-step-note muted" }, " …"));
    body.append(el("ol", { className: "bb-steps", "aria-live": "polite" }, s1, s2));
    const done = (li, note, ok = true) => { li.className = `bb-step ${ok ? "is-done" : "is-off"}`; li.lastChild.textContent = ` ${note}`; };
    const sitePart = (async () => {
      if (!allowed) { done(s1, "skipped: the site wasn't allowed.", false); return null; }
      const html = await readSite(host);
      if (!html) { done(s1, "couldn't read it.", false); return null; }
      const f = siteFacts(html, host);
      done(s1, f.names.length ? `found ${f.names.join(", ")}.` : "read; no other name on it.");
      return f;
    })();
    const res = await send({ type: "brand-brief-start", brand, engines: [...picked], skipAuthCheck });
    if (!res || !res.ok) {
      if (res && res.authBlocked) { close(); showSignInGate({ signedOut: res.signedOut, unknown: res.unknown, message: res.error, onProceed: (skip) => openBrandBrief(deps, { brand, engines, onApply })._start(skip) }); return; }
      done(s2, (res && res.error) || "couldn't start.", false);
      site = await sitePart;
      footer.append(el("button", { type: "button", className: "btn ghost", onclick: close }, "Close"));
      return;
    }
    const t0 = Date.now();
    let st = null;
    while (!stopped) {
      await new Promise((r) => setTimeout(r, 2500));
      st = await send({ type: "brand-brief-status", runId: res.runId }).catch(() => null);
      if (!st || !st.ok) continue;
      const got = st.replies.filter((x) => x.data).length;
      s2.lastChild.textContent = ` ${got} of ${picked.size} replied`;
      if (!st.running || Date.now() - t0 > TIMEOUT_MS) break;
    }
    if (stopped) return;
    site = await sitePart;
    const replies = (st && st.replies) || [];
    const good = replies.filter((x) => x.data);
    const unread = replies.filter((x) => !x.data).map((x) => engineLabel(x.engine));
    done(s2, good.length ? `${good.length} replied${unread.length ? `; ${unread.join(", ")} didn't reply in the shape asked` : ""}.` : "no usable reply.", !!good.length);
    review(mergeBrief({ brand, site, replies: good }));
  };

  /* ---- the review ---- */
  const review = (brief) => {
    body.textContent = "";
    footer.textContent = "";
    const src = (s) => el("span", { className: `bb-src${s === "site" ? " is-site" : ""}` }, s === "site" ? "site" : engineLabel(s));
    const tick = (item, label, extra = []) => {
      const id = `bb-${Math.random().toString(36).slice(2)}`;
      const box = el("input", { type: "checkbox", id, checked: !!item.on });
      box.onchange = () => { item.on = box.checked; };
      return el("li", { className: "bb-item" }, box, el("label", { htmlFor: id }, el("span", { className: "bb-name" }, label), ...extra));
    };
    if (!brief.names.length && !brief.rivals.length && !brief.lines.length) {
      body.append(el("p", {}, "Nothing usable came back. You can still add names and competitors in the form, and the board suggests names after a run."));
      footer.append(el("button", { type: "button", className: "btn ghost", onclick: close }, "Close"));
      return;
    }
    const sec = (title, sub, list) => el("section", { className: "bb-sec" }, el("h4", {}, title), sub ? el("p", { className: "muted small" }, sub) : "", list);
    if (brief.names.length) {
      const ul = el("ul", { className: "bb-list" });
      brief.names.forEach((n) => ul.append(tick(n, n.name, [...n.sources.map(src), n.on ? "" : el("span", { className: "bb-warn" }, "short: matches ordinary words")])));
      body.append(sec("Other names for your brand", "Ticked names are counted as your brand in every answer, past runs included.", ul));
    }
    if (brief.lines.length) {
      body.append(sec("Product lines", "Kept with the campaign for reference; they aren't counted as your brand's name.",
        el("p", { className: "bb-lines" }, brief.lines.map((l) => l.name).join(" · "))));
    }
    const rivalUl = el("ul", { className: "bb-list" });
    const marks = new Map();
    let lastCat = null;
    brief.rivals.forEach((r) => {
      if (r.category !== lastCat) { rivalUl.append(el("li", { className: "bb-cat" }, r.category)); lastCat = r.category; }
      const mark = el("span", { className: "bb-site muted" }, r.url || "no website given");
      marks.set(r, mark);
      rivalUl.append(tick(r, r.name, [...r.sources.map(src), mark]));
    });
    if (brief.rivals.length) {
      body.append(sec("Competitors", "Ticked when both engines named it. One engine alone can be wrong; check their sites to be sure.", rivalUl));
    }
    const checkBtn = el("button", { type: "button", className: "btn ghost", id: "bbCheck" }, "Check rivals' sites");
    checkBtn.hidden = !brief.rivals.some((r) => r.url);
    checkBtn.onclick = async () => {
      const list = brief.rivals.filter((r) => r.url);
      if (!(await askHosts(list.map((r) => r.url)))) { showToast("The sites weren't allowed, so they weren't checked."); return; }
      checkBtn.disabled = true;
      checkBtn.textContent = "Checking…";
      await Promise.all(list.map(async (r) => {
        const html = await readSite(r.url);
        const ok = !!html && siteNames(html, r.url, r.name);
        r.verified = ok;
        const m = marks.get(r);
        m.textContent = ok ? `${r.url} · checked` : html ? `${r.url} · doesn't carry the name` : `${r.url} · couldn't be read`;
        m.className = `bb-site ${ok ? "is-ok" : "is-bad"}`;
        if (ok && !r.on) { r.on = true; const box = m.closest("li").querySelector("input"); if (box) box.checked = true; }
      }));
      checkBtn.textContent = "Sites checked";
    };
    const cancel = el("button", { type: "button", className: "btn ghost" }, "Cancel");
    cancel.onclick = close;
    const use = el("button", { type: "button", className: "btn primary", id: "bbUse" }, "Use this brief");
    use.onclick = () => {
      onApply({
        aliases: brief.names.filter((n) => n.on).map((n) => n.name),
        lines: brief.lines.map((l) => l.name),
        rivals: brief.rivals.filter((r) => r.on).map((r) => ({ name: r.name, url: r.url || "" })),
      });
      close();
    };
    footer.append(checkBtn, cancel, use);
  };

  intro();
  return { close, _start: (skip) => start(skip), _review: review };
}
