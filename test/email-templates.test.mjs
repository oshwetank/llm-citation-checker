/*
 * email-templates.test.mjs — the emails the server sends (server/email/).
 * No network, no browser. Checks the rules that make mail land and stay legal:
 * a marketing message can't be built without an unsubscribe link and a
 * postal address, the one-click headers are right, nothing from outside is
 * written into the page unescaped, every picture has alt text and a file
 * behind it, and the committed sample build is current.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { render, headers } from "../server/email/templates.js";
import { esc, safeUrl } from "../server/email/layout.js";
import { SAMPLE_VARS, SAMPLE_UPDATE, SAMPLE_BASE } from "../server/email/samples.js";
import { buildAll } from "../scripts/build-email.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
const throws = (fn) => { try { fn(); return false; } catch (_) { return true; } };

console.log("sign-in code (transactional)");
{
  const m = render("signInCode", { assetBase: SAMPLE_BASE });
  check("the subject carries Supabase's {{ .Token }}", m.subject.includes("{{ .Token }}"));
  check("the body shows the code and the address Supabase fills in", m.html.includes("{{ .Token }}") && m.html.includes("{{ .Email }}"));
  check("no unsubscribe link: a code you asked for isn't a list", !/unsubscribe/i.test(m.html));
  check("no List-Unsubscribe headers on it", m.headers === undefined);
  check("says it expires in 15 minutes, matching Supabase's 900 s", m.html.includes("15 minutes"));
  check("plain text has the code too", m.text.includes("{{ .Token }}"));
}

console.log("marketing emails refuse to be built without what the law and inboxes need");
{
  for (const name of ["welcome", "update"]) {
    const v = name === "update" ? SAMPLE_UPDATE : SAMPLE_VARS;
    check(`${name}: builds with everything`, !throws(() => render(name, v)));
    check(`${name}: refuses without an unsubscribe link`, throws(() => render(name, { ...v, unsubscribeUrl: "" })));
    check(`${name}: refuses an http unsubscribe link`, throws(() => render(name, { ...v, unsubscribeUrl: "http://api.example/u" })));
    check(`${name}: refuses without a postal address`, throws(() => render(name, { ...v, postalAddress: "  " })));
    check(`${name}: refuses a picture base that isn't https`, throws(() => render(name, { ...v, assetBase: "http://assets.example" })));
  }
  check("update: refuses with no items", throws(() => render("update", { ...SAMPLE_UPDATE, items: [] })));
  check("an unknown template is an error", throws(() => render("nope", { assetBase: SAMPLE_BASE })));
}

console.log("what a marketing email contains");
for (const [name, v] of [["welcome", SAMPLE_VARS], ["update", SAMPLE_UPDATE]]) {
  const m = render(name, v);
  check(`${name}: unsubscribe link in the footer`, m.html.includes(`href="${esc(v.unsubscribeUrl)}"`));
  check(`${name}: unsubscribe link and address in the plain text`, m.text.includes(v.unsubscribeUrl) && m.text.includes(v.postalAddress));
  check(`${name}: postal address in the footer`, m.html.includes(esc(v.postalAddress)));
  check(`${name}: List-Unsubscribe has the link and a mailto`, m.headers["List-Unsubscribe"] === `<${v.unsubscribeUrl}>, <mailto:${v.unsubscribeMailto}?subject=unsubscribe>`, m.headers["List-Unsubscribe"]);
  check(`${name}: one-click post header (RFC 8058)`, m.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click");
  check(`${name}: a hidden preheader`, /display:none[^>]*>[^<]+/.test(m.html));
  check(`${name}: light and dark colours declared`, m.html.includes('name="color-scheme"') && m.html.includes("prefers-color-scheme:dark"));
  check(`${name}: a 600 px column`, m.html.includes('width="600"'));
  check(`${name}: Outlook button fallback`, m.html.includes("v:roundrect"));
  check(`${name}: no script, form or remote stylesheet`, !/<script|<form|<link[^>]+stylesheet/i.test(m.html));
  const imgs = [...m.html.matchAll(/<img\b[^>]*>/g)].map((x) => x[0]);
  check(`${name}: every picture is https, sized, and has alt text`, imgs.length >= 2 && imgs.every((t) => /src="https:\/\//.test(t) && /\bwidth="\d+"/.test(t) && /\balt="/.test(t)), imgs.length);
  check(`${name}: the content picture's alt text isn't empty`, /alt="[^"]{5,}"[^>]*style="display:block/.test(m.html));
}
check("headers() with no mailto gives only the link", headers({ unsubscribeUrl: "https://api.example/u" })["List-Unsubscribe"] === "<https://api.example/u>");

console.log("nothing from outside is written in raw");
{
  const evil = { ...SAMPLE_UPDATE, headline: "<script>alert(1)</script>", intro: "a & b <b>x</b>", subject: "Hello\r\nBcc: x@evil.example", items: [{ title: "\"><img src=x onerror=1>", text: "<i>t</i>" }], ctaUrl: "javascript:alert(1)", privacyUrl: "http://insecure.example", supportEmail: "a@b.c\"><x" };
  const m = render("update", evil);
  check("tags in text are escaped", !m.html.includes("<script>alert") && !m.html.includes("<b>x</b>") && !m.html.includes("onerror=1>") && m.html.includes("&lt;script&gt;"));
  check("a javascript: link never becomes a button", !m.html.includes("javascript:"));
  check("an http privacy link is left out", !m.html.includes("insecure.example"));
  check("a bad support address is left out", !m.html.includes("mailto:a@b.c"));
  check("a subject can't carry a second header", !/[\r\n]/.test(m.subject) && m.subject.startsWith("Hello"));
  check("esc handles quotes", esc(`"'`) === "&quot;&#39;");
  check("safeUrl only passes https", safeUrl("https://a.example/x?y=1") && !safeUrl("http://a.example") && !safeUrl("javascript:1") && !safeUrl("https://a.example/ x"));
}

console.log("pictures exist, and the committed sample build is current");
{
  for (const f of ["logo.png", "hero.jpg"]) check(`server/public/email/${f} exists`, existsSync(join(root, "server/public/email", f)));
  const used = new Set([...Object.values(buildAll()).join("\n").matchAll(new RegExp(`${SAMPLE_BASE}/email/([\\w.-]+)`, "g"))].map((x) => x[1]));
  check("every picture a template names is a file we ship", [...used].every((f) => existsSync(join(root, "server/public/email", f))), [...used].join(","));
  const hero = readFileSync(join(root, "server/public/email/hero.jpg"));
  check("the hero is light enough for email (under 200 KB)", hero.length < 200 * 1024, hero.length);
  const built = buildAll();
  const stale = Object.entries(built).filter(([n, t]) => !existsSync(join(root, "server/email/built", n)) || readFileSync(join(root, "server/email/built", n), "utf8") !== t).map(([n]) => n);
  check("server/email/built matches the templates (run node scripts/build-email.mjs)", stale.length === 0, stale.join(","));
  const readme = readFileSync(join(root, "server/README.md"), "utf8");
  check("the setup guide says to paste the code into Confirm signup as well as Magic link", /Confirm signup/.test(readme) && /Magic link/.test(readme));
}

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
