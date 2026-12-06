/*
 * POST /api/unsubscribe {email, token} — stop update news. The token is the
 * one /api/subscribe returned, so nobody can unsubscribe someone else.
 */
import { handler, send, readJson } from "../lib/http.js";
import { checkToken, markUnsubscribed, normEmail } from "../lib/subscribers.js";

export default handler("POST", async (req, res) => {
  const body = await readJson(req);
  const email = normEmail(body.email);
  const token = String(body.token || "");
  if (!email || !token) return send(res, 400, { error: "Email and token are needed." });
  // Token compared in constant time (lib/subscribers.js), shared with /u.
  if (!(await checkToken(email, token))) return send(res, 404, { error: "That email isn't subscribed." });
  await markUnsubscribed(email);
  send(res, 200, { ok: true });
});
