/*
 * import-tags.test.mjs — 1.0.9: tag columns found by any header that says
 * category/tag/topic, and the choice between one tag per cell and a list.
 * Run: node test/import-tags.test.mjs
 */
import { rowsToPrompts, commaTags } from "../src/lib/xlsxLite.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const sheet = (head) => [head, ["1.0", "Growth, Height & Evidence", "Does it help children grow taller?"], ["2.0", "Nutrition & Ingredients", "Which nutrients matter?"], ["3.0", "Growth, Height & Evidence", "Is it clinically proven?"]];

console.log("headers");
for (const h of ["Prompt Category", "Category Name", "Tag name", "Topic area", "Tags"]) {
  const out = rowsToPrompts(sheet(["Sr.No", h, "Prompts"]), { splitTags: false });
  check(`"${h}" is the tag column`, out.length === 3 && out[0].tags.join("|") === "Growth, Height & Evidence", JSON.stringify(out[0]));
}
check("a serial number column is never the tag column", rowsToPrompts([["Sr.No", "Prompts"], ["1", "a prompt"]], { splitTags: false })[0].tags.length === 0);
check("the prompt column is not taken as its own tag", rowsToPrompts([["Prompt Category", "Prompts"], ["x", "one"]])[0].text === "one");

console.log("one tag or a list");
const rows = sheet(["Sr.No", "Prompt Category", "Prompts"]);
check("kept: every prompt has exactly one tag", rowsToPrompts(rows, { splitTags: false }).every((p) => p.tags.length === 1));
check("split: the comma makes two", rowsToPrompts(rows, { splitTags: true })[0].tags.join("|") === "Growth|Height & Evidence");
check("the default is the old behaviour (split)", rowsToPrompts(rows)[0].tags.length === 2);
const info = commaTags(rows);
check("commas are noticed", info.withComma === 1 && info.tagged === 2 && info.prompts === 3 && info.sample === "Growth, Height & Evidence", JSON.stringify(info));
check("no commas, no question", commaTags([["Prompt", "Tag"], ["a", "x"]]).withComma === 0);
check("Primary / Secondary columns keep a cell whole too", rowsToPrompts([["Prompt", "Primary tag"], ["a", "A, B"]], { splitTags: false })[0].tags.join("|") === "A, B");

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
