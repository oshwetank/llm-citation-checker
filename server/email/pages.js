/*
 * pages.js — the few web pages the server shows a person (the unsubscribe
 * link), in the same shell as the emails so they look like they came from
 * the same place. A real <form> button, not a link: the page itself never
 * changes anything on GET, because mail scanners open every link.
 */
import { BRAND, esc, shell, heading, paragraph, small } from "./layout.js";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function formButton(label) {
  // action="" posts back to the same address, query string included.
  return `<form method="post" action="" style="margin:24px 0;"><input type="hidden" name="confirm" value="1"><button type="submit" class="btn" style="cursor:pointer;border:0;border-radius:8px;background:${BRAND.accent};padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;">${esc(label)}</button></form>`;
}

function page(title, body, assetBase) {
  return shell({
    title: `${title} · ${BRAND.name}`,
    preheader: "",
    body,
    logoUrl: assetBase ? `${assetBase}/email/logo.png` : "",
    footer: { reason: "CitoSkeleton update news. We never sell or share your email address." },
  });
}

export function unsubscribeAsk(email, assetBase) {
  return page("Unsubscribe", [
    heading("Unsubscribe from update news?"),
    paragraph(`${email} will stop getting CitoSkeleton update emails.`),
    formButton("Unsubscribe"),
    small("Sign-in codes you ask for are not affected."),
  ].join("\n"), assetBase);
}

export function unsubscribeDone(email, assetBase) {
  return page("Unsubscribed", [
    heading("You're unsubscribed"),
    paragraph(`We won't send update news to ${email} again.`),
    small("Changed your mind? Leave your email in the extension's Settings and tick the box again."),
  ].join("\n"), assetBase);
}

export function unsubscribeBad(assetBase) {
  return page("Link not valid", [
    heading("This link isn't valid"),
    paragraph("It may be incomplete, or from an older email. Use the Unsubscribe link in your most recent CitoSkeleton email, or reply to that email and we'll take you off the list."),
  ].join("\n"), assetBase);
}
