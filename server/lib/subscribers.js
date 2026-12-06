/*
 * subscribers.js — the token check and the unsubscribe, shared by
 * POST /api/unsubscribe (the extension), /u (the link in every email and the
 * inbox's one-click button) and /api/mail-events (bounces, complaints).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { rest } from "./supabase.js";
import { deps } from "./deps.js";

/**
 * Constant-time string compare. Both sides are hashed first so a length
 * difference doesn't end the compare early either.
 */
export function safeEqual(a, b) {
  const h = (s) => createHash("sha256").update(String(s ?? "")).digest();
  return timingSafeEqual(h(a), h(b)) && String(a ?? "").length > 0;
}

export const normEmail = (e) => String(e || "").trim().toLowerCase();

export async function findSubscriber(email) {
  const rows = await rest("subscribers", `email=eq.${encodeURIComponent(normEmail(email))}&select=*`);
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

/**
 * The subscriber row when email and token match, else null. The row is read
 * by email and the token compared here in constant time, rather than put in
 * the database filter, so a guess can't be timed.
 */
export async function checkToken(email, token) {
  const e = normEmail(email);
  if (!e || !token) return null;
  const row = await findSubscriber(e);
  if (!row || !safeEqual(row.token, String(token))) return null;
  return row;
}

/** Marks the address unsubscribed. Already-unsubscribed rows keep their first date. */
export async function markUnsubscribed(email) {
  const e = normEmail(email);
  if (!e) return 0;
  const rows = await rest("subscribers", `email=eq.${encodeURIComponent(e)}&unsubscribed_at=is.null`, {
    method: "PATCH",
    prefer: "return=representation",
    body: { unsubscribed_at: new Date(deps.now()).toISOString(), updated_at: new Date(deps.now()).toISOString() },
  });
  return Array.isArray(rows) ? rows.length : 0;
}
