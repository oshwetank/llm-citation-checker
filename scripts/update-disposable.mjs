#!/usr/bin/env node
/*
 * update-disposable.mjs — refreshes the throwaway-mail blocklist (1.1.6).
 *
 *   node scripts/update-disposable.mjs                 # download the latest
 *   node scripts/update-disposable.mjs --from list.conf # or use a saved copy
 *
 * Source: github.com/disposable-email-domains/disposable-email-domains,
 * file disposable_email_blocklist.conf, CC0 1.0 (public domain). Writes the
 * same file twice, because the server is deployed from server/ alone and
 * can't import from src/:
 *   src/lib/disposableDomains.js     (the extension)
 *   server/lib/disposableDomains.js  (the server)
 * test/email-check.test.mjs checks the two are identical and that no big
 * provider (gmail.com, outlook.com…) ever ends up on the list.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const URL_LIST = "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";
// Never blocked, whatever an upstream list says.
export const NEVER_BLOCK = ["gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "zoho.com", "rediffmail.com", "gmx.com", "gmx.de", "mail.com", "yandex.com", "fastmail.com"];

export function parseList(text) {
  const out = new Set();
  for (const raw of String(text).split(/\r?\n/)) {
    const d = raw.trim().toLowerCase();
    if (!d || d.startsWith("#")) continue;
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(d)) continue;
    if (NEVER_BLOCK.includes(d)) continue;
    out.add(d);
  }
  return [...out].sort();
}

export function renderModule(domains, date) {
  return `/*
 * disposableDomains.js — throwaway-mail domains (generated; do not edit).
 * ${domains.length} domains, ${date}, by scripts/update-disposable.mjs from
 * github.com/disposable-email-domains/disposable-email-domains (CC0 1.0).
 * The same file lives in src/lib/ and server/lib/.
 */
export const DISPOSABLE_LIST = ${JSON.stringify(domains.join(" "))};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const i = process.argv.indexOf("--from");
  const text = i > 0 ? readFileSync(process.argv[i + 1], "utf8") : await (await fetch(URL_LIST)).text();
  const domains = parseList(text);
  if (domains.length < 1000) throw new Error(`Only ${domains.length} domains: refusing to replace the list with something this short.`);
  const body = renderModule(domains, new Date().toISOString().slice(0, 10));
  for (const p of ["src/lib/disposableDomains.js", "server/lib/disposableDomains.js"]) writeFileSync(join(ROOT, p), body);
  console.log(`${domains.length} domains written to src/lib and server/lib.`);
}
