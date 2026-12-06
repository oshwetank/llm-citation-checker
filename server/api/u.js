/*
 * /u?e=<email>&t=<token> — the unsubscribe link in every marketing email
 * (vercel.json rewrites /u here).
 *
 *  GET   shows a page with one "Unsubscribe" button and changes nothing.
 *        Mail scanners (Outlook Safe Links, corporate gateways) open every
 *        link in a message; a GET that unsubscribed would take people off
 *        the list who never asked.
 *  POST  unsubscribes. Two senders reach it: the page's button, and the
 *        inbox's own "Unsubscribe" button, which posts the body
 *        "List-Unsubscribe=One-Click" (RFC 8058, required of bulk senders by
 *        Gmail and Yahoo) and expects a plain 200.
 *
 * Not wrapped by lib/http.js handler(): that only answers the extension's
 * origin, and both callers here are a browser page or a mail provider.
 */
import { deps } from "../lib/deps.js";
import { queryOf, configured } from "../lib/http.js";
import { checkToken, markUnsubscribed } from "../lib/subscribers.js";
import { unsubscribeAsk, unsubscribeDone, unsubscribeBad } from "../email/pages.js";

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src https:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

function html(res, status, body) {
  res.statusCode = status;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-security-policy", CSP);
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader("x-robots-tag", "noindex, nofollow");
  res.setHeader("x-content-type-options", "nosniff");
  res.end(body);
}

function plain(res, status, body) {
  res.statusCode = status;
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(body);
}

// The POST body is only read to tell the two callers apart; it is small.
async function bodyText(req) {
  try {
    if (typeof req.body === "string") return req.body;
    if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
    if (req.body && typeof req.body === "object") return new URLSearchParams(req.body).toString();
    let size = 0;
    const chunks = [];
    for await (const c of req) { size += c.length; if (size > 8192) break; chunks.push(c); }
    return Buffer.concat(chunks).toString("utf8");
  } catch (_) { return ""; }
}

export default async function u(req, res) {
  const assetBase = String(deps.env.PUBLIC_BASE || "").replace(/\/+$/, "");
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("allow", "GET, POST"); return plain(res, 405, "Method not allowed."); }
  if (!configured()) return plain(res, 503, "The server isn't set up yet.");
  const q = queryOf(req);
  const email = String(q.e || "");
  const token = String(q.t || "");
  try {
    const row = await checkToken(email, token);
    if (req.method === "GET") return row ? html(res, 200, unsubscribeAsk(row.email, assetBase)) : html(res, 404, unsubscribeBad(assetBase));
    const oneClick = /(^|&)List-Unsubscribe=One-Click(&|$)/i.test((await bodyText(req)).trim());
    if (!row) return oneClick ? plain(res, 404, "Unknown link.") : html(res, 404, unsubscribeBad(assetBase));
    await markUnsubscribed(row.email);
    return oneClick ? plain(res, 200, "Unsubscribed.") : html(res, 200, unsubscribeDone(row.email, assetBase));
  } catch (_) {
    return plain(res, 500, "Something went wrong on the server. Try again in a minute.");
  }
}
