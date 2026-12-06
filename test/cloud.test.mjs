/*
 * cloud.test.mjs — the extension's account and sharing client (0.82.0),
 * against a stand-in server: sign in with a code, the session refreshed when
 * it runs out, share a file and open it by code, errors in plain words.
 */
import { makeCloud, cloudReady, signupReady, normCode, CloudError } from "../src/lib/cloud.js";
import { readFileSync } from "node:fs";

let failures = 0;
const check = (label, cond, detail) => {
  if (cond) console.log(`  ✓ ${label}`);
  else { failures++; console.log(`  ✗ ${label}${detail !== undefined ? ` — ${detail}` : ""}`); }
};

const cfg = { apiBase: "https://api.example/", supabaseUrl: "https://sb.example", supabaseAnonKey: "anon" };
let clock = 1_000_000;
let stored = null;
const log = [];
const store = new Map();
let offline = false;
const json = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body), arrayBuffer: async () => body });
let issued = 0;
const fetch = async (url, opts = {}) => {
  if (offline) throw new TypeError("Failed to fetch");
  const u = new URL(url);
  const method = opts.method || "GET";
  const body = opts.body && typeof opts.body === "string" ? JSON.parse(opts.body) : opts.body;
  log.push({ method, path: u.pathname + u.search, auth: (opts.headers || {}).authorization || "", apikey: (opts.headers || {}).apikey || "" });
  if (u.pathname === "/auth/v1/otp") return body.email.includes("@") ? json(200, {}) : json(400, { msg: "Unable to validate email address: invalid format" });
  if (u.pathname === "/auth/v1/verify") return body.token === "123456" ? json(200, { access_token: `at${++issued}`, refresh_token: "rt1", expires_in: 3600, user: { id: "u1", email: body.email } }) : json(403, { error_code: "otp_expired", msg: "Token has expired or is invalid" });
  if (u.pathname === "/auth/v1/token") return body.refresh_token === "rt1" ? json(200, { access_token: `at${++issued}`, refresh_token: "rt1", expires_in: 3600, user: { id: "u1", email: "asha@zento.example" } }) : json(400, { msg: "Invalid Refresh Token" });
  if (u.pathname === "/auth/v1/logout") return json(204, {});
  if (u.pathname === "/api/profile") return method === "POST" ? json(200, { display_name: body.display_name }) : json(200, { display_name: "Asha", email: "asha@zento.example" });
  if (u.pathname === "/api/share" && method === "POST" && !u.searchParams.get("done")) return json(200, { code: "ABCDEFGHJK", uploadUrl: "https://sb.example/storage/v1/object/upload/sign/shares/u1/ABCDEFGHJK.cito?token=t" });
  if (u.pathname.startsWith("/storage/v1/object/upload/sign/")) { store.set("ABCDEFGHJK", opts.body); return json(200, {}); }
  if (u.pathname === "/api/share" && method === "POST") return json(200, { ok: true });
  if (u.pathname === "/api/share" && method === "GET" && u.searchParams.get("code")) return u.searchParams.get("code") === "ABCDEFGHJK" ? json(200, { name: "Zento", from: "Asha", downloadUrl: "https://sb.example/storage/v1/object/sign/shares/u1/ABCDEFGHJK.cito?token=d" }) : json(404, { error: "That code doesn't open a campaign." });
  if (u.pathname.startsWith("/storage/v1/object/sign/")) return json(200, store.get("ABCDEFGHJK"));
  if (u.pathname === "/api/share" && method === "GET") return json(200, { shares: [{ code: "ABCDEFGHJK", name: "Zento" }] });
  if (u.pathname === "/api/share" && method === "DELETE") return json(200, { ok: true });
  if (u.pathname === "/api/subscribe") return json(200, { ok: true, token: "unsub-1" });
  return json(404, { error: "no route" });
};
const cloud = makeCloud(cfg, { fetch, now: () => clock, load: async () => stored, save: async (s) => { stored = s; } });
const err = async (f) => { try { await f(); return null; } catch (e) { return e; } };

console.log("\nswitched on only when configured");
check("empty config is off", !cloudReady({ apiBase: "", supabaseUrl: "", supabaseAnonKey: "" }));
check("full config is on", cloudReady(cfg));

console.log("\nemail for updates without accounts (1.1.5)");
const serverOnly = { apiBase: "https://api.example", supabaseUrl: "", supabaseAnonKey: "" };
check("server address alone: updates email on", signupReady(serverOnly));
check("…while accounts stay off", !cloudReady(serverOnly));
check("no server, or not https: off", !signupReady({ apiBase: "" }) && !signupReady({ apiBase: "http://api.example" }) && !signupReady(null));
{
  const seen = [];
  const only = makeCloud(serverOnly, { fetch: async (url, opts) => { seen.push(url); return { ok: true, status: 200, json: async () => ({ ok: true, token: "t9" }), text: async () => JSON.stringify({ ok: true, token: "t9" }) }; }, load: async () => null, save: async () => {} });
  const r = await only.subscribe("asha@zento.example");
  check("subscribe goes to the server with no Supabase settings", r.token === "t9" && seen.length === 1 && seen[0] === "https://api.example/api/subscribe");
}
const bg = readFileSync(new URL("../src/background.js", import.meta.url), "utf8");
const syncAt = bg.indexOf("async function syncSignup");
const sync = bg.slice(syncAt, bg.indexOf("chrome.runtime.onStartup", syncAt));
check("the worker sends the address when only the server is set", /signupReady\(CLOUD\)/.test(sync) && !/cloudOn\(\)/.test(sync));

console.log("\nsign in with an emailed code");
check("a code is asked for, with the public key", (await cloud.requestCode("asha@zento.example")).ok && log.at(-1).path === "/auth/v1/otp" && log.at(-1).apikey === "anon");
const bad = await err(() => cloud.verifyCode("asha@zento.example", "000000"));
check("a wrong code says so", bad instanceof CloudError && /expired or is invalid/.test(bad.message) && stored === null);
const s = await cloud.verifyCode("asha@zento.example", " 123 456 ");
check("the right code signs in (spaces forgiven)", s.access_token === "at1" && stored.user.email === "asha@zento.example" && stored.expires_at === clock + 3600e3);
check("still fresh: no refresh", (await cloud.session()).access_token === "at1" && !log.some((l) => l.path.startsWith("/auth/v1/token")));
clock += 3590e3;
check("near expiry it refreshes", (await cloud.session()).access_token === "at2" && log.some((l) => l.path.startsWith("/auth/v1/token")));

console.log("\nprofile");
await cloud.saveProfile("  Asha K  ");
check("the name is saved and kept with the session", stored.user.name === "Asha K" && log.at(-1).auth === "Bearer at2");

console.log("\nshare and open by code");
const file = new Uint8Array([0x1f, 0x8b, 1, 2, 3]).buffer;
const up = await cloud.shareUpload(file, { name: "Zento", counts: { answers: 3 } });
const order = log.slice(-3).map((l) => `${l.method} ${l.path.split("?")[0]}`);
check("code, upload straight to storage, confirm", up.code === "ABCDEFGHJK" && order.join(" | ") === "POST /api/share | PUT /storage/v1/object/upload/sign/shares/u1/ABCDEFGHJK.cito | POST /api/share", order.join(" | "));
check("the storage upload carries no sign-in token", log.at(-2).auth === "");
const got = await cloud.shareFetch("abcde-fghjk");
check("opened by code, typed loosely", got.meta.name === "Zento" && got.bytes === file);
check("a short code is caught before asking", /10 letters/.test((await err(() => cloud.shareFetch("abc"))).message));
check("an unknown code says so", /doesn't open a campaign/.test((await err(() => cloud.shareFetch("ZZZZZZZZZZ"))).message));
check("my shares", (await cloud.shareList()).length === 1);
check("stop sharing", (await cloud.shareRevoke("ABCDEFGHJK")).ok);

console.log("\nupdates");
check("subscribe needs no sign-in", (await cloud.subscribe("asha@zento.example")).token === "unsub-1" && log.at(-1).auth === "");

console.log("\nwhen things go wrong");
offline = true;
check("offline, in plain words", /Couldn't reach the server/.test((await err(() => cloud.shareList())).message));
offline = false;
stored = { ...stored, refresh_token: "revoked", expires_at: 0 };
check("a dead session signs out", (await cloud.session()) === null && stored === null);
check("signed out, sharing says where to sign in", /About → Account/.test((await err(() => cloud.shareList())).message));
await cloud.verifyCode("asha@zento.example", "123456");
await cloud.signOut();
check("sign out forgets the session", stored === null && log.at(-1).path === "/auth/v1/logout");
check("codes normalised", normCode(" ab-cd efgh jk ") === "ABCDEFGHJK");

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
