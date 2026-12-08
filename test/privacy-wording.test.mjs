// What the extension and its store texts tell people about their data
// must match what the code does (1.1.8).
//  - Email: the database, hosting and sending services handle the address,
//    so no text may say it is never passed to any other company, or that
//    only the developer ever sees it.
//  - Google: since 1.0.10 the AI Overview on the user's own first-page
//    searches is recorded (src/content-iso.js, watchOwnSearch), so no text
//    may say the user's own Google searches are never read.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
let fail = 0, pass = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } };

const LANGS = ["ar", "es", "fr", "hi", "pt-BR"];
const ui = ["ui/welcome.js", "ui/panel.html", "ui/panel.js"].map((p) => [p, read(p)]);

console.log("Email wording in the extension");
const untrue = [
  /passed to any other company/i,
  /only the developer sees it/i,
  /Never shared with anyone else/i,
  /it's never shared/i,
];
for (const [p, s] of ui) {
  for (const re of untrue) ok(!re.test(s), `${p} doesn't say ${re.source}`);
}
const NEW = [
  "We use it only to tell you about CitoSkeleton's updates and offers, and to hear back about problems you report. It is never sold or used for anyone else's marketing. Only the developer reads it; the services that store and send our emails handle it for us. Unsubscribe any time from any email we send, or remove it in About → Settings.",
  "Only for news about CitoSkeleton's updates and offers. Never sold or used for anyone else's marketing.",
  "You'll hear about updates and offers at this address. Only the developer reads it; the services that store and send our emails handle it for us. Never sold.",
];
const all = ui.map(([, s]) => s).join("\n");
for (const t of NEW) ok(all.includes(JSON.stringify(t)) || all.includes(t), `the extension says "${t.slice(0, 60)}…"`);
ok(/state\.textContent = tr\("You'll hear about updates/.test(read("ui/panel.js")), "the active-address note is translated (tr)");
for (const lang of LANGS) {
  const d = JSON.parse(read(`ui/i18n/${lang}.json`));
  for (const t of NEW) ok(typeof d[t] === "string" && d[t].length > 20, `${lang} translates "${t.slice(0, 40)}…"`);
  for (const k of Object.keys(d)) {
    if (/passed to any other company|only the developer sees it|Never shared with anyone else|it's never shared/i.test(k)) ok(false, `${lang} still has the old key "${k.slice(0, 50)}…"`);
  }
}

console.log("\nStore listing and privacy policy");
const listing = read("store/LISTING.md");
const policy = read("store/PRIVACY.md");
ok(!/never reads the user's own Google searches/i.test(listing), "the listing doesn't say it never reads the user's own Google searches");
ok(/own web searches/i.test(listing) && /private windows/i.test(listing), "the listing says it reads the AI Overview of the user's own searches, not in private windows");
ok(!/It reads nothing on any other site\./.test(policy), "the policy doesn't say it reads nothing on any other site after naming only four engines");
ok(/AI Overview/.test(policy) && /own Google web searches/i.test(policy) && /incognito/i.test(policy), "the policy names the AI Overview of your own Google searches and private windows");
ok(/Google's AI Mode and AI Overviews/.test(policy.split("\n").slice(0, 8).join("\n")), "the policy's opening names Google's AI Mode and AI Overviews");
const manifest = JSON.parse(read("manifest.json"));
const applies = (policy.match(/applies to version ([\d.]+)/) || [])[1];
ok(applies === manifest.version, `the policy applies to the current version (${applies} vs ${manifest.version})`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
