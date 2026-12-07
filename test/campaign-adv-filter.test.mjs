/*
 * campaign-adv-filter.test.mjs — the campaign dashboard's Advanced filter (1.1.5).
 *
 * Asked: "More filters" showed things that weren't relevant; wanted a rule
 * builder like an enterprise SEO tool's Advanced filter (And/Or, then rows of
 * column · operator · value). Checked on the made-up earbuds campaign
 * (test/helpers/campaign-fixture.mjs), latest run: five answers.
 * On 1.1.4 advMatch, advPass and ADV_COLS don't exist, so this fails at import.
 * Also the "1 prompts" / "1 answers" plurals on the same filter bar.
 */
import { records, profile, runs } from "./helpers/campaign-fixture.mjs";
import { effectiveTrackedBrands } from "../src/lib/geo.js";
import { dashRecords, dashModel, DASH_DEFAULTS, ADV_COLS, advMatch, advPass, advComplete } from "../src/lib/campaignDash.js";
import { DASH_TEMPLATE } from "../ui/campaignDashTemplate.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
const act = { set() {}, toast() {}, openCapture() {} };
const mine = records.filter((r) => r.geo && r.geo.profileId === "p1");
const brands = effectiveTrackedBrands(profile, mine);
const prompts = [...new Set(mine.map((r) => r.geo.promptId))].map((id) => { const r = mine.find((x) => x.geo.promptId === id); return { id, text: r.userPrompt, tags: r.geo.tags }; });
const data = dashRecords(mine, { brands, prompts, runs, engines: ["chatgpt", "perplexity", "grok"] });
const model = (st) => dashModel(JSON.parse(JSON.stringify(data)), Object.assign(DASH_DEFAULTS(), st), act);
const answers = (adv) => Number((model({ adv }).scopeLine.match(/^(\d+)/) || [])[1]);
const R = (col, cmp, val) => ({ col, cmp, val });
const one = (rule) => answers({ join: "and", rules: [rule] });

console.log("the columns");
check("prompt, tag, intent, prompt type, answer type, brand, position and cited domain", ADV_COLS.map((c) => c.id).join() === "prompt,tag,intent,ptype,kind,brand,pos,domain", ADV_COLS.map((c) => c.id).join());
check("every column has operators", ADV_COLS.every((c) => c.ops.length >= 2));

console.log("\none rule at a time (latest run: 5 answers)");
check("no filter: 5 answers", answers(null) === 5, answers(null));
check("Brand is mentioned (Zento): 2", one(R("brand", "mentioned", "zento")) === 2, one(R("brand", "mentioned", "zento")));
check("Brand is not mentioned (Zento): 3", one(R("brand", "notmentioned", "zento")) === 3);
check("Brand is mentioned first (Zento): 1", one(R("brand", "first", "zento")) === 1);
check("Prompt contains “gym”: 2", one(R("prompt", "contains", "GYM")) === 2, "case is ignored");
check("Prompt doesn’t contain “gym”: 3", one(R("prompt", "notcontains", "gym")) === 3);
check("Prompt starts with “best”: 2", one(R("prompt", "starts", "best")) === 2);
check("Prompt is exactly the gym prompt: 2", one(R("prompt", "is", "earbuds for the gym")) === 2);
check("Tag is Sport: 2", one(R("tag", "is", "Sport")) === 2);
check("Tag is not Sport: 3", one(R("tag", "not", "Sport")) === 3);
check("Cited domain includes rtings: 2", one(R("domain", "cited", "rtings")) === 2);
check("Cited domain doesn’t include rtings: 3", one(R("domain", "notcited", "rtings")) === 3);
check("Position of Zento is at most 1: 1", one(R("pos", "lte", "1")) === 1);
check("Position of Zento is at least 2: 1", one(R("pos", "gte", "2")) === 1);
check("Position of Zento is exactly 2: 1 (answers without Zento never match)", one(R("pos", "eq", "2")) === 1);

console.log("\nAnd, Or, and rules not finished");
const zentoBest = [R("brand", "mentioned", "zento"), R("prompt", "contains", "best")];
check("And: Zento mentioned and prompt contains “best”: 1", answers({ join: "and", rules: zentoBest }) === 1);
check("Or: Zento mentioned or prompt contains “gym”: 4", answers({ join: "or", rules: [R("brand", "mentioned", "zento"), R("prompt", "contains", "gym")] }) === 4);
check("a rule without a value is left out, not “matches nothing”", answers({ join: "and", rules: [R("brand", "mentioned", ""), R("prompt", "contains", "gym")] }) === 2);
check("a position that isn't a number is incomplete", !advComplete(R("pos", "lte", "first")) && advComplete(R("pos", "lte", "3")));
check("an operator the column doesn't have is incomplete", !advComplete(R("prompt", "first", "x")));
check("no complete rule passes every answer", advPass({ join: "or", rules: [R("", "", "")] }, data.recs[0], {}) === true);
check("advMatch is usable on its own", advMatch(R("kind", "not", "zzz"), data.recs[0], {}) === true);

console.log("\nwhat the filter bar says");
const m2 = model({ adv: { join: "and", rules: zentoBest } });
check("the button counts the rules in force", m2.advLabel === "2 rules" && m2.advSet === "set", m2.advLabel);
check("one rule is “1 rule”", model({ adv: { join: "and", rules: [zentoBest[0]] } }).advLabel === "1 rule");
check("none: “None”", model({}).advLabel === "None");
check("Reset filters shows once a rule is in force", m2.anyFilter === true && model({}).anyFilter === false);
check("one answer reads “1 answer · 1 prompt”", m2.scopeLine === "1 answer · 1 prompt", m2.scopeLine);
check("the Sport tag says “1 prompt”, not “1 prompts”", model({}).tagOpts.find((t) => t.label === "Sport").sub === "1 prompt");

console.log("\nthe builder's draft");
const sets = [];
const draft = dashModel(JSON.parse(JSON.stringify(data)), Object.assign(DASH_DEFAULTS(), { open: "adv", advDraft: { join: "and", rules: [R("brand", "mentioned", "zento"), R("", "", "")] } }), { ...act, set: (p) => sets.push(p) });
check("each row shows its column, operator and value", draft.adv.rules[0].colLabel === "Brand" && draft.adv.rules[0].cmpLabel === "is mentioned" && draft.adv.rules[0].valLabel === "Zento", JSON.stringify(draft.adv.rules[0], (k, v) => (typeof v === "function" ? undefined : v)).slice(0, 200));
check("an empty row asks for a column and can't pick an operator yet", draft.adv.rules[1].colLabel === "Select column" && draft.adv.rules[1].noCol === true);
check("Position is named after the brand in view", draft.adv.rules[0].colOpts.some((o) => o.label === "Position of Zento"));
draft.adv.apply();
const applied = sets.pop();
check("Apply keeps only the finished rules and closes the popup", applied.adv && applied.adv.rules.length === 1 && applied.open === null, JSON.stringify(applied));
draft.adv.rules[1].colOpts.find((o) => o.label === "Prompt").go();
const picked = sets.pop();
check("picking a column sets its first operator and clears the value", picked.advDraft.rules[1].col === "prompt" && picked.advDraft.rules[1].cmp === "contains" && picked.advDraft.rules[1].val === "");
draft.adv.clearAll();
check("Clear all drops the rules in force", sets.pop().adv === null);

console.log("\nthe template");
check("the button reads “Advanced filter”, not “More filters”", DASH_TEMPLATE.includes("Advanced filter") && !DASH_TEMPLATE.includes("More filters"));
check("And/Or, Clear all, + Add rule and Apply are there", ["{{adv.joinLabel}}", "Clear all", "+ Add rule", "{{adv.apply}}"].every((s) => DASH_TEMPLATE.includes(s)));
check("no <sc-for> inside a <select> (the HTML parser drops it)", !/<select[^>]*>[^]*?<sc-for/.test(DASH_TEMPLATE.replace(/<\/select>[^]*?(?=<select|$)/g, "</select>")));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
