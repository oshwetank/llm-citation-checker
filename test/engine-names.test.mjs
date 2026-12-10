// 1.1.9, asked by the owner:
//  - "in the about section, I don't see … AI overview listed … nowhere in
//    our campaign or any messaging will we say AI overview": every list of
//    the engines the extension reads names Google AI Overviews.
//  - Ask "is still not completely made": a Beta mark next to it.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
let fail = 0, pass = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } };

console.log("Every list of the engines names AI Overviews");
const files = ["ui/panel.html", "ui/panel.js", "ui/welcome.js", "src/lib/onboarding.js", "src/lib/aboutView.js", "src/lib/assistant.js", "src/lib/contextPack.js", "src/lib/askKnowledge.js"];
// A user-facing list of the engines: "…Perplexity and Grok" / "…or Grok" /
// "Grok & AI Mode", with no AI Overviews in the same sentence.
for (const f of files) {
  const s = read(f).replace(/<!--[\s\S]*?-->/g, "");
  const lists = [...s.matchAll(/[^."\n]*Perplexity,? (?:and|or|&amp;|&) Grok[^."\n]*|[^."\n]*Grok,? (?:and|or|&amp;|&) (?:Google )?AI Mode[^."\n]*/g)].map((m) => m[0])
    .filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l) && !/AI Overviews?/.test(l));
  ok(lists.length === 0, `${f}: no list of engines leaves AI Overviews out${lists.length ? " — " + lists[0].trim().slice(0, 90) : ""}`);
}
ok(/<span class="brand-sub">[^<]*AI Overviews<\/span>/.test(read("ui/panel.html")), "the header's line under the name says AI Overviews");
ok(!/availableEngines\(\)\.filter\(\(e\) => e\.id !== "aio"\)/.test(read("ui/panel.js")), "About's engine chips include AI Overviews");

console.log("\nAsk carries a Beta mark");
const html = read("ui/panel.html");
const askTab = (html.match(/<button class="nav-tab tab" data-tab="ask">[\s\S]*?<\/button>/) || [""])[0];
ok(/class="beta-tag"[^>]*>Beta</.test(askTab), "the Ask tab");
ok(/className: "ask-title"[^\n]*beta-tag/.test(read("ui/askView.js")), "Ask's own page title");
ok(/s\.id === "ask"[^\n]*beta-tag/.test(read("ui/welcome.js")), "the welcome guide's Ask step");
ok(/\.beta-tag\s*\{/.test(read("ui/panel.css")) && /\.beta-tag\s*\{/.test(read("ui/welcome.css")), "styled in the panel and the welcome page");
for (const lang of ["ar", "es", "fr", "hi", "pt-BR"]) {
  const d = JSON.parse(read(`ui/i18n/${lang}.json`));
  ok(typeof d.Beta === "string" && d["Ask is in beta: it is still being built, so some questions get partial answers. Check what matters against your Dashboard and campaigns."], `${lang} translates Beta and its note`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
