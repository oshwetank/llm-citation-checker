/*
 * prompt-type.test.mjs — Branded or Informational prompts (1.0.9).
 * Run: node test/prompt-type.test.mjs
 */
import { promptType, promptNames, domainLabel } from "../src/lib/promptType.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const brands = [
  { name: "PedaNova", url: "https://www.pedanova.com", isOwn: true },
  { name: "Boost", url: "https://www.boost.com" },
  { name: "Ensure", url: "https://ensure.abelton.com" },
  { name: "Harlowix", url: "https://www.harlowix.in" },
  { name: "Enfagrow", url: "https://www.mjn.co.in" },
  { name: "Found in answers", auto: true },
];

console.log("domain labels");
check("www and com are dropped", domainLabel("https://www.pedanova.com/kids") === "pedanova");
check("a country second-level suffix is dropped", domainLabel("shop.example.co.in") === "example");
check("a bare host gives nothing", domainLabel("localhost") === "");

console.log("prompts that name a brand");
check("own brand", promptType("Is PedaNova good for picky eaters?", brands) === "branded");
check("own brand in lower case", promptType("is pedanova good for my child", brands) === "branded");
check("a competitor", promptType("Harlowix vs something else for kids", brands) === "branded");
check("the label of a brand's address", promptType("what does mjn say about toddler milk", brands) === "branded", promptNames("what does mjn say about toddler milk", brands).join());
check("two brands are both listed", promptNames("Boost vs Ensure for my father", brands).join() === "Boost,Ensure", promptNames("Boost vs Ensure for my father", brands).join());

console.log("prompts that name none");
check("a plain question", promptType("What nutrients are important for children who are picky eaters?", brands) === "informational");
check("a brand found only in the answers does not count", promptType("tell me about Found in answers", brands) === "informational");
check("no brands at all", promptType("best protein shake", []) === "informational");
check("empty prompt", promptType("", brands) === "informational");

console.log("one-word names that are also everyday words");
check("the verb is not the brand", promptType("Boost your child's growth with food", brands) === "informational");
check("a lower-case verb is not the brand", promptType("ways to boost calories without junk food", brands) === "informational");
check("a capital in mid-sentence is the brand", promptType("Which is better for kids, Boost or milk?", brands) === "branded");
check("joined with another name is the brand", promptType("Boost vs Ensure", brands) === "branded");
check("'ensure' the verb is not the brand", promptType("how to ensure my child gets enough iron", brands) === "informational");

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
