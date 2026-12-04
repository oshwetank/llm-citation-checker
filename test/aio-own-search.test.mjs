/* aio-own-search.test.mjs — which of your own pages are read for an AI
 * Overview, and that the record says where it came from.
 * Run: node test/aio-own-search.test.mjs */
import fs from "node:fs";
import { adapt } from "../src/adapters/aio.js";
let failures = 0;
const check = (l, c, d = "") => { console.log(`  ${c ? "✓" : "✗"} ${l}${c ? "" : "  " + d}`); if (!c) failures++; };
const src = fs.readFileSync(new URL("../src/content-iso.js", import.meta.url), "utf8");
const body = src.match(/function ownQuery\(\) \{([\s\S]*?)\n  \}/)[1];
const q = (path, search) => new Function("location", "URLSearchParams", body)({ pathname: path, search }, URLSearchParams);
check("a first-page web search is read", q("/search", "?q=best+shoes") === "best shoes");
for (const s of ["?q=a&udm=50", "?q=a&udm=14", "?q=a&tbm=isch", "?q=a&start=10", "?q=", "?x=1"]) check(`not read: ${s}`, q("/search", s) === "");
check("not read: another page", q("/maps", "?q=a") === "");
const none = await adapt({ captureId: "c1", raw: '<html><head><title>youtube - Google Search</title></head><body data-cito-aio="none" data-cito-origin="own"></body></html>', url: "https://www.google.com/search?q=youtube" });
check("no overview from your own search says so", none.platformSpecific.overview === "none" && none.platformSpecific.origin === "own", JSON.stringify(none.platformSpecific));
const run = await adapt({ captureId: "c2", raw: '<html><head><title>x - Google Search</title></head><body data-cito-aio="none"></body></html>', url: "https://www.google.com/search?q=x" });
check("a run's capture carries no origin", !run.platformSpecific.origin);
if (failures) process.exit(1);
