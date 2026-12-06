/*
 * mailer.js — the only place that sends mail, through Resend's HTTPS API
 * with plain fetch (no SDK, like the rest of this server). deps.fetch is the
 * one way out, so tests never touch the network.
 *
 * Every message carries both an HTML and a plain-text part, and every
 * marketing message the List-Unsubscribe headers render() returned: Gmail and
 * Yahoo require the one-click form from bulk senders (Feb 2024 rules), and a
 * message without a text part scores worse with spam filters.
 *
 * Settings (Vercel env vars, never in the repository):
 *   RESEND_API_KEY       the sending key
 *   MAIL_FROM            "CitoSkeleton <hello@mail.example>"
 *   MAIL_REPLY_TO        an inbox someone reads
 *   MAIL_POSTAL_ADDRESS  the footer's postal address (CAN-SPAM)
 *   PUBLIC_BASE          this deployment's own https address: pictures and /u
 *   MAIL_PRIVACY_URL, MAIL_CTA_URL   optional links in the footer and button
 */
import { deps } from "./deps.js";
import { render } from "../email/templates.js";

const API = "https://api.resend.com";
export const BATCH_MAX = 100; // Resend's own limit per batch call

const env = () => deps.env;
const base = () => String(env().PUBLIC_BASE || "").replace(/\/+$/, "");

/** Can this deployment send marketing mail at all? Lists what's missing. */
export function mailMissing() {
  const e = env();
  const need = ["RESEND_API_KEY", "MAIL_FROM", "MAIL_REPLY_TO", "MAIL_POSTAL_ADDRESS", "PUBLIC_BASE"];
  const missing = need.filter((k) => !String(e[k] || "").trim());
  if (e.PUBLIC_BASE && !/^https:\/\//i.test(String(e.PUBLIC_BASE))) missing.push("PUBLIC_BASE (must be https)");
  return missing;
}
export const mailConfigured = () => mailMissing().length === 0;

/** The person's own one-click unsubscribe address (GET shows a page, POST unsubscribes). */
export function unsubscribeUrl(email, token) {
  return `${base()}/u?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
}

/** The variables every marketing template needs, for one recipient. */
export function mailVars(email, token, extra = {}) {
  const e = env();
  return {
    assetBase: base(),
    unsubscribeUrl: unsubscribeUrl(email, token),
    postalAddress: String(e.MAIL_POSTAL_ADDRESS || "").trim(),
    supportEmail: String(e.MAIL_REPLY_TO || "").trim(),
    privacyUrl: e.MAIL_PRIVACY_URL || "",
    ctaUrl: e.MAIL_CTA_URL || "",
    ...extra,
  };
}

/** render() for one recipient, shaped as a message for send()/sendBatch(). */
export function compose(template, email, token, extra = {}) {
  const r = render(template, mailVars(email, token, extra));
  return { to: email, subject: r.subject, html: r.html, text: r.text, headers: r.headers || {} };
}

function payload(m) {
  if (!m || !m.to || !m.subject) throw new Error("A message needs to and subject");
  if (!m.html || !m.text) throw new Error("A message needs both an html and a text part");
  const e = env();
  return {
    from: e.MAIL_FROM,
    to: [m.to],
    reply_to: e.MAIL_REPLY_TO || undefined,
    subject: m.subject,
    html: m.html,
    text: m.text,
    headers: m.headers && Object.keys(m.headers).length ? m.headers : undefined,
    ...(m.tag ? { tags: [{ name: "template", value: String(m.tag).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) }] } : {}),
  };
}

async function post(path, body, idempotencyKey) {
  const key = env().RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY isn't set");
  const res = await deps.fetch(`${API}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }
  if (!res.ok) {
    // Resend's error message only: it never echoes the key, and we never log
    // the recipient or the body.
    const err = new Error(`Resend ${res.status}: ${(data && (data.message || data.name)) || "send failed"}`);
    err.upstream = res.status;
    throw err;
  }
  return data;
}

/** Sends one message. Resolves to { id }. */
export async function send(m) {
  const d = await post("/emails", payload(m));
  return { id: d && d.id };
}

/** Sends up to BATCH_MAX messages in one call, each with its own headers. */
export async function sendBatch(messages, idempotencyKey) {
  if (!messages.length) return { ids: [] };
  if (messages.length > BATCH_MAX) throw new Error(`At most ${BATCH_MAX} messages per batch`);
  const d = await post("/emails/batch", messages.map(payload), idempotencyKey);
  return { ids: ((d && d.data) || []).map((x) => x.id) };
}
