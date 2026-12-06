/*
 * POST /api/mail-events — Resend's webhook. A hard bounce or a spam
 * complaint unsubscribes the address, because mailing it again hurts the
 * sending domain's reputation (and, for a complaint, ignores a clear "no").
 *
 * Resend signs webhooks the Svix way, checked here by hand with node:crypto
 * so the server stays dependency-free:
 *   signed text  = `${svix-id}.${svix-timestamp}.${raw body}`
 *   key          = base64-decode(secret without its "whsec_" prefix)
 *   svix-signature = space-separated "v1,<base64 HMAC-SHA256>" (any may match)
 * Timestamps more than 5 minutes off are refused (replays).
 *
 * The raw body matters: re-serialised JSON doesn't match the signature, so
 * the stream is read here and never through readJson().
 *
 * Settings: RESEND_WEBHOOK_SECRET (Resend → Webhooks → the endpoint's secret).
 * Subscribe the endpoint to email.bounced and email.complained.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { handler, send } from "../lib/http.js";
import { deps } from "../lib/deps.js";
import { markUnsubscribed } from "../lib/subscribers.js";

const TOLERANCE_S = 5 * 60;

export async function rawBody(req, limit = 256 * 1024) {
  let size = 0;
  const chunks = [];
  try {
    for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error("Too large."), { status: 413 }); chunks.push(Buffer.from(c)); }
  } catch (e) { if (e.status) throw e; }
  if (chunks.length) return Buffer.concat(chunks).toString("utf8");
  // Only if the platform had already consumed the stream into a string.
  if (typeof req.body === "string") return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
  return "";
}

export function verifySvix(secret, headers, body, nowMs) {
  const id = headers["svix-id"], ts = headers["svix-timestamp"], sigs = headers["svix-signature"];
  if (!secret || !id || !ts || !sigs) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(nowMs / 1000 - t) > TOLERANCE_S) return false;
  const key = Buffer.from(String(secret).replace(/^whsec_/, ""), "base64");
  const want = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest();
  return String(sigs).split(" ").some((part) => {
    const [ver, b64] = part.split(",");
    if (ver !== "v1" || !b64) return false;
    const got = Buffer.from(b64, "base64");
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

/** Which addresses this event should unsubscribe, if any. */
export function addressesToDrop(evt) {
  const d = (evt && evt.data) || {};
  const to = (Array.isArray(d.to) ? d.to : [d.to]).filter(Boolean).map(String);
  if (evt.type === "email.complained") return to;
  if (evt.type === "email.bounced" && (!d.bounce || d.bounce.type !== "Temporary")) return to;
  return [];
}

export default handler("POST", async (req, res) => {
  const body = await rawBody(req);
  if (!verifySvix(deps.env.RESEND_WEBHOOK_SECRET, req.headers, body, deps.now())) return send(res, 401, { error: "Bad signature." });
  let evt;
  try { evt = JSON.parse(body); } catch (_) { return send(res, 400, { error: "Not JSON." }); }
  const drop = addressesToDrop(evt);
  let changed = 0;
  // Addresses from "Name <a@b>" forms too.
  for (const a of drop) changed += await markUnsubscribed((/<([^>]+)>/.exec(a) || [null, a])[1]);
  send(res, 200, { ok: true, type: evt.type, unsubscribed: changed });
});
