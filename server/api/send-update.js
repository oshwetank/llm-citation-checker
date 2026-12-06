/*
 * POST /api/send-update — the owner sends a "what's new" email. Owner only:
 * Authorization: Bearer <SEND_ADMIN_KEY>, compared in constant time.
 *
 * Body: { version, headline, intro, items: [{title, text}], ctaUrl, ctaLabel,
 *         testTo: "one@address" | all: true, dryRun: false }
 *
 * A dry run is the default: it renders the message, counts who would get it
 * and sends nothing. Mail goes out only with "dryRun": false. `all` sends to
 * rows with consent = true and unsubscribed_at null, in batches, each message
 * with that person's own unsubscribe link and List-Unsubscribe headers.
 *
 * What is recorded (table mail_log): template, subject, how many sent and
 * failed, when. Never an address and never a body.
 *
 * Example (from a terminal; the key stays in an env var, never in a file):
 *   curl -X POST "$BASE/api/send-update" -H "authorization: Bearer $SEND_ADMIN_KEY" \
 *     -H "content-type: application/json" -d @update.json
 */
import { handler, send, readJson } from "../lib/http.js";
import { rest } from "../lib/supabase.js";
import { deps } from "../lib/deps.js";
import { safeEqual, findSubscriber, normEmail } from "../lib/subscribers.js";
import { checkEmail } from "../lib/emailCheck.js";
import * as mailer from "../lib/mailer.js";
import { mailMissing, compose, BATCH_MAX } from "../lib/mailer.js";

export const BATCH_SIZE = 50;   // smaller than Resend's 100: a failed batch costs less
const PAGE = 1000;              // PostgREST's default row cap

function isOwner(req) {
  const want = String(deps.env.SEND_ADMIN_KEY || "");
  if (want.length < 24) return false; // not set, or too short to be a real secret
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  return !!m && safeEqual(m[1], want);
}

function updateVars(b) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12).map((i) => ({ title: String((i && i.title) || "").slice(0, 120), text: String((i && i.text) || "").slice(0, 600) })).filter((i) => i.title);
  return {
    version: String(b.version || "").slice(0, 20),
    headline: String(b.headline || "").slice(0, 120),
    intro: String(b.intro || "").slice(0, 600),
    items,
    ...(b.ctaUrl ? { ctaUrl: String(b.ctaUrl) } : {}),
    ...(b.ctaLabel ? { ctaLabel: String(b.ctaLabel).slice(0, 40) } : {}),
    ...(b.subject ? { subject: String(b.subject).slice(0, 150) } : {}),
  };
}

async function audience() {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const rows = await rest("subscribers", `consent=is.true&unsubscribed_at=is.null&select=email,token&order=email.asc&limit=${PAGE}&offset=${from}`);
    if (!Array.isArray(rows) || !rows.length) break;
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

async function log(entry) {
  try { await rest("mail_log", "", { method: "POST", prefer: "return=minimal", body: { ...entry, sent_at: new Date(deps.now()).toISOString() } }); } catch (_) { /* the send already happened; a missing log row mustn't hide that */ }
}

export default handler("POST", async (req, res) => {
  if (!isOwner(req)) return send(res, 401, { error: "Owner key needed." });
  const missing = mailMissing();
  if (missing.length) return send(res, 503, { error: `Mail isn't set up. Missing: ${missing.join(", ")}.` });
  const b = await readJson(req);
  const vars = updateVars(b);
  const dryRun = b.dryRun !== false;
  const testTo = b.testTo ? normEmail(b.testTo) : "";
  if (!!testTo === (b.all === true)) return send(res, 400, { error: "Give either testTo (one address) or all: true." });
  if (testTo && !checkEmail(testTo).ok) return send(res, 400, { error: "testTo isn't a valid address." });

  // Render once up front so a bad body fails before anything is sent.
  let preview;
  try { preview = compose("update", "preview@example.invalid", "PREVIEW", vars); } catch (e) { return send(res, 400, { error: e.message }); }

  if (testTo) {
    if (dryRun) return send(res, 200, { dryRun: true, recipients: 1, subject: preview.subject, text: preview.text });
    // A subscriber's own token makes their test link really work; anyone
    // else gets a link that opens the "not valid" page.
    const row = await findSubscriber(testTo);
    try { await mailer.send({ ...compose("update", testTo, (row && row.token) || "TEST-NOT-SUBSCRIBED", vars), tag: "update_test" }); } catch (e) { return send(res, 502, { error: e.message }); }
    await log({ template: "update-test", subject: preview.subject, recipients: 1, failed: 0 });
    return send(res, 200, { dryRun: false, sent: 1, failed: 0, subject: preview.subject });
  }

  const people = await audience();
  if (dryRun) return send(res, 200, { dryRun: true, recipients: people.length, batches: Math.ceil(people.length / BATCH_SIZE), subject: preview.subject, text: preview.text });

  let sent = 0, failed = 0;
  const stamp = `${vars.version || "x"}-${deps.now()}`;
  for (let i = 0; i < people.length; i += BATCH_SIZE) {
    const chunk = people.slice(i, i + Math.min(BATCH_SIZE, BATCH_MAX));
    try {
      const msgs = chunk.map((p) => ({ ...compose("update", p.email, p.token, vars), tag: "update" }));
      await mailer.sendBatch(msgs, `update-${stamp}-${i}`);
      sent += chunk.length;
    } catch (_) { failed += chunk.length; }
  }
  await log({ template: "update", subject: preview.subject, recipients: sent, failed });
  send(res, 200, { dryRun: false, sent, failed, subject: preview.subject });
});
