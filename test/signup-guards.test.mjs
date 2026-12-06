/*
 * signup-guards.test.mjs — keeping throwaway and bot sign-ups out (1.1.6).
 *   1. the open disposable-email-domains list (about 10,000 domains), in the
 *      extension and the server, never blocking a big provider;
 *   2. a domain whose mail servers belong to a throwaway service is refused
 *      by the server, even when the domain itself isn't on any list;
 * Supabase and DNS are stubbed through server/lib/deps.js. Made-up addresses.
 */
import { readFileSync } from "node:fs";
import { deps } from "../server/lib/deps.js";
import subscribe from "../server/api/subscribe.js";
import { checkEmail, isDisposable, isListedDomain } from "../src/lib/emailCheck.js";
import { DISPOSABLE_LIST } from "../src/lib/disposableDomains.js";
import { parseList, NEVER_BLOCK } from "../scripts/update-disposable.mjs";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

console.log("1. the bigger blocklist");
const list = DISPOSABLE_LIST.split(" ");
check("thousands of throwaway domains bundled", list.length > 5000, list.length);
check("a domain only the open list knows is refused", !checkEmail("asha@abyssmail.com").ok && checkEmail("asha@abyssmail.com").reason === "disposable" && !checkEmail("asha@agedmail.com").ok);
check("the hand-picked ones still are", isDisposable("yopmail.com") && isDisposable("mail.tm"));
check("no big provider is ever on it", NEVER_BLOCK.every((d) => !list.includes(d) && checkEmail(`asha@${d}`).ok), NEVER_BLOCK.filter((d) => list.includes(d)).join(","));
check("a slip like gmial.com still gets 'did you mean gmail.com'", checkEmail("asha@gmial.com").reason === "typo" && checkEmail("asha@gmial.com").suggestion === "gmail.com");
check("the extension and the server carry the same list", read("src/lib/disposableDomains.js") === read("server/lib/disposableDomains.js"));
check("and the same checks", read("src/lib/emailCheck.js") === read("server/lib/emailCheck.js"));
const parsed = parseList("# comment\nYopMail.com\n\ngmail.com\nbad domain\nfoo.example\n");
check("the updater keeps lower-case domains, drops comments, junk and big providers", parsed.join() === "foo.example,yopmail.com", parsed.join());
check("the store zip's licence note names the source", /CC0 1\.0/.test(read("src/lib/disposableDomains.js")));

console.log("\n2. mail servers that belong to a throwaway service");
check("a host under a listed domain counts", isListedDomain("mx.yopmail.com.") && isListedDomain("mail.guerrillamail.com"));
check("ordinary and anti-spam mail servers don't", !isListedDomain("aspmx.l.google.com") && !isListedDomain("mx1.spamexperts.com") && !isListedDomain("mail.protection.outlook.com"));

const SB = "https://sb.example";
const tables = { subscribers: [] };
const reply = (status, body) => ({ ok: status < 300, status, text: async () => (body === undefined ? "" : JSON.stringify(body)) });
const matches = (row, qs) => [...qs.entries()].every(([k, v]) => {
  if (["select", "order", "on_conflict", "limit", "offset"].includes(k)) return true;
  const [op, ...rest] = v.split("."); const val = decodeURIComponent(rest.join("."));
  if (op === "eq") return String(row[k]) === val;
  if (op === "gte") return String(row[k]) >= val;
  if (op === "lt") return String(row[k]) < val;
  if (op === "is") return val === "null" ? row[k] == null : true;
  return true;
});
let clock = Date.parse("2026-12-07T10:00:00Z");
const MX = { "zento.example": [{ exchange: "mx.zento.example", priority: 10 }], "newburner.example": [{ exchange: "mx2.yopmail.com", priority: 10 }] };
deps.env = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: "svc" };
deps.now = () => clock;
deps.resolveMx = async (d) => { if (MX[d]) return MX[d]; throw Object.assign(new Error("nx"), { code: "ENOTFOUND" }); };
deps.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  const name = /^\/rest\/v1\/(\w+)$/.exec(u.pathname)?.[1];
  const t = tables[name];
  if (!t) return reply(404, {});
  const body = opts.body ? JSON.parse(opts.body) : null;
  const method = opts.method || "GET";
  if (method === "GET") { const lim = Number(u.searchParams.get("limit") || 1e9); return reply(200, t.filter((r) => matches(r, u.searchParams)).slice(0, lim)); }
  if (method === "POST") { const key = u.searchParams.get("on_conflict"); const i = key ? t.findIndex((r) => r[key] === body[key]) : -1; if (i >= 0) t[i] = { ...t[i], ...body }; else t.push({ ...body }); return reply(201); }
  if (method === "PATCH") { const hit = t.filter((r) => matches(r, u.searchParams)); hit.forEach((r) => Object.assign(r, body)); return reply(200, hit); }
  if (method === "DELETE") { const keep = t.filter((r) => !matches(r, u.searchParams)); tables[name] = keep; return reply(204); }
  return reply(404, {});
};
async function hit({ email, ip = "203.0.113.7" }) {
  const req = { method: "POST", url: "/api/subscribe", headers: ip ? { "x-forwarded-for": `${ip}, 10.0.0.1` } : {}, body: { email, consent: true } };
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(t) { this.text = t || ""; } };
  await subscribe(req, res);
  return { status: res.statusCode, json: res.text ? JSON.parse(res.text) : null, headers: res.headers };
}

const r1 = await hit({ email: "asha@newburner.example", ip: "198.51.100.1" });
check("a new domain on a throwaway service's mail server is refused", r1.status === 400 && r1.json.reason === "disposable-mx", JSON.stringify(r1.json));
const r2 = await hit({ email: "asha@zento.example", ip: "198.51.100.1" });
check("an ordinary domain goes through", r2.status === 200 && r2.json.ok, JSON.stringify(r2.json));

check("no sign-up rate limit for now (owner, 7 Dec 2026)", !/overLimit|rateLimit|429/.test(read("server/api/subscribe.js")));

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
