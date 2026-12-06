/*
 * samples.js — made-up values for previews and tests. Never a real person,
 * company or address (HANDOFF rule: write as if this repository were public).
 */
export const SAMPLE_BASE = "https://assets.example";

export const SAMPLE_VARS = {
  assetBase: SAMPLE_BASE,
  unsubscribeUrl: "https://api.example/u?e=reader%40mail.example&t=SAMPLE_TOKEN",
  unsubscribeMailto: "unsubscribe@mail.example",
  privacyUrl: "https://assets.example/privacy",
  supportEmail: "hello@mail.example",
  postalAddress: "Example Company, 1 Sample Street, Sampletown 000000, Exampleland",
  ctaUrl: "https://assets.example/get-started",
  ctaLabel: "Open CitoSkeleton",
};

export const SAMPLE_UPDATE = {
  ...SAMPLE_VARS,
  version: "1.2.0",
  headline: "Campaigns got easier to compare",
  intro: "A short note on what changed since the last update.",
  ctaLabel: "See what's new",
  items: [
    { title: "Compare two runs side by side", text: "Pick any two runs of a campaign and see which brands and sources moved." },
    { title: "Clearer sources", text: "Each cited page now shows its domain first, so patterns are easier to spot." },
    { title: "Fewer interruptions", text: "Confirmations use the same dialogs everywhere." },
  ],
};
