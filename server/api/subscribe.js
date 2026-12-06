/*
 * POST /api/subscribe {email, consent, source} — an email for update news
 * (0.82.0). The same checks as the extension (lib/emailCheck.js, a copy kept
 * identical by a test), plus one only a server can make: does the domain
 * take mail at all (an MX lookup). Returns a token the extension keeps, so
 * the same person, and only they, can unsubscribe.
 *
 * 1.1.6: refuses a domain whose mail servers belong to a throwaway service
 * (new throwaway domains often reuse the same servers).
 */
import { handler, send, readJson } from "../lib/http.js";
import { rest } from "../lib/supabase.js";
import { deps } from "../lib/deps.js";
import { checkEmail, isListedDomain, EMAIL_MESSAGES } from "../lib/emailCheck.js";
import { findSubscriber } from "../lib/subscribers.js";
import * as mailer from "../lib/mailer.js";
import { mailConfigured, compose } from "../lib/mailer.js";

/**
 * The domain's mail servers. status "none": it clearly takes no mail;
 * "unknown": the lookup was slow or broken, so the address is let through
 * rather than turn a real person away.
 */
export async function mailServers(domain) {
  try {
    const mx = await Promise.race([deps.resolveMx(domain), new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), 4000))]);
    return Array.isArray(mx) && mx.length > 0 ? { status: "ok", hosts: mx.map((m) => String(m.exchange || "")) } : { status: "none", hosts: [] };
  } catch (e) {
    return { status: e && (e.code === "ENOTFOUND" || e.code === "ENODATA") ? "none" : "unknown", hosts: [] };
  }
}

export async function domainTakesMail(domain) {
  return (await mailServers(domain)).status !== "none";
}

export default handler("POST", async (req, res) => {
  const body = await readJson(req);
  if (body.consent !== true) return send(res, 400, { error: "Tick the box to say we may email you." });
  const r = checkEmail(body.email);
  if (!r.ok) return send(res, 400, { error: r.message, reason: r.reason });
  const domain = r.email.split("@")[1];
  const mail = await mailServers(domain);
  if (mail.status === "none") return send(res, 400, { error: `${domain} doesn't receive email. Check the spelling?`, reason: "no-mx" });
  if (mail.hosts.some(isListedDomain)) return send(res, 400, { error: EMAIL_MESSAGES.disposable, reason: "disposable-mx" });
  const existing = await findSubscriber(r.email);
  const active = !!(existing && existing.consent && !existing.unsubscribed_at);
  // A repeat subscribe keeps the token, so the unsubscribe link in the
  // welcome mail they already have keeps working. Someone who unsubscribed
  // and signs up again has given consent afresh: new token, and the welcome
  // mail goes out again.
  const token = active && existing.token ? existing.token : deps.randomBytes(18).toString("base64url");
  const row = { email: r.email, consent: true, source: String(body.source || "extension").slice(0, 40), token, unsubscribed_at: null, updated_at: new Date(deps.now()).toISOString() };
  await rest("subscribers", "on_conflict=email", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: row,
  });
  const welcome = await sendWelcome(r.email, token, !active);
  send(res, 200, { ok: true, email: r.email, token, welcome });
});

/**
 * Sends the welcome mail at most once per consent. The row is claimed first
 * (welcome_sent_at set only where it is still null), so two subscribes racing
 * can't both send. A failed send gives the claim back and never fails the
 * subscription: the address is saved either way.
 * Returns "sent", "skipped" (already sent, or mail not set up) or "failed".
 */
export async function sendWelcome(email, token, freshConsent = false) {
  if (!mailConfigured()) return "skipped";
  let claimed;
  try {
    // Kept out of the upsert above on purpose: if the welcome_sent_at column
    // isn't there yet (schema.sql not re-run), subscribing must still work.
    if (freshConsent) await rest("subscribers", `email=eq.${encodeURIComponent(email)}`, { method: "PATCH", prefer: "return=minimal", body: { welcome_sent_at: null } });
    claimed = await rest("subscribers", `email=eq.${encodeURIComponent(email)}&welcome_sent_at=is.null`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { welcome_sent_at: new Date(deps.now()).toISOString() },
    });
  } catch (_) { return "failed"; }
  if (!Array.isArray(claimed) || !claimed.length) return "skipped";
  try {
    await mailer.send({ ...compose("welcome", email, token), tag: "welcome" });
    return "sent";
  } catch (_) {
    try { await rest("subscribers", `email=eq.${encodeURIComponent(email)}`, { method: "PATCH", prefer: "return=minimal", body: { welcome_sent_at: null } }); } catch (__) { /* best effort */ }
    return "failed";
  }
}
