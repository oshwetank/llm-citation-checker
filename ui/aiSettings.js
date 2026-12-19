/*
 * aiSettings.js — the Built-in AI block in About → Settings (0.70.0).
 *
 * Off until "Download AI model" is clicked. Shows the hardware check and
 * the size it suggests (and why), download progress, then what the model
 * checks. Every switch saves at once, outside Save / Undo, like Display.
 * The model and its queue live in the background (src/aiService.js).
 */
import { tr } from "./i18n.js";
import { TIERS, TIER_ORDER, sizeLabel } from "../src/lib/llmTiers.js";
import { importFiles } from "../src/lib/llmEngine.js";
import { mountModelSwitches } from "./modelSwitches.js";

function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (let [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    // Words a person reads or hears go through tr() like the text does
    // (0.84.2): aria-label, title and placeholder were set as written, so
    // "Typeface", "Density" and the size buttons' tooltips stayed English.
    if (typeof v === "string" && (k === "aria-label" || k === "title" || k === "placeholder" || k === "textContent")) v = tr(v);
    if (k.startsWith("data-") || k.startsWith("aria-") || k === "for" || k === "role") n.setAttribute(k, v);
    else n[k] = v;
  }
  for (const c of kids) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(tr(String(c))));
  return n;
}
const send = (m) => new Promise((r) => { try { chrome.runtime.sendMessage(m, (x) => { void chrome.runtime.lastError; r(x || null); }); } catch (_) { r(null); } });
const GB = 1024 ** 3;
const gb = (b) => (b == null ? "?" : `${(b / GB).toFixed(b >= 10 * GB ? 0 : 1)} GB`);

function sw(id, label, note, checked, onChange) {
  const input = h("input", { type: "checkbox", id, role: "switch", checked: !!checked });
  const text = h("span", { className: "ab-switch-text" }, checked ? "On" : "Off");
  input.onchange = () => { text.textContent = tr(input.checked ? "On" : "Off"); onChange(input.checked); };
  return h("div", { className: "ab-row ai-row" },
    h("label", { className: "ab-row-text", for: id }, h("b", {}, label), h("span", {}, note)),
    h("label", { className: "ab-switch" }, input, h("span", { className: "ab-switch-track", "aria-hidden": "true" }, h("span", { className: "ab-switch-knob" })), text));
}

export function initAiSettings(slot) {
  if (!slot) return;
  let st = null, chosen = null, poll = null, hwAsked = false;
  // The switches (0.84.0) are made once and moved back in on each redraw,
  // so they keep their own state and listeners; everything else, the sizes,
  // engines and folders, is under "More options".
  const switches = h("div", { className: "ai-switches", id: "aiSwitches" });
  mountModelSwitches(switches, {});
  let moreOpen = false;

  const draw = () => {
    const s = st || {};
    const pick = s.pick || null;
    const tier = chosen || s.tier || (pick && pick.tier) || "standard";
    slot.replaceChildren();
    const chip = s.downloading ? h("span", { className: "ai-chip busy" }, s.progress && /waiting/.test(s.progress.status || "") ? "Waiting for the other download" : s.progress && s.progress.pct != null ? `Downloading ${Math.round(s.progress.pct)}%` : "Downloading…")
      : s.ready && s.engine && s.engine.id === "nano" ? h("span", { className: "ai-chip ok" }, "Ready · Chrome's built-in AI")
      : s.ready ? h("span", { className: "ai-chip ok" }, `Ready · ${s.model ? (s.model.params ? `${s.model.label} (${s.model.params})` : s.model.label) : ""}${s.device ? ` · ${s.device === "webgpu" ? "graphics chip" : "processor"}` : ""}`)
      : s.error ? h("span", { className: "ai-chip bad" }, "Download failed")
      : h("span", { className: "ai-chip" }, "Off");
    slot.append(h("div", { className: "ab-row ai-head" },
      h("div", { className: "ab-row-text", id: "aiLabel" },
        h("b", {}, "Built-in AI ", chip),
        h("span", {}, `AI that runs on this computer: Chrome's own built-in model where Chrome has it, or an open-source model (${s.family || "Qwen3.5"}, ${s.licence || "Apache-2.0"}, 201 languages) downloaded once from Hugging Face. It reads each answer's language, market, intent and audience, and checks each brand's type, owner and how the answer treats it, quoting the answer. Nothing you capture is ever sent anywhere. Your counts don't change unless you turn that on below.`))));
    slot.append(switches);
    const more = h("details", { className: "ai-more", id: "aiMore", open: moreOpen }, h("summary", {}, h("b", {}, "More options"), h("span", {}, "Model size, which engine answers, loading from a folder, your own trained model")));
    more.addEventListener("toggle", () => { moreOpen = more.open; });
    slot.append(more);
    more.append(engineBlock(s));
    more.append(layaBlock(s));

    // The hardware check, and the sizes.
    const hw = s.hardware;
    if (hw) {
      const bits = [hw.webgpu ? `graphics chip found${hw.adapter ? ` (${hw.adapter})` : ""}` : "no graphics-chip access (WebGPU)", hw.deviceMemory ? `${hw.deviceMemory}+ GB memory` : null, hw.freeBytes != null ? `${gb(hw.freeBytes)} free for the extension` : null].filter(Boolean);
      more.append(h("p", { className: "ai-hw", id: "aiHw" }, h("b", {}, "This computer: "), bits.join(" · "), pick ? h("span", { className: "ai-why" }, `. Suggested: ${pick.tier ? TIERS[pick.tier].label : "none"}. ${pick.reason}`) : null));
    } else more.append(h("p", { className: "ai-hw", id: "aiHw" }, "Checking this computer…"));

    const seg = h("div", { className: "ab-seg ai-seg", role: "radiogroup", "aria-labelledby": "aiLabel", id: "aiTier" });
    for (const id of TIER_ORDER) {
      const t = TIERS[id];
      const ok = !pick || pick.possible.includes(id);
      const b = h("button", { type: "button", role: "radio", className: "ab-seg-btn", "data-tier": id, "aria-checked": String(tier === id), disabled: !!s.downloading,
        title: `${t.label}: Qwen3.5 ${t.params}, about ${sizeLabel(id)} once. ${t.for}.${ok ? "" : " This computer is below what it needs."}` },
        `${t.label} · ${sizeLabel(id)}`, !ok ? h("span", { className: "ai-warn" }, " !") : null);
      b.onclick = () => { chosen = id; draw(); };
      seg.append(b);
    }
    const isCurrent = s.qwenReady && s.tier === tier;
    const dl = h("button", { type: "button", className: "btn sm primary", id: "aiDownload", disabled: !!s.downloading || isCurrent },
      s.downloading ? "Downloading…" : isCurrent ? "Downloaded" : s.qwenReady ? `Switch to ${TIERS[tier].label}` : "Download AI model");
    dl.onclick = async () => { await send({ type: "ai-download", tier, device: pick ? pick.device : undefined }); refresh(); };
    const rm = h("button", { type: "button", className: "btn sm ghost", id: "aiRemove", disabled: !s.qwenReady || !!s.downloading }, "Remove model");
    rm.onclick = async () => { if (!confirm("Remove the built-in AI model from this computer? The checks already made are kept.")) return; await send({ type: "ai-remove" }); chosen = null; refresh(); };
    // Load from a folder: for computers that can't reach huggingface.co. The
    // folder is the model's files as Hugging Face lists them (config.json,
    // tokenizer files, onnx/…), downloaded on another computer.
    const pickDir = h("input", { type: "file", id: "aiFolder", hidden: true, multiple: true });
    pickDir.setAttribute("webkitdirectory", "");
    pickDir.onchange = async () => {
      const files = [...(pickDir.files || [])].map((f) => ({ path: f.webkitRelativePath || f.name, blob: f }));
      if (!files.length) return;
      folderNote.textContent = `Adding ${files.length} files…`;
      try {
        const r = await importFiles({ repo: TIERS[tier].repo, files });
        folderNote.textContent = `Added ${r.imported} files. Loading the model…`;
        await send({ type: "ai-download", tier, device: pick ? pick.device : undefined });
        refresh();
      } catch (e) { folderNote.textContent = `Couldn't add them: ${e && e.message || e}`; }
    };
    const folder = h("button", { type: "button", className: "btn sm ghost", id: "aiFolderBtn", disabled: !!s.downloading, title: `A folder with ${TIERS[tier].repo}'s files, downloaded elsewhere` }, "Load from a folder");
    folder.onclick = () => pickDir.click();
    const folderNote = h("span", { className: "ai-hw", id: "aiFolderNote", role: "status" }, "");
    // A model trained for CitoSkeleton (training/README.md), from the user's
    // own Hugging Face repository.
    const own = h("input", { type: "text", id: "aiOwnRepo", className: "ai-own", placeholder: "owner/model-name", value: s.custom && s.custom.repo && s.custom.repo.includes("/") ? s.custom.repo : "", "aria-label": "Your trained model on Hugging Face" });
    const ownBtn = h("button", { type: "button", className: "btn sm ghost", id: "aiOwnUse", disabled: !!s.downloading }, "Use my trained model");
    ownBtn.onclick = async () => {
      const r = await send({ type: "ai-custom-model", repo: own.value });
      if (!r || !r.ok) { folderNote.textContent = (r && r.error) || "Couldn't use it."; return; }
      await send({ type: "ai-download", device: pick ? pick.device : undefined });
      refresh();
    };
    more.append(h("div", { className: "ab-row ai-actions" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Model size"), h("span", {}, `${TIERS[tier].label}: Qwen3.5 ${TIERS[tier].params}, about ${sizeLabel(tier)} once. ${TIERS[tier].for}.`)),
      seg, h("div", { className: "ai-btns" }, dl, folder, rm, pickDir), folderNote));
    more.append(h("div", { className: "ab-row ai-row" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Your trained model"), h("span", {}, "A model fine-tuned on CitoSkeleton's data (training/ in the source code), from your own Hugging Face repository.")),
      h("div", { className: "ai-btns" }, own, ownBtn)));

    if (s.downloading) {
      const pct = s.progress && s.progress.pct != null ? Math.max(0, Math.min(100, s.progress.pct)) : null;
      more.append(h("div", { className: "ai-progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": pct == null ? null : String(Math.round(pct)), "aria-label": "Download progress" },
        h("i", { style: `transform:scaleX(${(pct == null ? 5 : pct) / 100})` }),
        h("span", {}, s.progress && s.progress.total ? `${gb(s.progress.loaded)} of ${gb(s.progress.total)}` : "Starting…")));
    }
    if (s.error && !s.downloading) more.append(h("p", { className: "ai-err", role: "alert" }, `The last download failed: ${s.error}. Check the connection, or that huggingface.co isn't blocked here, and try again.`));

    if (s.ready || (s.laya && s.laya.ready)) {
      const set = (patch) => send({ type: "settings-set", patch });
      slot.append(
        sw("aiCampaigns", "Check campaign answers", "Each answer a campaign captures is checked in the background, one at a time.", s.settings && s.settings.onCampaigns, (v) => set({ aiOnCampaigns: v })),
        sw("aiEveryday", "Check everyday answers", "Answers you get by asking the engines yourself. Nothing leaves this computer.", s.settings && s.settings.onEveryday, (v) => set({ aiOnEveryday: v })),
        sw("aiCounts", "Let the AI correct brands in counts", "Adds names the rules missed, takes out words that aren't names, and counts a product under its brand, each backed by the answer. Off keeps counts the same on every computer.", s.settings && s.settings.inCounts, (v) => set({ aiInCounts: v })));
      slot.append(h("p", { className: "ai-hw", id: "aiQueue" }, s.checking ? `Checking an answer now · ${s.queued} waiting` : s.queued ? `${s.queued} answers waiting` : "Nothing waiting.",
        s.model ? ` Model: ${s.model.repo}.` : ""));
    }
  };

  // Which engine answers (0.74.0): Chrome's own model, the downloaded one,
  // or automatic (the fastest that passed "Test this computer").
  let benchBusy = false;
  function engineBlock(s) {
    const box = h("div", { className: "ai-engine", id: "aiEngine" });
    const nano = s.nano || "unavailable";
    const nanoLine = nano === "available" ? "Ready on this computer. It runs on the graphics chip, and Chrome keeps it up to date."
      : nano === "downloadable" ? "Chrome can fetch it (Chrome's own download, shared by every site and extension that uses it)."
      : nano === "downloading" || s.nanoFetching ? `Chrome is fetching it${s.progress && s.progress.status === "nano" && s.progress.pct != null ? ` (${s.progress.pct}%)` : ""}…`
      : "Not on this computer: Chrome offers it only with a capable graphics chip and enough free space.";
    const useNano = h("button", { type: "button", className: "btn sm", id: "aiUseNano", hidden: nano !== "downloadable" || !!s.nanoFetching }, "Use Chrome's built-in AI");
    useNano.onclick = async () => { useNano.disabled = true; await send({ type: "ai-use-nano" }); refresh(); };
    box.append(h("div", { className: "ab-row ai-row" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Chrome's built-in AI"), h("span", { id: "aiNanoLine" }, nanoLine), s.nanoError ? h("span", { className: "ai-err" }, s.nanoError) : null),
      h("div", { className: "ai-btns" }, useNano)));

    const choice = s.engineChoice || "auto";
    const seg = h("div", { className: "ab-seg", role: "radiogroup", "aria-label": "Answered by", id: "aiEngineSeg" });
    for (const [id, label, ok] of [["auto", "Automatic", true], ["nano", "Chrome's built-in AI", nano === "available"], ["qwen", "Downloaded model", !!s.qwenReady]]) {
      const b = h("button", { type: "button", role: "radio", className: "ab-seg-btn", "data-engine": id, "aria-checked": String(choice === id), disabled: !ok }, label);
      b.onclick = async () => { await send({ type: "ai-set-engine", engine: id }); refresh(); };
      seg.append(b);
    }
    const test = h("button", { type: "button", className: "btn sm", id: "aiBench", disabled: benchBusy || (!s.qwenReady && nano !== "available") }, benchBusy ? "Testing…" : "Test this computer");
    test.onclick = async () => { benchBusy = true; draw(); await send({ type: "ai-benchmark" }); benchBusy = false; refresh(); };
    box.append(h("div", { className: "ab-row ai-row" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Answered by"), h("span", {}, s.engine ? `Now: ${s.engine.label}.${s.paused ? " Waiting while a campaign runs." : ""}` : "Nothing set up yet.")),
      seg, h("div", { className: "ai-btns" }, test)));
    const b = s.bench;
    if (b) {
      const row = (name, r) => !r ? null : h("tr", {}, h("td", {}, name),
        h("td", {}, r.ok != null && r.ms != null ? `${(r.ms / 1000).toFixed(1)} s` : "—"),
        h("td", {}, r.score != null ? `${r.score}/${r.of}${r.ok ? "" : " (not good enough)"}` : r.notDownloaded ? "not downloaded" : r.availability ? `not ready (${r.availability})` : r.error ? "failed" : "—"),
        h("td", {}, r.threads ? `${r.device === "webgpu" ? "graphics chip" : `processor, ${r.threads} threads`}` : name.startsWith("Chrome") ? "graphics chip" : r.device || ""));
      box.append(h("table", { className: "ai-bench", id: "aiBenchTable" },
        h("thead", {}, h("tr", {}, h("th", {}, "Engine"), h("th", {}, "One answer"), h("th", {}, "Quality"), h("th", {}, "Runs on"))),
        h("tbody", {}, row("Chrome's built-in AI", b.nano), row("Downloaded model", b.qwen))));
    }
    return box;
  }

  // Laya, for the labels (0.83.0): a decision model that picks each label
  // in one pass instead of writing it out, so it is much quicker per answer.
  function layaBlock(s) {
    const L = s.laya || {};
    const box = h("div", { className: "ai-engine ai-laya", id: "aiLaya" });
    const chip = L.downloading ? h("span", { className: "ai-chip busy" }, L.progress && /waiting/.test(L.progress.status || "") ? "Waiting for the other download" : L.progress && L.progress.pct != null ? `Downloading ${Math.round(L.progress.pct)}%` : "Downloading…")
      : L.ready ? h("span", { className: "ai-chip ok" }, `Ready${L.device ? ` · ${L.device === "webgpu" ? "graphics chip" : "processor"}` : ""}`)
      : L.error ? h("span", { className: "ai-chip bad" }, "Download failed") : h("span", { className: "ai-chip" }, "Off");
    box.append(h("div", { className: "ab-row ai-row" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Fast labels: Laya ", chip),
        h("span", {}, `An open decision model (${L.label || "Laya multilingual"}, Apache-2.0, many languages) that labels each answer — what it asks, its stage, who it's for, how far it reaches, and what each brand is and how it's treated — by choosing among fixed options in one pass, with no text written. Much quicker than the AI model, and it never invents a name. Downloaded once from Hugging Face; Ask still uses the AI model.`),
        L.msPerAnswer ? h("span", { id: "layaPace" }, `Measured here: about ${(L.msPerAnswer / 1000).toFixed(1)} s per answer.`) : null,
        L.error && !L.downloading ? h("span", { className: "ai-err", role: "alert" }, `The last download failed: ${L.error}.`) : null)));
    const choice = s.labeller || "auto";
    const seg = h("div", { className: "ab-seg", role: "radiogroup", "aria-label": "Label answers with", id: "aiLabellerSeg" });
    for (const [id, label, ok] of [["auto", "Automatic", true], ["laya", "Laya (fast)", !!L.ready], ["llm", "The AI model", !!s.ready]]) {
      const b = h("button", { type: "button", role: "radio", className: "ab-seg-btn", "data-labeller": id, "aria-checked": String(choice === id), disabled: !ok }, label);
      b.onclick = async () => { await send({ type: "ai-set-labeller", labeller: id }); refresh(); };
      seg.append(b);
    }
    box.append(h("div", { className: "ab-row ai-row" },
      h("div", { className: "ab-row-text" }, h("b", {}, "Label answers with"), h("span", { id: "aiLabelsBy" }, s.labelsBy ? `Now: ${s.labelsBy.label}. Automatic uses Laya once it's downloaded.` : "Nothing set up yet.")),
      seg));
    return box;
  }

  const refresh = async () => {
    st = await send({ type: "ai-status" });
    draw();
    if (st && (st.downloading || (st.laya && st.laya.downloading))) { if (!poll) poll = setInterval(refresh, 1000); }
    else if (poll) { clearInterval(poll); poll = null; }
  };
  // The hardware check opens the AI page and asks Chrome for a graphics
  // adapter, so it waits until the card is on screen: never on a popup or
  // tab that doesn't show Settings (0.70.0).
  const askHardware = async () => {
    if (hwAsked) return;
    hwAsked = true;
    const r = await send({ type: "ai-hardware" });
    if (r && r.ok) { st = await send({ type: "ai-status" }); draw(); }
  };
  if (typeof IntersectionObserver === "function") {
    // A huge margin: what counts is that Settings is shown (a hidden page
    // never intersects), not that the card is scrolled into view.
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { io.disconnect(); askHardware(); } }, { rootMargin: "100000px 0px" });
    io.observe(slot);
  } else askHardware();
  try {
    chrome.runtime.onMessage.addListener((m) => { if (m && (m.type === "ai-state")) refresh(); });
  } catch (_) { /* not in the extension */ }
  refresh();
}
