#!/usr/bin/env node
/*
 * build-email.mjs — writes the finished emails as files.
 *
 *   node scripts/build-email.mjs                       → server/email/built/ (made-up sample values; committed)
 *   EMAIL_ASSET_BASE=https://<your deployment> node scripts/build-email.mjs --out /some/dir
 *
 * The second form is how to get the sign-in email to paste into Supabase:
 * its pictures must point at the real, deployed address. Don't commit that
 * output (the repo keeps only the sample build, which a test checks is current).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../server/email/templates.js";
import { SAMPLE_VARS, SAMPLE_UPDATE, SAMPLE_BASE } from "../server/email/samples.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** @returns {Record<string,string>} file name → contents */
export function buildAll(assetBase = SAMPLE_BASE) {
  const files = {};
  const signIn = render("signInCode", { assetBase });
  files["sign-in-code.html"] = signIn.html;
  files["sign-in-code.subject.txt"] = signIn.subject + "\n";
  files["sign-in-code.txt"] = signIn.text;
  const welcome = render("welcome", { ...SAMPLE_VARS, assetBase });
  files["welcome.html"] = welcome.html;
  files["welcome.txt"] = welcome.text;
  files["welcome.subject.txt"] = welcome.subject + "\n";
  const update = render("update", { ...SAMPLE_UPDATE, assetBase });
  files["update.html"] = update.html;
  files["update.txt"] = update.text;
  files["update.subject.txt"] = update.subject + "\n";
  files["headers.sample.json"] = JSON.stringify(update.headers, null, 2) + "\n";
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--out");
  const out = i > 0 ? resolve(process.argv[i + 1]) : join(root, "server/email/built");
  const files = buildAll(process.env.EMAIL_ASSET_BASE || SAMPLE_BASE);
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(out, name), text);
  console.log(`wrote ${Object.keys(files).length} files to ${out}`);
}
