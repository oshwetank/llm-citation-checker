/*
 * server-mail.test.mjs — sending: the /u unsubscribe page and one-click POST,
 * the welcome mail after /api/subscribe, the owner-only /api/send-update, and
 * Resend's bounce/complaint webhook. Supabase and Resend are stubbed through
 * server/lib/deps.js; nothing touches the network. All addresses are made up.
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { deps } from "../server/lib/deps.js";
import subscribe from "../server/api/subscribe.js";
import unsubscribe from "../server/api/unsubscribe.js";
import u from "../server/api/u.js";
import sendUpdate, { BATCH_SIZE } from "../server/api/send-update.js";
import mailEvents, { verifySvix, addressesToDrop } from "../server/api/mail-events.js";
import { safeEqual } from "../server/lib/subscribers.js";
import * as mailer from "../server/lib/mailer.js";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const SB = "https://sb.example";
const BASE = "https://api.example";
const EXT = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
const ADMIN = "admin-key-0123456789-abcdefghij";
const WHSEC = "whsec_" + Buffer.from("test-webhook-secret-bytes").toString("base64");
const tables = { subscribers: [], mail_log: [] };
const outbox = [];          // every message the stub Resend accepted
let resendDown = false;     // make Resend fail
let failBatchNo = -1;       // fail just this batch call (0-based)
let batchCalls = 0;
const resendCalls = [];

const matches = (row, qs) => [...qs.entries()].every(([k, v]) => {
  if (["select", "order", "on_conflict", "limit", "offset"].includes(k)) return true;
  const [op, ...rest] = v.split(".");
  const val = decodeURIComponent(rest.join("."));
  if (op === "eq") return String(row[k]) === val;
  if (op === "is") return val === "null" ? row[k] == null : val === "true" ? row[k] === true : row[k] === false;
  return true;
});
const reply = (status, body) => ({ ok: status < 300, status, text: async () => (body === undefined ? "" : JSON.stringify(body)) });

const MAIL_ENV = { RESEND_API_KEY: "re_test", MAIL_FROM: "CitoSkeleton <hello@mail.example>", MAIL_REPLY_TO: "contact@mail.example", MAIL_POSTAL_ADDRESS: "Example Co, 1 Sample Street, Sampletown 000000", PUBLIC_BASE: BASE };
deps.env = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: "svc", ...MAIL_ENV, SEND_ADMIN_KEY: ADMIN, RESEND_WEBHOOK_SECRET: WHSEC };
let clock = Date.parse("2026-12-06T10:00:00Z");
deps.now = () => clock;
deps.resolveMx = async (d) => [{ exchange: `mx.${d}`, priority: 10 }];
deps.fetch = async (url, opts = {}) => {
  const uu = new URL(url);
  const method = opts.method || "GET";
  if (uu.host === "api.resend.com") {
    resendCalls.push({ path: uu.pathname, headers: opts.headers });
    if (opts.headers.authorization !== "Bearer re_test") return reply(401, { message: "bad key" });
    if (resendDown) return reply(500, { message: "down" });
    const body = JSON.parse(opts.body);
    if (uu.pathname === "/emails") { outbox.push(body); return reply(200, { id: `e${outbox.length}` }); }
    if (uu.pathname === "/emails/batch") {
      const n = batchCalls++;
      if (n === failBatchNo) return reply(500, { message: "batch failed" });
      outbox.push(...body);
      return reply(200, { data: body.map((_, i) => ({ id: `b${n}-${i}` })) });
    }
    return reply(404, {});
  }
  if (opts.headers.authorization !== "Bearer svc") return reply(401, { message: "service key needed" });
  const rm = /^\/rest\/v1\/(\w+)$/.exec(uu.pathname);
  if (!rm) return reply(404, {});
  const t = tables[rm[1]];
  const qs = uu.searchParams;
  const body = opts.body ? JSON.parse(opts.body) : null;
  if (method === "GET") {
    let r = t.filter((x) => matches(x, qs));
    if (qs.get("order")) r = [...r].sort((a, b) => a.email.localeCompare(b.email));
    const off = Number(qs.get("offset") || 0), lim = Number(qs.get("limit") || 1e9);
    return reply(200, r.slice(off, off + lim));
  }
  if (method === "POST") {
    const key = qs.get("on_conflict");
    const i = key ? t.findIndex((r) => r[key] === body[key]) : -1;
    if (i >= 0) t[i] = { ...t[i], ...body }; else t.push({ ...body });
    return reply(201);
  }
  if (method === "PATCH") { const hit = t.filter((r) => matches(r, qs)); hit.forEach((r) => Object.assign(r, body)); return reply(200, hit); }
  return reply(404, {});
};

async function hit(fn, { method = "GET", url = "/", body, headers = {}, origin = EXT, raw } = {}) {
  const req = { method, url, headers: { ...(origin ? { origin } : {}), ...headers }, body };
  if (raw !== undefined) { req.body = undefined; req[Symbol.asyncIterator] = async function* () { yield Buffer.from(raw); }; }
  else if (body === undefined) { req[Symbol.asyncIterator] = async function* () {}; }
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(t) { this.text = t || ""; } };
  await fn(req, res);
  let json = null;
  try { json = res.text ? JSON.parse(res.text) : null; } catch (_) { /* html or text */ }
  return { status: res.statusCode, json, text: res.text, headers: res.headers };
}
const row = (e) => tables.subscribers.find((r) => r.email === e);

console.log("constant-time compare");
check("equal strings match", safeEqual("abc", "abc"));
check("different strings and lengths don't", !safeEqual("abc", "abd") && !safeEqual("abc", "abcd") && !safeEqual("", ""));

console.log("welcome mail");
const s1 = await hit(subscribe, { method: "POST", body: { email: "reader@mail.example", consent: true } });
check("subscribing sends the welcome mail", s1.status === 200 && s1.json.welcome === "sent" && outbox.length === 1, JSON.stringify(s1.json));
const w = outbox[0];
check("to the person, from MAIL_FROM, reply-to set", w.to[0] === "reader@mail.example" && w.from === MAIL_ENV.MAIL_FROM && w.reply_to === MAIL_ENV.MAIL_REPLY_TO);
check("with html and text parts", w.html.includes("Welcome to CitoSkeleton") && w.text.includes("Welcome to CitoSkeleton"));
const myLink = `${BASE}/u?e=reader%40mail.example&t=${encodeURIComponent(s1.json.token)}`;
check("the person's own unsubscribe link, in html, text and header", w.html.includes(myLink.replace(/&/g, "&amp;")) && w.text.includes(myLink) && w.headers["List-Unsubscribe"].includes(myLink), w.headers["List-Unsubscribe"]);
check("one-click header", w.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click");
check("postal address and pictures from PUBLIC_BASE", w.html.includes("1 Sample Street") && w.html.includes(`${BASE}/email/hero.jpg`));
check("welcome_sent_at recorded", !!row("reader@mail.example").welcome_sent_at);
const s2 = await hit(subscribe, { method: "POST", body: { email: "reader@mail.example", consent: true } });
check("a repeat subscribe doesn't resend", s2.json.welcome === "skipped" && outbox.length === 1);
check("and keeps the token, so the link in the first mail still works", s2.json.token === s1.json.token);
await hit(unsubscribe, { method: "POST", body: { email: "reader@mail.example", token: s1.json.token } });
const s3 = await hit(subscribe, { method: "POST", body: { email: "reader@mail.example", consent: true } });
check("signing up again after unsubscribing is new consent: welcome again, new token", s3.json.welcome === "sent" && outbox.length === 2 && s3.json.token !== s1.json.token && !row("reader@mail.example").unsubscribed_at);
resendDown = true;
const s4 = await hit(subscribe, { method: "POST", body: { email: "second@mail.example", consent: true } });
check("a failed send doesn't fail the subscription", s4.status === 200 && s4.json.ok && s4.json.welcome === "failed" && !!row("second@mail.example"));
check("and gives the claim back, so a later subscribe can send it", row("second@mail.example").welcome_sent_at === null);
resendDown = false;
const s5 = await hit(subscribe, { method: "POST", body: { email: "second@mail.example", consent: true } });
check("which it then does", s5.json.welcome === "sent");
deps.env = { ...deps.env, RESEND_API_KEY: "" };
const s6 = await hit(subscribe, { method: "POST", body: { email: "third@mail.example", consent: true } });
check("with mail not set up, subscribing still works and nothing is sent", s6.status === 200 && s6.json.welcome === "skipped" && outbox.length === 3);
deps.env = { ...deps.env, RESEND_API_KEY: "re_test" };

console.log("mailer");
let threw = "";
try { await mailer.send({ to: "a@mail.example", subject: "x", html: "<p>x</p>" }); } catch (e) { threw = e.message; }
check("refuses a message without a text part", /text part/.test(threw));
check("the key goes only in the Authorization header", resendCalls.every((c) => c.headers.authorization === "Bearer re_test"));

console.log("/u unsubscribe page");
const tok = row("reader@mail.example").token;
const q = `/u?e=reader%40mail.example&t=${encodeURIComponent(tok)}`;
const g = await hit(u, { url: q, origin: undefined });
check("GET shows a page with a POST button", g.status === 200 && /<form method="post"/.test(g.text) && g.text.includes("reader@mail.example") && /text\/html/.test(g.headers["content-type"]));
check("GET alone unsubscribes nobody", !row("reader@mail.example").unsubscribed_at);
check("the page is locked down (CSP, no referrer, noindex)", /default-src 'none'/.test(g.headers["content-security-policy"]) && g.headers["referrer-policy"] === "no-referrer" && /noindex/.test(g.headers["x-robots-tag"]));
const gBad = await hit(u, { url: `/u?e=reader%40mail.example&t=guess`, origin: undefined });
check("a wrong token gets the not-valid page", gBad.status === 404 && /This link isn&#39;t valid/.test(gBad.text));
const pBad = await hit(u, { method: "POST", url: `/u?e=reader%40mail.example&t=guess`, raw: "List-Unsubscribe=One-Click", origin: undefined });
check("a POST with a wrong token changes nothing", pBad.status === 404 && !row("reader@mail.example").unsubscribed_at);
const p1 = await hit(u, { method: "POST", url: q, raw: "confirm=1", origin: BASE });
check("the page's button unsubscribes and says so", p1.status === 200 && /unsubscribed/i.test(p1.text) && !!row("reader@mail.example").unsubscribed_at);
const evilName = "x<script>@mail.example";
tables.subscribers.push({ email: evilName, token: "tk", consent: true });
const gx = await hit(u, { url: `/u?e=${encodeURIComponent(evilName)}&t=tk`, origin: undefined });
check("the address is escaped on the page", !gx.text.includes("<script>") && gx.text.includes("x&lt;script&gt;"));
const tok2 = row("second@mail.example").token;
const p2 = await hit(u, { method: "POST", url: `/u?e=second%40mail.example&t=${tok2}`, raw: "List-Unsubscribe=One-Click", origin: undefined });
check("the inbox's one-click POST (RFC 8058) unsubscribes with a plain 200", p2.status === 200 && /text\/plain/.test(p2.headers["content-type"]) && !!row("second@mail.example").unsubscribed_at);
const firstDate = row("second@mail.example").unsubscribed_at;
clock += 60000;
const p3 = await hit(u, { method: "POST", url: `/u?e=second%40mail.example&t=${tok2}`, raw: "List-Unsubscribe=One-Click", origin: undefined });
check("a second click is fine and keeps the first date", p3.status === 200 && row("second@mail.example").unsubscribed_at === firstDate);
check("other methods are refused", (await hit(u, { method: "DELETE", url: q, origin: undefined })).status === 405);
const vj = JSON.parse(readFileSync(new URL("../server/vercel.json", import.meta.url), "utf8"));
check("vercel.json routes /u to the handler", vj.rewrites.some((r) => r.source === "/u" && r.destination === "/api/u"));

console.log("send-update");
// Fresh audience: 3 active (one is the evil name), 1 unsubscribed, 1 without consent.
tables.subscribers = [
  { email: "a@mail.example", token: "ta", consent: true, unsubscribed_at: null },
  { email: "b@mail.example", token: "tb", consent: true, unsubscribed_at: null },
  { email: "c@mail.example", token: "tc", consent: true, unsubscribed_at: "2026-11-01T00:00:00Z" },
  { email: "d@mail.example", token: "td", consent: false, unsubscribed_at: null },
];
for (let i = 0; i < 60; i++) tables.subscribers.push({ email: `bulk${String(i).padStart(2, "0")}@mail.example`, token: `t${i}`, consent: true, unsubscribed_at: null });
const UPD = { version: "1.2.0", headline: "New things", intro: "A short note.", items: [{ title: "One", text: "First." }], ctaUrl: "https://site.example/new" };
const auth = { authorization: `Bearer ${ADMIN}` };
check("no key: refused", (await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true }, origin: undefined })).status === 401);
check("wrong key: refused", (await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true }, headers: { authorization: "Bearer nope" }, origin: undefined })).status === 401);
deps.env = { ...deps.env, SEND_ADMIN_KEY: "" };
check("an unset admin key refuses everyone, even an empty Bearer", (await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true }, headers: { authorization: "Bearer " }, origin: undefined })).status === 401);
deps.env = { ...deps.env, SEND_ADMIN_KEY: ADMIN };
check("needs exactly one of testTo / all", (await hit(sendUpdate, { method: "POST", body: UPD, headers: auth, origin: undefined })).status === 400 && (await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true, testTo: "a@mail.example" }, headers: auth, origin: undefined })).status === 400);
check("a body render() refuses is a 400 before anything is sent", (await hit(sendUpdate, { method: "POST", body: { ...UPD, items: [], all: true }, headers: auth, origin: undefined })).status === 400);
const before = outbox.length;
const dry = await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true }, headers: auth, origin: undefined });
check("dry run is the default: counts consenting, subscribed people only", dry.status === 200 && dry.json.dryRun === true && dry.json.recipients === 62 && outbox.length === before, JSON.stringify(dry.json).slice(0, 200));
check("and returns a preview", /New things/.test(dry.json.text) && /1\.2\.0/.test(dry.json.subject));
const t1 = await hit(sendUpdate, { method: "POST", body: { ...UPD, testTo: "a@mail.example", dryRun: false }, headers: auth, origin: undefined });
check("testTo sends one message, with that subscriber's own link", t1.json.sent === 1 && outbox.length === before + 1 && outbox.at(-1).to[0] === "a@mail.example" && outbox.at(-1).text.includes("t=ta"));
const sentBefore = outbox.length;
batchCalls = 0; failBatchNo = 1;
const all = await hit(sendUpdate, { method: "POST", body: { ...UPD, all: true, dryRun: false }, headers: auth, origin: undefined });
check(`all: sent in batches of ${BATCH_SIZE}; a failed batch is counted, not fatal`, all.status === 200 && batchCalls === 2 && all.json.sent === 50 && all.json.failed === 12, JSON.stringify(all.json));
const sentNow = outbox.slice(sentBefore);
check("never to the unsubscribed or the non-consenting", !sentNow.some((m) => ["c@mail.example", "d@mail.example"].includes(m.to[0])));
check("each message has its own unsubscribe link and header", sentNow.every((m) => { const r = tables.subscribers.find((x) => x.email === m.to[0]); return m.headers["List-Unsubscribe"].includes(`t=${r.token}`) && m.text.includes(`t=${r.token}`); }));
check("batch calls carry an idempotency key", resendCalls.filter((c) => c.path === "/emails/batch").every((c) => /^update-/.test(c.headers["idempotency-key"])));
const logs = JSON.stringify(tables.mail_log);
check("mail_log records template, subject and counts", tables.mail_log.some((l) => l.template === "update" && l.recipients === 50 && l.failed === 12 && l.subject && l.sent_at));
check("mail_log holds no addresses and no bodies", !/@/.test(logs) && !/First\./.test(logs));
failBatchNo = -1;

console.log("bounce and complaint webhook");
const sign = (body, ts = Math.floor(clock / 1000), id = "msg_1") => {
  const key = Buffer.from(WHSEC.slice(6), "base64");
  return { "svix-id": id, "svix-timestamp": String(ts), "svix-signature": `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}` };
};
const bounce = JSON.stringify({ type: "email.bounced", data: { to: ["a@mail.example"], bounce: { type: "Permanent", subType: "General" } } });
check("verifySvix accepts a good signature", verifySvix(WHSEC, sign(bounce), bounce, clock));
check("and refuses a changed body", !verifySvix(WHSEC, sign(bounce), bounce.replace("a@", "b@"), clock));
check("and an old timestamp (replay)", !verifySvix(WHSEC, sign(bounce, Math.floor(clock / 1000) - 600), bounce, clock));
check("and no secret configured", !verifySvix("", sign(bounce), bounce, clock));
check("an unsigned request is refused and changes nothing", (await hit(mailEvents, { method: "POST", raw: bounce, origin: undefined })).status === 401 && !row("a@mail.example").unsubscribed_at);
const e1 = await hit(mailEvents, { method: "POST", raw: bounce, headers: sign(bounce), origin: undefined });
check("a hard bounce unsubscribes the address", e1.status === 200 && e1.json.unsubscribed === 1 && !!row("a@mail.example").unsubscribed_at);
const comp = JSON.stringify({ type: "email.complained", data: { to: ["Reader B <b@mail.example>"] } });
const e2 = await hit(mailEvents, { method: "POST", raw: comp, headers: sign(comp, undefined, "msg_2"), origin: undefined });
check("a spam complaint does too (Name <addr> form)", e2.json.unsubscribed === 1 && !!row("b@mail.example").unsubscribed_at);
const soft = { type: "email.bounced", data: { to: ["x@mail.example"], bounce: { type: "Temporary" } } };
check("a temporary bounce doesn't", addressesToDrop(soft).length === 0 && addressesToDrop({ type: "email.delivered", data: { to: ["x@mail.example"] } }).length === 0);

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
