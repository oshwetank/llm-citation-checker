/*
 * templates.js — every email CitoSkeleton sends.
 *
 * Two kinds, handled differently on purpose:
 *
 *  - Transactional (the sign-in code). Asked for by the person, one at a
 *    time. No unsubscribe link: you can't opt out of a code you just
 *    requested. Sent by Supabase Auth, which only takes HTML and fills in
 *    its own {{ .Token }} and {{ .Email }}, so those pass through untouched.
 *
 *  - Marketing (welcome, updates). Sent only to people who ticked the box.
 *    Each one MUST carry an unsubscribe link and the sender's postal
 *    address (CAN-SPAM, GDPR and the Gmail/Yahoo bulk-sender rules); render()
 *    refuses to build one without them, and `headers()` supplies the
 *    one-click List-Unsubscribe headers the big inboxes now require.
 *
 * Every value that came from outside goes through esc() or safeUrl().
 */
import { BRAND, esc, safeUrl, shell, heading, subheading, paragraph, paragraphHtml, small, button, codeBox, steps, divider, image, toText } from "./layout.js";

const oneLine = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();

/* ---------- transactional: the sign-in code (pasted into Supabase) ---------- */

export const SIGN_IN_SUBJECT = "{{ .Token }} is your CitoSkeleton sign-in code";

export function signInCode({ assetBase }) {
  const logoUrl = `${assetBase}/email/logo.png`;
  const body = [
    heading("Your sign-in code"),
    paragraph("Enter this code in the CitoSkeleton extension to finish signing in."),
    codeBox("{{ .Token }}"),
    small("The code works once and expires in 15 minutes."),
    divider(),
    subheading("Didn't ask for this?"),
    small("Someone may have typed your address by mistake. Ignore this email and nothing happens: nobody can sign in without the code. Never read it out or forward it, and we will never ask you for it."),
  ].join("\n");
  const html = shell({
    title: "Your CitoSkeleton sign-in code",
    preheader: "Use this code to finish signing in. It expires in 15 minutes.",
    body,
    logoUrl,
    footer: { reason: "You received this because someone asked to sign in to CitoSkeleton with {{ .Email }}." },
  });
  const text = toText([
    "Your CitoSkeleton sign-in code",
    "Enter this code in the CitoSkeleton extension to finish signing in:",
    "{{ .Token }}",
    "The code works once and expires in 15 minutes.",
    "Didn't ask for this? Ignore this email. Nobody can sign in without the code. Never share it.",
  ]);
  return { subject: SIGN_IN_SUBJECT, html, text };
}

/* ---------- marketing ---------- */

function requireMarketing(v) {
  if (!safeUrl(v.assetBase)) throw new Error("assetBase must be an https address");
  if (!safeUrl(v.unsubscribeUrl)) throw new Error("A marketing email needs an https unsubscribeUrl");
  if (!String(v.postalAddress || "").trim()) throw new Error("A marketing email needs the sender's postal address");
}

function textFooter(v) {
  return [
    "--",
    "You received this because you asked for CitoSkeleton update news.",
    `Unsubscribe: ${safeUrl(v.unsubscribeUrl)}`,
    safeUrl(v.privacyUrl) ? `Privacy: ${safeUrl(v.privacyUrl)}` : "",
    String(v.postalAddress).trim(),
  ].filter(Boolean).join("\n");
}

function marketingFooter(v, reason) {
  return { reason, unsubscribeUrl: v.unsubscribeUrl, privacyUrl: v.privacyUrl, supportEmail: v.supportEmail, postalAddress: v.postalAddress };
}

/** Sent once, right after someone asks for update news. */
export function welcome(v) {
  requireMarketing(v);
  const hero = image(`${v.assetBase}/email/hero.jpg`, "CitoSkeleton: see what AI answer engines cite", 600, 240);
  const list = [
    { title: "Ask an AI engine something that matters to you", text: "Use ChatGPT, Gemini, Perplexity, Grok or Google's AI Mode as you normally would. CitoSkeleton records what each one sends your browser." },
    { title: "Open CitoSkeleton to see what it found", text: "The sources an answer cited, the searches behind it, and the brands and products it named." },
    { title: "Turn it into a campaign", text: "Ask many prompts on many engines, then compare brands and sources across them, run by run." },
  ];
  const body = [
    heading("Welcome to CitoSkeleton"),
    paragraph("Thanks for asking for updates. Here is the quickest way to see what AI answer engines say about your brand, and where they got it."),
    steps(list),
    button(v.ctaLabel || "Open CitoSkeleton", v.ctaUrl),
    divider(),
    small("What to expect from us: a short note when something worth knowing ships. Everything CitoSkeleton captures stays in your browser."),
  ].join("\n");
  const html = shell({
    title: "Welcome to CitoSkeleton",
    preheader: "Three steps to your first look at what AI engines cite.",
    hero,
    body,
    logoUrl: `${v.assetBase}/email/logo.png`,
    footer: marketingFooter(v, "You received this because you asked for CitoSkeleton update news. If that wasn't you, unsubscribe and we'll stop."),
  });
  const text = toText([
    "Welcome to CitoSkeleton",
    "Thanks for asking for updates. Here is the quickest way to see what AI answer engines say about your brand, and where they got it.",
    ...list.map((s, i) => `${i + 1}. ${s.title}\n   ${s.text}`),
    safeUrl(v.ctaUrl) ? `${v.ctaLabel || "Open CitoSkeleton"}: ${safeUrl(v.ctaUrl)}` : "",
    "What to expect from us: a short note when something worth knowing ships. Everything CitoSkeleton captures stays in your browser.",
    textFooter(v),
  ]);
  return { subject: "Welcome to CitoSkeleton", html, text };
}

/**
 * A "what's new" note.
 * v.version, v.headline, v.intro, v.items: [{ title, text }], optional ctaUrl / ctaLabel.
 */
export function update(v) {
  requireMarketing(v);
  const items = Array.isArray(v.items) ? v.items.filter((i) => i && i.title) : [];
  if (!items.length) throw new Error("An update needs at least one item");
  const subject = oneLine(v.subject || `What's new in CitoSkeleton ${v.version || ""}`);
  const itemHtml = items.map((i) => subheading(i.title) + paragraph(i.text || "")).join("\n");
  const body = [
    heading(v.headline || "What's new"),
    v.version ? small(`Version ${v.version}`) : "",
    v.intro ? paragraph(v.intro) : "",
    itemHtml,
    button(v.ctaLabel || "See what's new", v.ctaUrl),
    divider(),
    small("Reload the extension at chrome://extensions to get the update if it hasn't arrived yet."),
  ].join("\n");
  const html = shell({
    title: subject,
    preheader: oneLine(v.preheader || v.intro || subject),
    hero: image(`${v.assetBase}/email/hero.jpg`, "CitoSkeleton", 600, 240),
    body,
    logoUrl: `${v.assetBase}/email/logo.png`,
    footer: marketingFooter(v, "You received this because you asked for CitoSkeleton update news."),
  });
  const text = toText([
    v.headline || "What's new",
    v.version ? `Version ${v.version}` : "",
    v.intro || "",
    ...items.map((i) => `${i.title}\n${i.text || ""}`),
    safeUrl(v.ctaUrl) ? `${v.ctaLabel || "See what's new"}: ${safeUrl(v.ctaUrl)}` : "",
    textFooter(v),
  ]);
  return { subject, html, text };
}

/**
 * The headers a bulk message needs. Gmail and Yahoo require the one-click
 * form (RFC 8058) from anyone sending in volume; it also makes the inbox's own
 * "Unsubscribe" button work without opening a page.
 */
export function headers(v) {
  const parts = [`<${safeUrl(v.unsubscribeUrl)}>`];
  if (v.unsubscribeMailto && /^[^\s@<>"']+@[^\s@<>"']+$/.test(v.unsubscribeMailto)) parts.push(`<mailto:${v.unsubscribeMailto}?subject=unsubscribe>`);
  return {
    "List-Unsubscribe": parts.join(", "),
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    "Precedence": "bulk",
  };
}

export const TEMPLATES = { signInCode, welcome, update };

/** render("welcome", vars) → { subject, html, text, headers } */
export function render(name, vars = {}) {
  const fn = TEMPLATES[name];
  if (!fn) throw new Error(`No email template called ${name}`);
  if (!safeUrl(vars.assetBase)) throw new Error("assetBase must be an https address");
  const out = fn(vars);
  return name === "signInCode" ? out : { ...out, headers: headers(vars) };
}

export { BRAND, esc, paragraphHtml };
