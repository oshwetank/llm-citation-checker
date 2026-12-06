/*
 * layout.js — the one shell every CitoSkeleton email sits in.
 *
 * Built the way large senders build mail, because mail clients are not
 * browsers: nested tables, inline styles, a 600 px column, a bulletproof
 * button (VML for Outlook), a hidden preheader, light and dark colours,
 * images as absolute https PNG/JPG with alt text and fixed sizes, and a
 * footer that says who sent it, why, and how to stop it.
 *
 * No dependencies and no network: pure string building, so the tests run
 * anywhere and the same functions can render at send time.
 */

export const BRAND = {
  name: "CitoSkeleton",
  accent: "#0062cc",
  accentDark: "#4d9cff",
  ink: "#14161c",
  muted: "#5a6070",
  line: "#e2e5ee",
  page: "#f6f7fb",
  card: "#ffffff",
  soft: "#e8f0fb",
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Escape text for HTML. Anything a person typed goes through this. */
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Only http(s) links are ever written into a message. */
export function safeUrl(u) {
  const s = String(u ?? "").trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

/* ---------- building blocks (each returns an HTML string for a table cell) ---------- */

export function heading(text) {
  return `<h1 class="ink" style="margin:0 0 12px 0;font-family:${FONT};font-size:24px;line-height:32px;font-weight:700;color:${BRAND.ink};">${esc(text)}</h1>`;
}

export function subheading(text) {
  return `<h2 class="ink" style="margin:28px 0 8px 0;font-family:${FONT};font-size:17px;line-height:24px;font-weight:700;color:${BRAND.ink};">${esc(text)}</h2>`;
}

export function paragraph(text) {
  return `<p class="body" style="margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:26px;color:${BRAND.ink};">${esc(text)}</p>`;
}

/** Same as paragraph, but `html` is trusted markup written in this repository. */
export function paragraphHtml(html) {
  return `<p class="body" style="margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:26px;color:${BRAND.ink};">${html}</p>`;
}

export function small(text) {
  return `<p class="muted" style="margin:0 0 12px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${BRAND.muted};">${esc(text)}</p>`;
}

/** A button that renders as a button in Outlook (VML) and everywhere else (a padded link). */
export function button(label, href) {
  const url = safeUrl(href);
  if (!url) return "";
  const L = esc(label);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr><td align="center" bgcolor="${BRAND.accent}" class="btn" style="border-radius:8px;background:${BRAND.accent};">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${esc(url)}" style="height:48px;v-text-anchor:middle;width:220px;" arcsize="17%" stroke="f" fillcolor="${BRAND.accent}"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${L}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${esc(url)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">${L}</a><!--<![endif]-->
</td></tr></table>`;
}

/** The six-digit code, large and spaced, easy to copy. */
export function codeBox(code) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 24px 0;"><tr><td align="center" class="soft" bgcolor="${BRAND.soft}" style="background:${BRAND.soft};border-radius:12px;padding:22px 12px;">
<div class="code" style="font-family:'SF Mono',Menlo,Consolas,'Courier New',monospace;font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;color:${BRAND.ink};">${code}</div>
</td></tr></table>`;
}

/** A row of three or fewer numbered steps. */
export function steps(items) {
  const rows = items.map((it, i) => `<tr><td width="40" valign="top" style="padding:0 0 18px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="28" height="28" bgcolor="${BRAND.soft}" class="soft" style="width:28px;height:28px;border-radius:14px;background:${BRAND.soft};font-family:${FONT};font-size:14px;line-height:28px;font-weight:700;color:${BRAND.accent};">${i + 1}</td></tr></table></td><td valign="top" style="padding:0 0 18px 0;"><div class="ink" style="font-family:${FONT};font-size:16px;line-height:24px;font-weight:700;color:${BRAND.ink};">${esc(it.title)}</div><div class="muted" style="font-family:${FONT};font-size:15px;line-height:23px;color:${BRAND.muted};">${esc(it.text)}</div></td></tr>`).join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 8px 0;">${rows}</table>`;
}

export function divider() {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 16px 0;"><tr><td class="line" style="height:1px;line-height:1px;font-size:1px;border-top:1px solid ${BRAND.line};">&nbsp;</td></tr></table>`;
}

/** A full-width picture. `src` must be an absolute https address to a PNG or JPG. */
export function image(src, alt, width = 600, height) {
  const url = safeUrl(src);
  if (!url) return "";
  const h = height ? ` height="${height}"` : "";
  return `<img src="${esc(url)}" width="${width}"${h} alt="${esc(alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;">`;
}

/* ---------- the shell ---------- */

/**
 * @param {object} o
 * @param {string} o.title        the <title>, for clients that show it
 * @param {string} o.preheader    the grey preview text beside the subject
 * @param {string} o.body         trusted HTML for the white card
 * @param {string} [o.hero]       trusted HTML for a picture above the card's text
 * @param {string} o.logoUrl      absolute https PNG, shown at 40 px
 * @param {object} o.footer       { reason, unsubscribeUrl?, privacyUrl?, supportEmail?, postalAddress? }
 */
export function shell({ title, preheader, body, hero = "", logoUrl, footer }) {
  const logo = safeUrl(logoUrl)
    ? `<img src="${esc(safeUrl(logoUrl))}" width="40" height="40" alt="" style="display:inline-block;vertical-align:middle;border:1px solid ${BRAND.line};border-radius:10px;margin-right:10px;">`
    : "";
  // The preheader is padded with invisible characters so the inbox preview
  // doesn't pull the first words of the body in after it.
  const pad = "&#8199;&#847; ".repeat(40);
  const links = [];
  if (footer.unsubscribeUrl && safeUrl(footer.unsubscribeUrl)) links.push(`<a href="${esc(safeUrl(footer.unsubscribeUrl))}" class="fl" style="color:${BRAND.muted};text-decoration:underline;">Unsubscribe</a>`);
  if (footer.privacyUrl && safeUrl(footer.privacyUrl)) links.push(`<a href="${esc(safeUrl(footer.privacyUrl))}" class="fl" style="color:${BRAND.muted};text-decoration:underline;">Privacy</a>`);
  if (footer.supportEmail && /^[^\s@<>"']+@[^\s@<>"']+$/.test(footer.supportEmail)) links.push(`<a href="mailto:${esc(footer.supportEmail)}" class="fl" style="color:${BRAND.muted};text-decoration:underline;">Contact us</a>`);
  const address = footer.postalAddress ? `<div style="margin-top:8px;">${esc(footer.postalAddress)}</div>` : "";
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
  table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}
  img{-ms-interpolation-mode:bicubic;}
  a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;}
  @media screen and (max-width:620px){
    .wrap{width:100%!important;}
    .pad{padding-left:22px!important;padding-right:22px!important;}
    .code{font-size:30px!important;letter-spacing:6px!important;}
  }
  @media (prefers-color-scheme:dark){
    body,.page{background:#0f1116!important;}
    .card{background:#171a21!important;}
    .ink,.body{color:#eef0f5!important;}
    .muted,.fl{color:#a2a8b8!important;}
    .soft{background:#1d2a3d!important;}
    .code{color:#eef0f5!important;}
    .line{border-color:#2a2f3a!important;}
    .btn{background:${BRAND.accentDark}!important;}
    .btn a{color:#0b0d12!important;}
  }
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${BRAND.page};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${BRAND.page};opacity:0;">${esc(preheader)}${pad}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.page}" style="background:${BRAND.page};">
<tr><td align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
  <tr><td class="pad" style="padding:0 4px 20px 4px;font-family:${FONT};font-size:18px;line-height:40px;font-weight:700;color:${BRAND.ink};" ><span class="ink">${logo}<span style="vertical-align:middle;">${esc(BRAND.name)}</span></span></td></tr>
  <tr><td class="card" bgcolor="${BRAND.card}" style="background:${BRAND.card};border-radius:14px;overflow:hidden;border:1px solid ${BRAND.line};">
    ${hero ? `<div style="border-radius:14px 14px 0 0;overflow:hidden;line-height:0;font-size:0;">${hero}</div>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="pad" style="padding:36px 40px 28px 40px;">
      ${body}
    </td></tr></table>
  </td></tr>
  <tr><td class="pad muted" align="center" style="padding:24px 24px 8px 24px;font-family:${FONT};font-size:12px;line-height:19px;color:${BRAND.muted};">
    <div>${esc(footer.reason)}</div>
    ${links.length ? `<div style="margin-top:8px;">${links.join(" &nbsp;·&nbsp; ")}</div>` : ""}
    ${address}
    <div style="margin-top:8px;">${esc(BRAND.name)}${footer.unsubscribeUrl ? " &middot; We never sell or share your email address." : ""}</div>
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

/** Plain text from the same pieces, for the text/plain part of the message. */
export function toText(parts) {
  return parts.filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
