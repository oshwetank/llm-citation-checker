/* aimode-limit.test.mjs — AI Mode's limit notice is a limit, not an answer.
 * Run: node test/aimode-limit.test.mjs */
import { adapt } from "../src/adapters/aimode.js";
import { usageLimitOf } from "../src/lib/geo.js";
let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const url = "https://www.google.com/async/folwr?q=best+milk";
const page = (body) => `<h3 data-ignore-copy>best milk</h3><div data-subtree="aimc">${body}</div>`;
const lim = await adapt({ captureId: "a", url, raw: page("<div>Unlock more AI Mode access</div><div>Your usage limit resets at 6:20 pm IST. Upgrade for higher limits and greater access to advanced models.</div><div>Upgrade</div>") });
check("the notice is no answer", lim.answerChars === 0, lim.answerText);
check("and is read as a usage limit", /6:20 pm/.test(usageLimitOf(lim) || ""), String(usageLimitOf(lim)));
const ok = await adapt({ captureId: "b", url, raw: page("<div>Whole milk suits most children over one year of age, and toned milk suits older children.</div>") });
check("a real answer is kept", ok.answerChars > 40 && !usageLimitOf(ok), ok.answerText);
if (failures) process.exit(1);
