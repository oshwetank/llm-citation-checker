# CitoSkeleton handoff

**Read this before changing anything. Update it in the same commit as every change, whoever or whatever makes it** (a person, Claude, Codex, Cursor, Copilot, Gemini or any other tool). `scripts/check-handoff.mjs` fails the CI job "handoff is updated" when a pull request changes files and not this one.

Current version: 1.1.8

Last updated: 8 December 2026

## How to update this file

For every change, in the same commit:

1. **Add an entry at the top of "Change log"**, in the format there. Say what changed, why, the evidence, what was tested and what was *not*.
2. **Correct "Current state"** if the version, branch, pull request, test result or an open problem changed. It describes now, so edit it; don't append to it.
3. **Correct "Where things are"** if a file or a responsibility moved.
4. **Open problems:** add what you found and did not fix. Remove what you fixed, and say so in the change log.
5. **Owner decisions:** add a line when the owner decides something, with the date.
6. Change `Current version` and `Last updated` above. The version must equal `manifest.json`.

Rules for what you write:

- **Only what you checked.** "Tests pass" needs the number and which ones. Write "not run" when not run. If an earlier entry is wrong, correct it and say so.
- **Never a client's data.** No client, competitor or campaign names from real runs, no prompts or answers, no account names or emails, no keys. This repository was public until 4 December 2026; it is private now. Write as if it were public.
- **Never delete history.** Old sections below stay. Mark them out of date instead.
- Plain words, short lines, newest first.

Before committing:

```bash
node scripts/check-handoff.mjs --staged
git config core.hooksPath .githooks    # once per clone: runs the check before every commit
```

## Current state

| | |
|---|---|
| Product | Chrome MV3 extension. Records what ChatGPT, Gemini, Perplexity, Grok, Google AI Mode and Google AI Overviews send the browser, keeps it raw, and works out sources, searches, products, brands. Campaigns ask many prompts on many engines and compare |
| Version | 1.1.8: 1.1.7 (the campaign bar menus and earlier UI fixes, merged as PR #48) plus true wording about the email address and Google searches, in the app, the privacy policy and the store listing. Zip: `citoskeleton-1.1.8-chrome.zip`, built with `CITO_API_BASE=https://citoskeleton-api.vercel.app` so the email form works. The owner also has the 1.1.6 zip |
| Branch | `claude/privacy-email-policy` (PR #47), `master` 1.1.7 merged in. Open PRs left alone: #35 (a design doc from 21 Nov, nothing built) and #29 (0.85 accounts and sharing, against the owner's no-accounts decision of 6 Dec, conflicts in 10 files); both recommended for closing, not closed |
| PR #42 | Merged into `master` as 1.1.4 (4 Dec 2026) |
| Unit tests | 146 files without a browser pass on 1.1.8 (8 Dec 2026, every `test/*.test.mjs` that doesn't launch Chromium), `handoff-check` and `privacy-wording` included |
| Browser tests | 81 files. CI before the squash: two failed, `full-audit` and `prompt-submit`, both expecting behaviour 1.1 changes on purpose. Updated; both pass locally. The rest passed. The next run passed every test it reached and was cut off by the 45-minute limit (now 75) |
| Fails on the owner's PC only | `builtin-ai` (expects no graphics chip), `upgrade-capture` (can't unpack an old version there). Both pass in CI |
| Not committed on purpose | `src/lib/cloudConfig.js`: the owner's own server settings. Never commit it. The store zip never takes it from disk (1.1.5) |

## Start here

1. Read "Current state", "Rules that are in force", "Open problems" and the latest change-log entries.
2. `git status`, `git fetch`, `git log HEAD..origin/master`. **Always compare with `master` before building**: 1.1.3 was built without 1.0.10 because nobody looked (4 Dec 2026).
3. Find the code in "Where things are". Read the tests for it before editing.
4. Make the change with a test that fails on the old code.
5. Run the tests, update this file, commit.
6. A zip for the owner: new version number in the places in rule 4, `CITO_API_BASE=<server> node scripts/build-store.mjs` (it writes its own `cloudConfig.js` with only that address; the file on disk never ships). Tell them to press reload ↻ at `chrome://extensions`.

## Where things are

| Area | Files |
|---|---|
| Network capture in the page | `src/content-main.js` |
| Campaign turns in the tab, relays, AI Overview box, own Google searches (`watchOwnSearch`) | `src/content-iso.js` |
| Storage, campaign runs, message handlers | `src/background.js`, `src/lib/db.js` (IndexedDB `lcfc`, version 8) |
| One engine's raw data to a record | `src/adapters/*.js`, `src/schema.js` |
| Google's formats | `src/lib/aiModeStream.js`, `aioStream.js`; Gemini: `geminiChannel.js` |
| Is this name a brand? | `src/lib/brandVerdict.js` (`sortNames`, `withTracked`), `nameUse.js` (a brand that is also a word), `commonWords.js`, `brands.js` |
| Brand and Product segments | `src/lib/productMentions.js` |
| Branded or informational prompt | `src/lib/promptType.js` |
| Campaign numbers | `src/lib/geo.js`, `campaignDash.js`, `campaignBoard.js` |
| Advanced filter (And/Or rules on the dashboard) | `src/lib/campaignDash.js` (`ADV_COLS`, `advMatch`, `advPass`, `R.adv`), its markup in `ui/campaignDashTemplate.js`, styles at the end of `ui/campaignDash.css` |
| Campaign screen | `ui/campaignDash.js`, `campaignDashTemplate.js`, `campaignDash.css` |
| Analyze, Dashboard, setup, dialogs | `ui/panel.js`, `ui/panel.css`, `src/lib/analyzeView.js` |
| Layout and type scale for every screen size | `ui/layout.css`, loaded last. Its tile grids come from `scripts/gen-tile-css.mjs`: change both together |
| Tooltips and definitions | `ui/tooltip.js`, `tooltip.css`, `defs.js` |
| Sharing a campaign (`.cito`) | `src/lib/campaignBundle.js` |
| Exports | `src/lib/campaignXlsx.js`, `campaignReport.js`, `ui/report.*` |
| Accounts server (Vercel, Supabase) | `server/` |
| Store package | `scripts/build-store.mjs` |

More detail: "Architecture in one screen" below.

## Change log

Newest first. Format:

```
### YYYY-MM-DD · version or "no version" · who or what made it
- What changed, and why (evidence)
- Files
- Tested: exactly what ran, with numbers. Not tested: …
- Left open: …
```

### 2026-12-08 · 1.1.8 · agent session (true wording about email and Google searches)
- Asked by the owner: "fix and correct everything", check the campaign bar menus and earlier UI fixes, look at the other open PRs, take it live and merge.
- **Campaign bar menus and earlier UI fixes:** already on `master` as 1.1.7 (PR #48, squash-merged 7 Dec after CI passed). Merged `master` into this branch; no conflicts.
- **Fixed open problem 10 (in-app email wording):** `ui/welcome.js`, `ui/panel.html` and `ui/panel.js` said the address is never "passed to any other company" and "only the developer sees it". The database, hosting and sending services handle it. New text: never sold or used for anyone else's marketing; only the developer reads it; the services that store and send our emails handle it for us. The Settings note shown once an address is saved ("You'll hear about updates…") was not translated; it now goes through `tr()`. All three in `ui/i18n/{ar,es,fr,hi,pt-BR}.json`, translated by the agent (not checked by a native speaker). A text-only change to wording the owner asked to correct, so no mockup.
- **Fixed open problem 11 (Google searches):** `store/LISTING.md` said the extension never reads the user's own Google searches, and `store/PRIVACY.md` named only four engines and said it reads nothing on any other site. Since 1.0.10, `watchOwnSearch()` in `src/content-iso.js` records the AI Overview on the first results page of the user's own web searches (with the search words, or a note that none showed), keeps it in the browser, skips private windows and stops while capture is paused. Both texts now say so; the policy's opening names Google's AI Mode and AI Overviews; the Web Store "Website content" answer mentions it. The policy now applies to 1.1.8, dated 8 Dec 2026.
- Removed open problems 9 (email was "not switched on": it is, since 1.1.5/1.1.6, with sign-in off on purpose), 10 and 11. Added two small ones found while checking (Resend tracking, Gmail's unsubscribe button).
- **Added** `test/privacy-wording.test.mjs` (in `tests.yml`): 37 checks; on the old code 41 of 47 fail (old wording present, new keys missing, listing and policy claims, policy version).
- Version 1.1.8 in `manifest.json`, `src/lib/build.js`, `ui/panel.html`, README.
- Files: `ui/welcome.js`, `ui/panel.html`, `ui/panel.js`, `ui/i18n/*.json`, `store/LISTING.md`, `store/PRIVACY.md`, `test/privacy-wording.test.mjs`, `.github/workflows/tests.yml`, `manifest.json`, `src/lib/build.js`, `README.md`, `HANDOFF.md`.
- Tested: all 146 test files that don't launch a browser pass (8 Dec 2026), `handoff-check` and `privacy-wording` included; browser: `onboarding-ui` and `i18n-ui` pass. Not run: the rest of the browser suite (CI runs it), a look at the new text on screen in each language.
- Left open: PRs #35 and #29 not merged (see Current state). The policy is not reviewed by a lawyer.

### 2026-12-07 · 1.1.7 · agent session (UI fixes that had not reached master)
- Asked by the owner, with a screenshot: 1.1.6's campaign bar had the Run ▾ menu clipped ("Run signed out" running out of a 33 px box, an empty square beside it) and "there were multiple other UI issues which were fixed" earlier. **Cause of all of it:** two branches made on 4 Dec 2026 from 1.1.4, `claude/inspiring-mendel-hearxp` and `claude/eager-davinci-v7eprz`, were never merged, and `master`'s 1.1.6 (sign-up guards) came from a different line. Nothing in `master` had their fixes. The menu fault itself: `ui/layout.css` gives everything under `.cp-head` `min-width: 0`, which also removed the menus' own minimum width (measured: 33 px for Run ▾, 39 px for ⋯).
- **Merged `claude/inspiring-mendel-hearxp`** (git merge; conflicts only in `HANDOFF.md` and `tests.yml`): menus keep their width (`layout.css`), Run and ▾ have a gap and chevron icons, campaign name has a bordered chevron button, the line under it is items with icons and a green/amber "captured" pill, Advanced filter replaces "More filters", answer-level filters run after the newest answer per prompt × engine is picked, plurals ("1 prompt"). Its change-log entry is below (dated 4 Dec).
- **Applied `claude/eager-davinci-v7eprz`** (its diff, `HANDOFF.md` excluded; it was called 1.1.6 on its branch): tooltips only where they explain (`ui/tooltip.js`), the campaign sidebar folds away unless pinned and no longer pushes the page, the "many automated submissions" warning is removed, the "last run stopped with N to go" note closes with ×, less empty space on the campaign screen. Its notes are in the entry below, "2026-12-04 · 1.1.6 (branch eager-davinci, not master's 1.1.6)".
- **Added** a check to `campaign-run-ui` (the Run ▾ and ⋯ menus at 1363 px: at least 190 px wide, inside the window, no item's text out of the box). It fails on 1.1.6's CSS in 3 checks (Run ▾ 33 px wide, text running out; ⋯ 39 px wide) and passes now.
- Version 1.1.7 in `manifest.json`, `src/lib/build.js`, `ui/panel.html`.
- Tested: 145 non-browser files pass. Browser, fresh profiles: `campaign-run-ui` (34 checks), `campaign-head-ui` (16), `campaign-board-ui` (46), `campaign-dash-ui` (27), `campaign-view-ui` (39), `campaign-switch-ui` (6), `campaign-share-ui` (22), `retry-missing` (9), `campaign-drilldown` (90), `tooltip-defs`, `campaign-adv-filter`. Looked at the campaign bar at 1363 px in Chromium: Run ▾ menu, hover tooltip. Not run: the rest of the browser suite (CI runs it), the dark theme, the popup window, zoom, the owner's real campaigns. The Run ▾ button still shows the tooltip "Run signed out" over the menu's own item: left as the earlier branch had it.
- **CI fix (7 Dec):** the first push put `test/campaign-adv-filter.test.mjs` after the `; do` in `tests.yml`'s unit loop, so the job tried to run it as a command ("Permission denied", exit 126) and failed before any unit test ran. Moved into the list. Found from the job log; the local run didn't use `tests.yml`.
- Left open: other branches I did not look into (`claude/privacy-email-policy` is about the privacy text only). Branches dated before Dec 2026 were squashed into `master` by earlier releases and not checked one by one.

### 2026-12-07 · 1.1.6 · agent session (sign-up guards)
- Asked by the owner: stop temp-mail and spam sign-ups. Of four options offered, the owner chose two. **Not chosen:** a confirm-your-email step (double opt-in), and a per-connection rate limit (built, then removed at the owner's word before commit: "remove this for now").
- **Changed:**
  - The throwaway-mail list is now the open disposable-email-domains list (CC0, 10,520 domains on 6 Dec 2026) plus the hand-picked set, in `src/lib/disposableDomains.js` and an identical `server/lib/disposableDomains.js` (the server deploys from `server/` alone). `node scripts/update-disposable.mjs` refreshes both; it never lets a big provider (gmail.com, outlook.com…) onto the list and refuses a list under 1,000 domains. A known slip like `gmial.com` (on the list too) still gets "did you mean gmail.com" first.
  - Server: a domain whose MX hosts sit under a listed domain is refused (`reason: "disposable-mx"`): new throwaway domains often reuse the same mail servers. Uses `isListedDomain` (list only, no word guessing, so anti-spam companies' servers pass).
- Checked on the services (7 Dec): the first real welcome mail reached the owner's Gmail inbox; SPF, DKIM and DMARC all PASS; logo, hero and footer address show; both List-Unsubscribe headers present. The owner unsubscribed through the email's link and Supabase recorded it. Gmail's own Unsubscribe button isn't shown yet (normal for a new sender).
- Files: `src/lib/emailCheck.js`, `server/lib/emailCheck.js`, `src/lib/disposableDomains.js`, `server/lib/disposableDomains.js`, `scripts/update-disposable.mjs`, `server/api/subscribe.js`, `server/README.md`, `test/signup-guards.test.mjs`, `.github/workflows/tests.yml`, version files, `HANDOFF.md`.
- Tested: new `signup-guards` (fails on the old code), `email-check`, `server-api`, `server-mail`, `cloud`, `build-store`, `build-id`. Not run: browser tests (CI runs them; the welcome-screen check of "did you mean" is among them).

### 2026-12-06 · no version · agent session (privacy policy)
- Asked by the owner: draft the privacy policy change for collecting email addresses. A draft for the owner to read; not published anywhere.
- `store/PRIVACY.md` said nothing leaves the computer and that there is no server. Since 1.1.5 an email address given for updates is sent to the server (Supabase database in Mumbai, Vercel hosting, Resend sending). The policy now says so: what is kept, why, who handles it, the unsubscribe routes, retention, rights, and that the one item sent is the address. It applies to 1.1.5, dated 6 Dec 2026.
- `store/LISTING.md`: the description ("sends no request of its own") and the "Personally identifiable information" answer for the Web Store form had the same untrue statements; both corrected.
- Choices written into the policy that the owner should confirm: an unsubscribed address is kept, marked, until deletion is asked for (that is what the code does, there is no delete route); no tracking pixels of our own (true of the templates; Resend's own open and click tracking for the domain was NOT checked); deletion is by asking at the contact details, and `contact@` is not named because no mailbox was confirmed.
- Found, not fixed (see Open problems 10 and 11): the in-app wording says the address is "never passed to any other company", and `store/LISTING.md` says the extension never reads the user's own Google searches, which 1.0.10 and 1.1 contradict.
- Files: `store/PRIVACY.md`, `store/LISTING.md`, `HANDOFF.md`.
- Tested: not applicable (text only); `handoff-check` unit test run. Not reviewed by a lawyer.

### 2026-12-06 · 1.1.5 · agent session (email-only signup)
- Asked by the owner: collect email addresses only, for now. No sign-in, profiles or stored campaigns until there is a paid product and somewhere to keep campaign data.
- **Changed:** the email for updates (welcome page, About → Settings) is sent to `/api/subscribe` when `cloudConfig.apiBase` is an `https` address, even with the Supabase fields empty (`signupReady` in `src/lib/cloud.js`). Before, it needed all three, which also switched sign-in and share codes on. With only `apiBase` filled, Account and share codes keep saying "not switched on". No screen changed, so no mockup. README's network paragraph says so.
- **Changed on the services (6 Dec, with the owner):** Vercel project for `server/` (Root Directory `server`, from `master`), production env vars set (the owner pasted the three secrets); Supabase: both sign-in templates carry the 6-digit code, Site URL is the deployment, the Dec SQL was run (`welcome_sent_at`, `mail_log`), and **"Allow new users to sign up" is off**. The Resend key was replaced by the owner and re-pasted into Supabase SMTP.
- Files: `src/lib/cloud.js`, `src/background.js`, `test/cloud.test.mjs`, `scripts/build-store.mjs`, `test/build-store.test.mjs`, `manifest.json`, `src/lib/build.js`, `ui/panel.html`, `README.md`, `HANDOFF.md`.
- Tested: `cloud` and `build-store` (new checks; both fail on the old code), `build-id`. Not run: browser tests (no screen changed; CI runs them), any real subscribe against the live server (needs the sending domain verified and the postal address set).
- **Store zip (owner's yes, 6 Dec):** `scripts/build-store.mjs` no longer packs `src/lib/cloudConfig.js` from disk. It writes one with only `apiBase`, taken from `CITO_API_BASE` (https origin only), and the Supabase fields empty. Without the variable, the email for updates is off in that build. Test `build-store` reads the file back out of the zip.
- The footer's postal address is set in Vercel (`MAIL_POSTAL_ADDRESS`), not in this repository.

### 2026-12-06 · no version · agent session (sending)
- Asked by the owner: finish the email setup. Built the sending side the audit above listed as missing. No extension code changed, so no version bump. Branch `claude/email-sending`, on top of `claude/blissful-fermat-55pbzz`. Not committed or pushed: the owner hasn't asked.
- **Built:**
  - `GET/POST /u` (`api/u.js`, rewritten from `/u` in the new `server/vercel.json`). A GET shows the address and one button, and changes nothing, because mail scanners open links. A POST unsubscribes: the button gets a page; the inbox's `List-Unsubscribe=One-Click` (RFC 8058) gets a plain 200. A locked-down page (CSP `default-src 'none'`, no referrer, noindex), same shell as the emails (`email/pages.js`).
  - Token check shared by `/u` and `POST /api/unsubscribe` (`lib/subscribers.js`): the row is read by email and the token compared in constant time, rather than filtered in the database.
  - `lib/mailer.js`: Resend over `fetch`, behind `deps`; refuses a message without both HTML and text parts; sends the `List-Unsubscribe` headers `render()` returns.
  - Welcome mail after `/api/subscribe`, once per consent (`welcome_sent_at`, claimed before sending so two requests can't both send; a failed send gives the claim back). A failed send never fails the subscription. **Changed:** a repeat subscribe now keeps the existing token instead of minting a new one, so the link in a welcome mail already sent keeps working; someone who unsubscribed and signs up again gets a new token and a new welcome.
  - `POST /api/send-update`, owner only (`SEND_ADMIN_KEY`, 24+ characters, constant-time compare). Dry run unless `"dryRun": false`. `testTo` or `all`; `all` goes to `consent = true and unsubscribed_at is null` only, in batches of 50 with an idempotency key, each with the person's own link. One `mail_log` row per send: template, subject, counts. No addresses or bodies.
  - `POST /api/mail-events`: Resend's webhook, Svix signature checked by hand with `node:crypto` (5-minute window). Hard bounce or complaint unsubscribes the address; a temporary bounce doesn't.
  - `supabase/schema.sql`: `welcome_sent_at` and `mail_log`, both `if not exists`. **Not run on Supabase yet**: the owner sees the SQL first. Subscribing keeps working before it runs (the welcome is skipped or fails quietly).
- Owner's choices on 6 Dec 2026 (see Owner decisions): Resend, a new domain with `mail.` subdomain for sending, a reply-to on the main domain. Not given yet: the postal address for the footer, the exact From address. DNS is still at the registrar; the owner may move it to Cloudflare later, and the records must be copied there before switching.
- Files: `server/api/u.js`, `send-update.js`, `mail-events.js`, `subscribe.js`, `unsubscribe.js`, `server/lib/mailer.js`, `subscribers.js`, `server/email/pages.js`, `server/vercel.json`, `server/supabase/schema.sql`, `server/README.md`, `test/server-mail.test.mjs`, `.github/workflows/tests.yml`, `HANDOFF.md`.
- Tested: new `server-mail` passes (unsubscribe page, one-click, welcome once/again after re-consent/failed send, send-update auth, dry run, batches with one failing, mail_log, webhook signature and replay); it fails on the old `subscribe.js`/`unsubscribe.js`. `server-api`, `email-templates`, `handoff-check` pass. `server/email/built` unchanged (no template changed). Not run: the browser suite (no extension change), anything on Vercel, Supabase or Resend, any real inbox. Not verified: that Vercel hands `/api/mail-events` the raw body (see `server/README.md`).
- **Changed on the services (6 Dec, with the owner):**
  - Resend: the `mail.` sending subdomain added (region ap-northeast-1, manual DNS, receiving off). Status **Pending** until the domain's move to Cloudflare nameservers finishes.
  - Cloudflare DNS: Resend's DKIM TXT (`resend._domainkey.mail`) and two CNAMEs (`rsend.mail`, `send.mail`), all DNS-only. Email Routing turned on so replies to the reply-to address reach the owner: it added Cloudflare's MX, DKIM and root SPF (`include:_spf.mx.cloudflare.net ~all`); the old null MX and root `v=spf1 -all` were deleted for it. Root DMARC `p=reject` kept (sending passes through the subdomain's aligned DKIM).
  - Supabase: custom SMTP on (Resend, port 465, sender on the `mail.` subdomain). The key was pasted by the owner, never seen here. Email rate limit now Supabase's 30/hour default for custom SMTP.
  - Not done yet: Vercel project, sign-in templates in Supabase (need the deployment address for pictures), running the new SQL, Supabase Site URL, rate limit.
- Left open: the rest of Phase 2 above, and Phase 4 (real-inbox checks). Open problem 9 updated.

### 2026-12-06 · no version · agent session
- Asked by the owner: how much of the email setup is left, and a professional enterprise-style email format with unsubscribe, images and footer. An audit of the live Supabase project and the Vercel team (read-only) plus new email templates. No extension code changed, so no version bump.
- **Audit, what the Supabase project (`citoskeleton`, healthy) and Vercel showed on 6 Dec 2026:**
  - Done: the schema is applied (`subscribers`, `profiles`, `shared_campaigns`, private bucket `shares` at 25 MB). All three tables and `auth.users` are empty.
  - **Sign-in cannot work yet.** The extension calls `/otp` with `create_user: true` (`src/lib/cloud.js`), so a first-time person is sent Supabase's **Confirm signup** email and everyone after gets **Magic link**. Both are still Supabase's defaults: a link, no `{{ .Token }}`. The extension asks for the 6-digit code. `server/README.md` only named Magic link; fixed.
  - No custom SMTP (`smtp_host` empty): the built-in sender, with `rate_limit_email_sent` at 2 an hour. Site URL is still `http://localhost:3000`.
  - Nothing deployed on Vercel: the team's two projects are unrelated to `server/`. `cloudConfig.js` is empty, so the extension sends nothing.
  - Sending was never built: no welcome email, no way to send an update, and no page behind an unsubscribe link (only `POST /api/unsubscribe` with email and token).
- **Built:** `server/email/` (`layout.js` shell, `templates.js` with `signInCode`, `welcome`, `update`, `render()`, `headers()`), `samples.js` (made-up values), `built/` (sample build), `server/public/email/logo.png` and `hero.jpg` (22 KB, generated; served by Vercel), `scripts/build-email.mjs`. Marketing mail can't be built without an https unsubscribe link and a postal address; it returns the one-click `List-Unsubscribe` headers. The sign-in code mail has no unsubscribe on purpose.
- **Left for the next session (not built):** `GET /u` page and one-click POST for the unsubscribe link, sending `welcome` after `/api/subscribe`, an owner-only send for updates, bounce and complaint handling, the sender domain's DNS, custom SMTP, the two templates pasted into Supabase, the Vercel project and env vars. `server/README.md` "Email" says the same.
- Files: `server/email/*`, `server/public/email/*`, `scripts/build-email.mjs`, `server/README.md`, `test/email-templates.test.mjs`, `.github/workflows/tests.yml`, `.gitignore`, `HANDOFF.md`.
- Tested: new `email-templates` (56 checks) passes; `server-api`, `email-check`, `cloud`, `build-store`, `handoff-check` pass. Looked at the welcome, update and sign-in mails in Chromium: light and dark, 720 px and 390 px. Not tested: Outlook, Gmail, Apple Mail or any real inbox (nothing was sent), spam score, the VML button. Nothing was changed in Supabase or Vercel.

### 2026-12-04 · no version (meant for 1.1.5) · agent session — merged in 1.1.7
- **Menus drew one letter per line** (owner's screenshots): ⋯, Run's ▾ and the app bar's share menu. `ui/layout.css` sets `min-width: 0` on everything in the app bar and campaign bar; that also took the menus' own minimum width, so the absolutely placed menus shrank to one character. Popups get their width back there. Found by measuring in the panel: the ⋯ menu was 39 px wide.
- **Run again and its arrow**: a 6 px gap, same height, chevron icon. The old rule that was meant to join them never matched (the arrow sits inside its menu wrapper).
- **Campaign bar**: the arrow after the name is a bordered 26 px button with a chevron. The line under the name is separate items with an icon each (brand, prompts × engines, last run) and the "captured" link as a pill: green when complete, amber when not. Same translated strings as before.
- **Advanced filter** replaces "More filters" (asked, with an enterprise SEO tool's screenshot as the model). And/Or, then rules of column · operator · value: Prompt, Tag, Prompt intent, Prompt type, Type of answer, Brand, Position of the brand in view, Cited domain. Applied with Apply; a rule without a value is left out.
- **Bug found while testing it**: answer-level filters ran before "newest answer per prompt × engine" was picked, so excluding a newest answer brought back an older run's answer. They run after the pick now. This also affected the old "Type of answer" filter.
- Plurals: "1 prompts", "1 answers didn't mention it", "1 answers in view".
- Files: `ui/layout.css`, `ui/panel.css`, `ui/panel.js`, `ui/campaignDash.css`, `ui/campaignDashTemplate.js`, `src/lib/campaignDash.js`, new `test/campaign-adv-filter.test.mjs` and `test/campaign-head-ui.test.mjs` (both in `tests.yml`); `campaign-board-ui`, `campaign-run-ui` (the arrow is an icon now, so its text is empty) and `campaign-dash-fanmap` ("1 prompt") updated.
- Tested: 138 unit files in CI's list pass. Browser: `campaign-head-ui` passes, and fails on 1.1.4 in 8 places. Also pass: `campaign-board-ui` 46, `campaign-dash-ui` 27, `campaign-view-ui` 39, `campaign-switch-ui` 6, `campaign-share-ui` 22, `campaign-run-ui` 28, `campaign-edit-ui` 19, `campaign-combined-ui` 21, `campaign-popup` 5, `app-header` 21, `screens-ui` 12, `theme-style` 22, `full-audit` 116, `i18n-ui` 15, `panel-refresh` 6. Screenshots at 1400 px and 760 px.
- Not tested: the dark theme by eye, the popup window, zoom, the rest of the browser suite.
- Left open: see Open problems 6 and 7.

### 2026-12-04 · no version · agent session
- This file rewritten at the top. `AGENTS.md`, pointers for each tool, `scripts/check-handoff.mjs`, a pre-commit hook and a CI job make updating it part of every change. Asked by the owner.
- Real brand names from a client run had been committed in test examples and comments (8 files), against rule 1. Replaced with made-up names; the branch was squashed into one commit and force-pushed, and the repository made private, as the owner asked.
- Files: `HANDOFF.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.github/copilot-instructions.md`, `.githooks/pre-commit`, `scripts/check-handoff.mjs`, `test/handoff-check.test.mjs`, `tests.yml`, and the 8 files.
- Tested: 141 non-browser files pass, including the new `handoff-check`; the hook refuses a commit without this file and accepts one with it. Browser tests not run for this change.
- CI's browser job stopped at its 45-minute limit on the branch before the squash (run 47190025506) with no test failing and `upgrade-capture` and `onboarding-ui` not reached. The limit is 75 minutes now.
- Left open: copies GitHub may keep of the replaced commits.

### 2026-12-04 · 1.1.4 · agent session
- `master` (1.0.10) merged in. Both sides built AI Overviews from the owner's own searches. 1.1's watcher is kept, because it also records "no overview". 1.0.10's `/goto` sources, flat pills, merged duplicate cards and removed Dashboard strip are kept.
- `full-audit` and `prompt-submit` updated: a prompt opens Analyze, and a turn waits about 64 s for the composer.
- Tested: 140 non-browser files; `aio-own-search-ui`, `full-audit`, `prompt-submit`. 199 real overviews read the same as on 1.1.3 (2,056 sources, 84 products, same text).

### 2026-12-03 · 1.1.3 · agent session
- The report and export pages rewrote "site" to "domain" in any text, so a captured answer could be altered and a PDF page could outgrow A4. Only exact labels change now, before pages are measured (`defs.js`, `report.js`).
- Tested: 139 non-browser files; `pdf-report-ui` 8 of 8 runs.

### 2026-12-03 · 1.1.2 · agent session
- Layout and type pass: campaign bar, dialogs, tooltips (they waited 2.5 s and died when the dashboard redrew), dark theme, narrow screens.
- A shared campaign lost its website on import: addresses without `https://` were blanked (`campaignBundle.js`, `import-website.test`).
- An engine tab said "0 brands" over an answer naming the brand (`get-record` now uses `withTracked`).
- Tested: 139 non-browser files; layout script on 360 screen checks, 720 px to 3840 px. Not tested: browser zoom.

### 2026-12-03 · 1.0.9 to 1.1.1 · agent session
- AI Overviews on ordinary searches and campaigns, shown or not shown. Brand and Product segments. Sentence citations for AI Mode, AI Overviews and Gemini.
- ChatGPT and Gemini campaign failures on slow PCs: longer waits, retyping into a page that wasn't ready, session-setup uploads ignored.
- 98 AI Mode "answers" were Google's limit notice; no longer stored as answers.
- Clickable prompts, address popup, prompts and fan-outs, place kept until the tab closes.

## Owner decisions

| Date | Decision |
|---|---|
| 2026-12-03 | Show a mockup and get approval before a UI change. Bug fixes and changes asked for exactly are fine without |
| 2026-12-03 | AI Overviews are recorded on ordinary searches and campaigns, with "not shown" recorded too |
| 2026-12-03 | "Kind" is "Type" and "Site" is "Domain" on screen. "Your site" stays |
| 2026-12-03 | A clicked prompt opens Analyze; coming back finds the exact view until the tab is closed |
| 2026-12-03 | A brand that is also an ordinary word (or a nutrient) counts only when used as a name |
| 2026-12-03 | Stronger models plan and audit; cheaper models write code |
| 2026-12-04 | This file is updated on every change, by any agent or tool |
| 2026-12-04 | The repository is private |
| 2026-12-06 | Collect email addresses only for now: no sign-in, profiles or stored campaigns (Supabase sign-ups off). The update server's address may ship in the store zip |
| 2026-12-06 | Email: send with Resend, from a `mail.` subdomain of a domain bought for the product; replies go to an inbox on the main domain. No mail to anyone but the owner's own addresses until the owner says so |

## Open problems

1. **Client names in old commits.** The branch was squashed and force-pushed, and the repository made private (4 Dec 2026). GitHub can still keep the replaced commits reachable by their hash, for people with access, and in PR #42's history. Before making the repository public again, ask GitHub Support to remove them. The 1.1.4 zip the owner has contains the names in code comments: don't publish it; build the next version.
2. **18 small prompts use Chrome's own box** (17 `confirm()`, 1 `prompt()` in `ui/panel.js`, `aiSettings.js`, `modelSwitches.js`). Deleting a campaign already uses `confirmDialog()`.
3. **Campaign setup at 1024 px** clips tag pills. Long subreddit names break mid-word. Zoom 80 to 200% not tested.
4. **One-word brands in table labels** (a brand that is also a word) can be missed, and some single-answer names are not brands.
5. **Gemini:** about 4% of first sends do nothing; the retry handles them.
6. **Advanced filter only filters answers.** The Branded / Informational counts and the pages built prompt by prompt (for example the fan-out map) don't follow its rules. Tag filters had the same limit already.
7. **Console errors on the Campaigns tab:** about 328 "Executing inline event handler violates … Content Security Policy" errors per load. Also on `master` 1.1.4 (counted 4 Dec 2026). Cause not found.
6. **An AI Overview that Google didn't show** counts as 1 "missing" on the dashboard, and the Excel and PDF count it as an answer where the dashboard doesn't.
7. **ChatGPT account history** may raise unprompted mentions in campaigns. A signed-out run is the check; not done.
8. Engines' hourly limits and "quick check" pages: never bypassed.
9. **Resend's own open and click tracking** for `mail.citoskeleton.com` was not checked. The privacy policy says the emails carry no tracking pixels of our own; if Resend's tracking is on, the policy needs a line or the tracking turned off.
10. **Gmail's one-click Unsubscribe button** isn't shown yet for our mail (normal for a new sender; both List-Unsubscribe headers are sent). Check again after a few sends.

Older problems and their evidence: "Open problems, in priority order" below, written at 0.45. Check whether each still applies.

## How the owner works

- The owner runs the extension unpacked on **Windows, without git**. Every build is delivered as the store package (1.0.0), the same zip that is uploaded to the Chrome Web Store:

  ```bash
  node scripts/build-store.mjs   # → dist/citoskeleton-<version>-chrome.zip
  ```

  Not `git archive`: that zipped the whole repository (test fixtures, the server, training scripts, these notes). The script packages `manifest.json`, `_locales`, `icons`, `fonts`, `src` and `ui` only, and refuses to build if anything the extension loads is missing or a file looks like a secret (`test/build-store.test.mjs`).

  They extract it over `C:\Users\shwet\LLM Citation Checker`, replacing all files.
- **They must then press the reload ↻ button on the extension at `chrome://extensions`.** Restarting Chrome is not enough: a reused profile keeps running the old service worker across relaunches. This was proven locally, and it is why `src/lib/build.js` exists: the panel warns when the background and the interface builds disagree. Say this every time you hand over a zip.
- **After a run**, they send the text "CitoSkeleton diagnostic report" and the campaign diagnostics zip. The zip comes from About → Diagnostics → Export campaign diagnostics, and holds the log, per-capture records, the raw payloads and unreadable samples. These exports are the main evidence for every fix. Read the per-turn `trace` and `context` fields.
- **Explain things in plain language.** The owner is a GEO/SEO practitioner, not a developer. Lead with what changed for them, keep jargon out, and be honest about what is and isn't fixed.
- **Research outward, not just inward.** The owner has asked more than once that fixes be grounded in how the engines and Chrome actually behave: public write-ups, open-source clients of each engine's endpoints, Chrome documentation. Don't rely on guessing from our own code alone.

## Rules that are in force

1. **Never commit the owner's real data.** That covers prompts, answers, Perplexity thread titles, brand or campaign names from their runs, and their diagnostics zips. Tests use synthetic payloads in the documented shape, or the fixtures already in `test/fixtures/`.
2. **Every fix gets a test that fails on the old code and passes on the new.** Run it against the old code to prove it. Each test file prints `ALL PASSED` and exits non-zero on failure.
3. **Wire every new test file into `.github/workflows/tests.yml`**, in the unit or the browser job. The `every test file is wired into CI` job fails otherwise.
4. **Bump the version in every place together:**
   - `manifest.json` `version`
   - `src/lib/build.js` `BUILD` (`build-id.test.mjs` enforces that these two match)
   - the header's `version-badge` span in `ui/panel.html` (About's badges are drawn from `BUILD` since 0.51.0)
   - (`README.md` no longer carries a version line; found 6 Dec 2026, so three places now)

   Add a README bullet for each user-visible fix.

   **Every zip the owner receives gets a new version (asked 17 Nov 2026).** 1.0.0 went to the owner several times while its capture was being fixed; from now on each round of fixes is the next patch version: 1.0.1, then 1.0.2, and so on. Never send changed code under a version the owner already has.
5. **Run the full suite before every push, from fresh browser profiles.** Delete `/tmp/citoskeleton-*` first: a reused profile runs a stale service worker and gives false results. Push only when everything passes.
6. **Don't `pkill -f` with a pattern that matches your own shell command.** Doing so killed the suite runner twice.
7. **Match the code's style.** Comments explain *why*, with the evidence: which run, which export, which source. The existing ones are long on purpose, and new code should read like its neighbours.
8. **Commits and PR text:** describe the change and the evidence. Don't put AI model names or identifiers in commits, PRs or code.
9. **A browser test that launches on a fixed profile folder must empty that folder first.** Put `rmSync(PROFILE_BASE, { recursive: true, force: true })` right before `launchPersistentContext(PROFILE_BASE, …)`, with a comment saying why. Remove only the test's own folder, never a glob over `/tmp`. A test that launches on a fresh `${PROFILE_BASE}-${Date.now()}` folder each time doesn't need this. Rule 5 covers a full run, but a test re-run on its own skips that step. In that case a fixed folder keeps the previous run's IndexedDB, and the test reads it back as if it were new data. On 10 Nov 2026 `analyze-feedback` passed once and then failed on every later run on the same machine, master included: the old captures were merged into the answer, so `raw-capture.txt` held 4 copies instead of 2. CI never sees this because each runner starts clean. `campaign-share-ui` (in its `open()` helper) and `analyze-feedback` show the pattern.

## Running the tests

```bash
rm -rf /tmp/citoskeleton-*                     # fresh profiles
for t in test/*.test.mjs; do node "$t" || echo "FAILED: $t"; done
```

- **Unit tests** are plain Node 22.
- **Browser tests** launch Playwright's Chromium with the unpacked extension (`--load-extension`, `--headless=new`, persistent context). They look for `playwright` in `node_modules` or at `/opt/node22/lib/node_modules/playwright`. CI installs it with `npm install --no-save playwright` and runs `npx playwright install chromium`.
- **Runtime.** The full browser job takes 42 to 46 minutes in CI (Dec 2026).

---

# History and detail

Written as each release was made. Kept as it was; check it against the code.

## Where things stood at 1.0.8 (out of date)

- **Product.** CitoSkeleton is a Chrome MV3 extension for GEO (generative engine optimisation) practitioners. It reads the traffic that ChatGPT, Gemini, Perplexity and Grok send to the browser, keeps it raw, and derives each answer's fan-out queries, fetched and cited sources, products, places and brand mentions.
  - **Campaigns** (the "Loader") send a list of prompts to several engines in background tabs and compute visibility metrics across them.
  - See `README.md` for the user-facing description and `ARCHITECTURE.md` / `RESEARCH.md` for the original design.
- **Branch.** The UI line is `claude/blank-screen-prompts-issue-qnma6w` (**PR #26** → `master`, open). From 0.58.0 the work continues on `claude/nifty-ptolemy-s0otca` (**PR #27**, based on that branch): it took 0.58.0 in with a merge whose tree is 0.58.0's, so its old v0.36 commits carry no files. Check both PRs' CI before building on them; if #26 has been merged, base on `master`.
- **Version.** 0.84.0: models as switches in Ask, and capture that survives an engine changing its format (see "Switches and sturdier capture (0.84.0)" below). 0.83.0: Laya labels the answers instead of the AI model writing JSON, the last release of the owner's 27 Oct list (see "Laya, for the labels (0.83.0)" below). 0.82.0: share a campaign with someone who can run it themselves, as a `.cito` file or a code, plus accounts by emailed code and the server for them (see "Sharing campaigns and accounts (0.82.0)" below); accounts stay off until the owner sets up Supabase and Vercel; 0.83.0 (Laya) follows. 0.81.0: the welcome guide as a page of its own and the email sign-up (see "Welcome guide and email (0.81.0)" below). 0.80.0: campaigns that make sense — engines run separately in one view, Run vs run, the run queue, continue a stopped run, a calmer header, the share icon, signed-out cards, the guide once (see "Campaigns that make sense (0.80.0)" below); 0.81.0 (first-run guide and email), 0.82.0 (profiles and sharing, Vercel + Supabase) and 0.83.0 (Laya) follow. 0.79.0: ChatGPT recorded the moment its answer ends, ChatGPT next to Gemini, honest run times (see "ChatGPT fast and reliable (0.79.0)" below); 0.80.0 (Laya for the labels) follows. 0.78.1: fixes from the owner's Sunban Windows campaign diagnostics: ChatGPT's message-limit card, signed-out prompts, Retry missing, reasons by engine (see "Sunban Windows fixes (0.78.1)" below). 0.78.0: UI polish (see "Smoother, tighter, clearer (0.78.0)" below); the 0.74–0.78 plan is complete. 0.77.0: campaigns without the friction (see "Campaigns without the friction (0.77.0)" below). 0.76.0: Continue in… — the data, a question and a request handed to ChatGPT, Claude, Gemini, Perplexity or Grok in one click (see "Continue in… (0.76.0)" below); 0.77.0 (campaign editing) and 0.78.0 (UI polish) follow. 0.75.0: Ask trained on the tool’s data (see "Ask, trained (0.75.0)" below). 0.74.0: a faster, lighter built-in AI (see "Fast AI engine (0.74.0)" below); 0.75.0 (trained on the tool’s data), 0.76.0 (hand-off to any AI), 0.77.0 (campaign editing) and 0.78.0 (UI polish) follow, per the plan. 0.73.1: capture first — the owner reported that nothing asked by hand on ChatGPT was captured (see "Capture first (0.73.1)" below). 0.73.0: Ask, the assistant over your own data (see "Ask (0.73.0)" below); the five-release plan from 18 Oct is complete, and the 0.61.0 list is what is left. 0.72.0: any browser and screen (see "Browsers and screens (0.72.0)" below); 0.73.0 (Ask) follows. 0.71.0: the interface in six languages and right to left (see "Interface languages (0.71.0)" below); 0.72.0 (Firefox, Safari, screens) and 0.73.0 (Ask) follow. 0.70.0: the built-in AI model, open source and on the user's computer (see "Built-in AI (0.70.0)" below); 0.71.0 (interface languages), 0.72.0 (Firefox, Safari, screens) and 0.73.0 (Ask) follow. 0.69.0: for any brand, anywhere — prices in any currency, intent topics, international site lists, a Public & reference site group, and the fixes from the owner's 22:12 uploads (see "Any brand, any market (0.69.0)" below); 0.70.0 (the built-in AI model), 0.71.0 (the interface in other languages), 0.72.0 (Firefox, Safari, screens) and 0.73.0 (Ask) follow. 0.68.1: the Dashboard's filters as labelled rows (`.db-fgrid`: a label column, then Look in · Engines · When · Show; the custom dates sit in When; the duplicate caption inside the card is gone; scope chips are tinted, not solid). 0.68.0: Dashboard campaign prompts grouped (or left out), and Side by side rebuilt as tabs (see "Dashboard grouping and Side by side (0.68.0)" below); the 0.61.0 list follows. 0.67.0: the campaign page as tabs, prompts that open Analyze and come back to the same place, engine/brand/tag filters, and several brands in Compare (see "Campaign page as tabs (0.67.0)" below); 0.68.0 (campaign prompts grouped on the Dashboard, a fuller Side by side) follows. 0.66.0: Gemini read from its WebChannel again, Pause capture, signed-out and private-window answers, and the Resume Now fix (see "Gemini, pause, signed out (0.66.0)" below); 0.67.0 (the campaign page as tabs, prompts that open Analyze and come back to the same place, several rivals and engines and tags at once) and 0.68.0 (campaign prompts grouped on the Dashboard, a fuller Side by side) follow. 0.65.0: Display settings, the release planned as 0.63.0 (numbered after 0.64.0, which shipped first; see "Display settings (0.65.0)" below); 0.61.0 follows. 0.64.0: the campaign board rebuilt from the canvas the owner approved (see "Campaign board (0.64.0)" below); 0.63.0 (Display settings) and 0.61.0 follow. 0.62.2: campaign fixes from the owner's Motorola run (see "Campaign fixes (0.62.2)" below); the campaign board redesign follows as a canvas, then 0.64.0. 0.62.1: the owner's review of 0.62.0 (see "The owner's review of 0.62.0 (0.62.1)" below). 0.62.0: deeper data — the cited pages read locally, what ChatGPT loads after the answer (a card's stores), and a network recorder for every engine (see "Deeper data (0.62.0)" below); 0.63.0 (Display settings) follows, then 0.61.0. 0.60.2: the owner's review of 0.60.1, fixes only (see "The owner's review of 0.60.1 (0.60.2)" below); 0.62.0 (cited pages read locally, interactions after the answer, a network recorder) and 0.63.0 (Display settings) follow, then 0.61.0. 0.60.1: ChatGPT's generative-UI (card) answers read properly, the Expert-only raw payload breakdown under the prompt, and the scroll shake fixed (see "ChatGPT card answers and the raw breakdown (0.60.1)" below). 0.60.0: Analyze, full tab and popup, rebuilt to the second canvas, with ChatGPT ads given their own place (see "Analyze to the canvas (0.60.0)" below). 0.59.0: the Studio and Classic themes and no advice anywhere (see "Themes, and no advice (0.59.0)" below); 0.60.0 and 0.61.0 rebuild Analyze, then the Dashboard, Campaigns and About, to the second design canvas. 0.58.0: Analyze (full tab and popup) gets "Sites it used" — every domain, cited first, each opening to every page read there — the at-a-glance card stops truncating, "What backs each brand" moves to the very bottom, and product/image cards show the real pictures (with a fallback to the original image an images.openai.com thumbnail encodes, `src/lib/image-url.js`); also the `sanitizeText` cite-marker fix. 0.57.0: fixes from one real "budget hotels" question asked on ChatGPT, Gemini and Grok (see "Answers: copies, cards, ads and links (0.57.0)" below). 0.56.0: the remaining canvas items (Analyze's top-bar search and pager, Mentions on the competitor page, Light/Dark in Settings) and an end-to-end check of the campaign runner from the new header, with two fixes it found (see 7). 0.55.0: Campaigns, the competitor page, setup's "What this campaign should measure" and the one-row top bar rebuilt to the canvas (see 7 under "UI redesign, release by release"). 0.54.0: full-tab Analyze rebuilt to match the canvas board section by section (reported: "the new layout has not completily and properly been implemented at all"); the next releases do the same for Campaigns and the popup header (see "UI redesign, release by release", 7). 0.53.0: the designed PDF reports, for a campaign's run and for one answer (see below). It is release 6b, the last of the owner's canvas redesign; 0.52.0 was release 6a (the export dialog with a real .xlsx workbook and CSV tables), 0.51.0 release 5 (About as five pages), 0.50.0 release 4 (a campaign's results as one board, and a page for each competitor against you), 0.49.0 release 3 (the Dashboard as a searchable history of prompts, and a campaign's results moved to Campaigns), 0.48.0 release 2 (the full tab's new Analyze, with engine tabs and an engine comparison) and 0.47.0 release 1 (the bundled IBM Plex typeface, the popup's new Analyze screen, Compare out of the top menu); the rest is planned release by release (see "UI redesign, release by release"). 0.46.0 redesigned the campaign setup screen. 0.45.1 was never released; 0.45.2 was another model's commit (`c866508`) whose Grok change is undone in 0.45.3 — see open problem 1.
- **Tests.** 124 unit and 81 browser test files (1.0.8).
- **Last real run: v0.45.4 (Gemini + Grok only), 10/20.** Gemini 10/10; Grok 0/10, fixed in 0.45.5, not yet run (0.46.0 carries the same fix). The last real run was on v0.43.0 (see the run history).

## Release 1.0.0 (November 2026)

The store's version was 0.36. 1.0.0 is the first release since; the store pack is in `store/`: `LISTING.md` (description, a reason for every permission, the data-use answers), `PRIVACY.md` (to host and link), `MANUAL-TESTS.md` (what only a person with real accounts and machines can check), and `screenshots/`.

- **No new site access on update.** `google.com` was dropped (the Gemini sign-in check reads cookies by gemini.google.com's address, `src/lib/auth-check.js`); `security-hardening.test` fails if a host beyond 0.36's is added, because a new one switches the extension off for every existing user until they approve it.
- **The update test now tests the update.** `test/upgrade-capture.test.mjs` used to load the new build over the old one in the same profile, and Chrome kept running the old service-worker script: every check after the "update" tested the old background. The profile's stored worker scripts are now dropped between the runs (as a store update does) and the test checks that `build-info` answers with this build. CI runs it from v0.80.0 and from v0.36.0 (`--from 4d5a046`).
- **Help for a first-time user** (`src/lib/onboarding.js`, tested by `getting-started.test` and `onboarding-ui.test`): Get started on the Dashboard (five steps, ticked by what was done; `cito-gs-*` in localStorage), "Based on N answers…" and **What to do next** on a campaign's overview, example prompts in setup (**Fill in examples**), `ui/help.html` (linked from Get started and About), and the welcome guide's **What's changed** step for an update from before 0.80 (`citoUpdatedFrom`, recorded on update by `background.js`). All of it is translated; the language picker marks the five translations beta.

## Release 1.1.4: 1.0.10 and 1.1.3 together (4 Dec 2026)

Both built AI Overviews from the owner's own searches. 1.1's `ownQuery()` watcher in `src/content-iso.js` is the one kept (it also records "no overview" on a search, as the owner approved); 1.0.10's `/goto` sources, flat pills, duplicate-card names and the removed Dashboard strip are kept too. 1.0.10's browser test is `test/aio-own-search-ui.test.mjs`. `watchOwnOverview()` below no longer exists.

## Release 1.0.10: AI Overviews from the owner's own searches (3 Dec 2026)

The owner searched Google for "best sneakers for man under 2000", saw an AI Overview, and the tool saved nothing: 1.0.8 reads overviews on a campaign run's searches only (`lcfc=1` or a run tab). The owner asked for their own searches too, so that rule is lifted for the overview box only.
- `src/content-iso.js` `watchOwnOverview()`: on an ordinary `/search` that isn't a run's (a `q=`, no `tbm=` or `udm=`), waits for `[data-scope-id="turn"][data-aioc]` to hold more than 40 characters that stop growing (five reads 0.7 s apart, about a minute at most), then sends its `outerHTML` as a run does (`raw-conversation`, `transport: "aio-dom"`). A `sessionStorage` key (question plus a hash of the text) keeps Back or a reload from saving it twice. No box, nothing sent: "no overview shown" stays a campaign finding. `content-main.js` is unchanged (no network reading on results pages). The background, adapter and engine lists needed no change.
- The owner's query showed a second gap, in the reader: its overview links sources only through `/goto` redirects, and its data islands have one more header field (`TAG|||ids|[json]`), so 1.0.9 saved it with no sources, and with the source and shopping cards run into the answer (18 "Adidas"). Fixed: `aiModeStream.islands()` reads both headers and `readIslands()` the results page's flat pill (`["<uuid>", null, null, 0, favicon, site, n, url, …]`); `aioStream.panelStart()` also cuts at the first `<ul>` of `data-src-id` cards; `adapters/aio.js` swaps a source card's site root for the pill's full address on the same site, and merges a card named twice ("Campus Camp Clint (around ₹1,289–₹1,469)" and "Campus Camp Clint"). On the saved live page: two sources (the Reddit thread's own address, PUMA India), five cards, the answer ending at its last sentence. `aio-goto-layout.test` (unit).
- The Dashboard's summary strip (total, weeks, kinds of answer) is removed from the full tab, as asked; with it go the tab's week and kind filters (the popup keeps its kind chips). `dashboard.test` checks the strip is gone.
- Tests: `aio-own-search.test` (browser: the real extension on a mock results page that writes the box in two steps; Images and a page with no box save nothing). Checked live on 3 Dec 2026 with the owner's query.
- This replaces the separate `aio` engine first written on the PR branch (oshwetank/llm-citation-checker#39) before master had its own; that branch merged master in and kept master's engine.

## Release 1.0.9: run and page state fixes (30 Nov 2026)

From a state audit the owner approved (ISM-01 to ISM-03). Each fix has a test that fails on 1.0.8's code and passes now.

- **Run lifecycle (ISM-01, `src/background.js`, `src/lib/runPhase.js`).**
  - `runPhase()` names the run's phase (idle, starting, running, cooling, paused, parked) from the loader's flags, and `canRun()` says which actions each phase allows.
  - `loaderStart` claims `loaderStarting` before the sign-in check, so a second start is refused with `busy: true`. The queue puts a refused campaign back at the front.
  - `loaderRunLeg` numbers each dispatch (`leg.dispatchSeq`) and re-checks it after every wait (`legDispatchStale`). A Pause, Stop or newer dispatch that lands meanwhile leaves the prompt unsent.
  - Resume runs one at a time (`loaderResume`, chained). Pause and Stop bump `loader.controlSeq`, which a Resume in progress checks; tabs it opened for a run that was stopped are closed.
  - When only one engine was cooling down, Resume no longer re-sends the other engines' current prompts.
  - Tests: `run-phase.test`, `run-lifecycle.test`.
- **Campaign switch (ISM-02, `ui/panel.js`).**
  - The page-wide `cpFromBroadcast` flag is gone. `load()` and `loadGeo()` take `{ reason: "broadcast" }`, and a refresh after a capture keeps the page only when the page on screen (`cpShownId`) is the running campaign's.
  - The picker's dimming always ends.
  - Test: `campaign-switch-ui.test`.
- **Dashboard request (ISM-03, `ui/campaignDash.js`).** Only a request still on its way is shared; the 3 s reuse is gone. The panel drops the request in flight when a run ends (`forgetCampaignDashRequest`). Test: `campaign-switch-ui.test`.
- **Deferred:** the turn loop in `content-iso.js` `begin()` (14 flags; no bug found). Rewriting it would risk the capture reliability the live runs showed.

## Release 1.0.8: the campaign dashboard (29 Nov 2026)

Built on 1.0.7 (PR #37's branch, merged in), since that is what the owner runs.

The extended layout from the design canvas, live in the full tab. The owner's rules: no "top concepts" or themes, no recommendations, no data-quality page; sections that need more runs are greyed with a hover that says how many.
- `src/lib/campaignDash.js`: `dashRecords` (background: one small row per answer, skipping no-answer and usage-limited ones; run numbers count only runs with answers), `dashSearch`, and `dashModel` (every page's values, worked out in the panel from those rows; locks at 2, 3 and 5 runs). Numbers use `brandPresence` / `computeMetrics` definitions; `test/campaign-dash.test.mjs` checks them against `computeMetrics`.
- `ui/campaignDash.js` draws `ui/campaignDashTemplate.js` with `ui/dcRender.js` (text and attributes only, never HTML); styles in `ui/campaignDash.css`, scoped to `.cdash`.
- Background messages `campaign-dash` and `campaign-dash-search` (`src/background.js`); running runs are left out.
- The dashboard is the **only** results view in the full tab (owner, 29 Nov: "remove the classic board"); the popup, too small for it, keeps the classic board. `cito-board-mode` is no longer read. Strings are English only for now.

Then, in the same release (all on PR #37's branch, `fix/campaign-board-counts`). Every screen change below was approved on a mockup first (the owner's rule: no UI change without one).

- **AI Overviews, the 6th engine** (`aio`): `src/lib/aioStream.js` reads the overview box (`[data-scope-id="turn"][data-aioc]`, answer = the `aimc` subtree, chips and the source panel stripped), `src/adapters/aio.js`; run tabs (`lcfc=1`), and since 1.0.10 the owner's own searches too (the box only). "No overview shown" counts as answered and stays out of visibility ("Overview shown for N of M"). On for new campaigns; added once to every older campaign from its next run (`addGoogleEnginesOnce`, logged as a setup change). Same google.com permission as AI Mode: no new site access.
- **Logos** for AI Mode and AI Overviews: the extension's own marks in Google's four colours (not Google's logo).
- **Full names**: `brandMentions[].names` (`fullNamesFor`), shown in grey after each brand in Analyze and the boards.
- **Brands**: many rules, each checked on the corpus (`tools/brand-audit.mjs`, 3,267 answers in `live-harness/audit/corpus/`): seller slots of product cards, label words, page buttons, foams, review sites, banks named only as offers, "certain X", 's, "X India", the brand inside its scheme ("OneASICS"), models sharing a maker's first word, versioned product lines, cards written as text lines (`cardNamesFromText`). Before adding a rule, run old against new on the corpus and read every brand lost: twice a rule looked right on its answer and broke dozens elsewhere (folding any word inside another name; a name ending in a product word). `test/analyze-108.test.mjs` holds today's real answers (`test/fixtures/running-shoes-108.json`).
- **Analyze**: "mentioned" for a brand that appears in an answer (everywhere a person reads it, translations' keys renamed; the Excel export keeps its column names because import reads them); "Sites it searched" for AI Mode/AIO instead of "searches not shown"; cited pages split by platform and by content (`src/lib/pageKind.js`); the AI check section removed; "Where it came from" as one status line and one table. AI Mode's bare home-page copy of each cited site is no longer counted.
- **Campaign page**: one compact bar; the campaign's name opens a menu (switch, New, Import, Recently deleted); a run is one progress line (details folded); results straight below; the page is locked while a switch loads (Run on the old page started the old campaign once). **Runs & setup changes** is a dashboard page (the run history and setup changes the classic board had). Suggested competitors moved to the Competitive set page.
- **Dashboard filter menus** sat under their own click-away layer (z-index), so a mouse click only closed them; scripted clicks went through, so tests passed. `campaign-dash-ui` now clicks with a mouse.
- **Tab switches**: no movement. The panel's own 4px rise restarted when Motion's entrance class came off at 500 ms; both gone, the entrance is a fade.
- **Speed**: the panel reads stored answers straight from IndexedDB (`src/lib/recordLight.js`; 64 MB through a message took 2.5 s and queued every other request); the dashboard's rows are fetched once. Campaigns opens in ~4 s instead of ~6.
- **Old answers re-read** with the new rules after the update, by the minute heartbeat in ~40 s slices (`redetectTick`, state in `redetect108`), waiting while a run goes. 9,400 captures took 47 min on the test profile. One message doing it all ran past Chrome's 5-minute limit and never finished.
- **Known limits**: a product line with no version and no maker written alone stays as its own name ("Decathlon Kalenji Support"); Grok's empty usage-limit records; old answers keep their brand lists until the re-read reaches them (oldest first).
- **Tests**: 124 unit files pass. Browser: all pass locally except `builtin-ai` (needs a graphics chip), `prompt-submit` and `upgrade-capture` (Windows `tar`), which fail the same on 1.0.7 here; check CI.

## Release 1.0.5 (24 Nov 2026)

**Ask on one data foundation, Stage 1** (design: the Ask architecture document, the same as PR #35). The owner's decisions: ask back only when two matches are close, otherwise use the best one and show it as a chip; Dashboard history is its own collection, "My questions"; Stage 3 gets an optional embeddings download; Stage 1 first.
- `src/lib/askCatalog.js`: the map of names (campaigns plus My questions, brands with every spelling, tags, prompts, runs, engines with nicknames, cited sites), lookup (exact, then fuzzy trigram), and `factOf` (one row per turn).
- `src/lib/askPlan.js`: the rule pass (intent, measures, by, dates, own brand, topic words, in the six interface languages where the words differ) and `resolveScope`, with the eight fixed rules of the design. A follow-up keeps the last plan. A brand is a subject, not a scope. Close candidates are asked back.
- `src/lib/askExecute.js`: runs a plan with `campaignInsights` and `brandTrend`, so Ask's numbers are the boards' (parity checked in `ask-plan.test`). Each result carries its coverage: answers, turns with no answer or stopped by a limit, engines missing, run.
- `src/lib/askReply.js`: the scope line and chips, coverage notes, and template replies.
- `assistant.js` `askPlanned`: plan, then scope or ask back, then execute, then the reply (written by the model from the results when one is on, otherwise by the template), then `checkNumbers`. `aiService.askQuestion` uses it, and works with no model. The old tool loop (`ask`, `assistantTools.js`) stays for the code and its tests, but Ask no longer calls it.
- UI (`ui/askView.js`): the chat shows with or without a model. Each answer has its scope as chips; changing a chip re-runs the plan without the model. Ask-back choices are buttons. Ask starts on the campaign it was opened from, or on My questions from the Dashboard (`askFrom` in `panel.js`).
- **Stage 2, the model on rails** (`src/lib/askModelPlan.js`): the model is asked only when a rule left something open: an intent no rule recognised, or no campaign named and none open on the page. It picks from the real intents and campaign ids in a fixed JSON form (Chrome's model: `schema` → `responseConstraint`; Qwen: checked, asked again once, then dropped). Every value is checked against the choices, and a campaign taken from the wording is said in a note. Tests: `ask-model-plan.test`.
- **Gold set** (`test/fixtures/ask-gold.mjs`, `ask-gold.test`): 59 questions over `test/fixtures/ask-data.mjs`, 10 of them in Spanish, Portuguese, French, Hindi or Arabic. The rule pass must get all 53 it is meant to (it does). The 6 harder ones are the model's job; the rules alone get 1.
- **Stage 3, search inside answers** (`src/lib/passages.js`): each answer is split into passages (paragraphs, list items, table rows; the question is one too, marked), searched by BM25 over Intl.Segmenter words with accents folded, a light English stem and typo tolerance (a word found nowhere is read as the nearest real one, and the reply says so). Every query word must be in a passage. Ask's wording questions and the Dashboard's Answers search both use it, ranked best first rather than newest first. The Dashboard reads no typos: a typo read as a nearby word could claim an answer holds a word it doesn't (dashboard.test caught it). Tests: `passages.test`.
- **Search by meaning** (`src/lib/meaning.js`, `src/lib/meaningEngine.js`; the switch "Search by meaning" in Models): multilingual-e5-small, quantized, ~135 MB, pinned to revision 761b726, run in the offscreen page. Passage vectors are kept in that page's IndexedDB (`cito-meaning`) with a hash of the text, and at most 2,000 new passages are embedded per search. Its ranking is fused with the keyword one by Reciprocal Rank Fusion (k = 60). Removing the model deletes the vectors too. The live model is not run in CI; `passages.test` covers the arithmetic with a stand-in embedder.
- **Stage 4**: Ask, its Continue in… (it carries the executor's result) and the Dashboard search now stand on the same code as the boards. The AI labels' stance per brand is a scope filter ("answers that recommend Kovo": `scope.stance`, shown as a chip, with a note that only labelled answers count).
- **Left:** running the gold set with the real models (extend `scripts/eval-llm.mjs`; it needs the model downloads), a persisted Facts table in IndexedDB (rows are built per question for now), and replies in other languages without a model (templates are English).

**Gemini sent questions 2 to 4 times, as separate conversations: fixed.** Traced live on 24 Nov 2026, request by request, and confirmed in Gemini's own history (each copy a real conversation).
- **The cause:** Gemini no longer sends through StreamGenerate. A question now goes up as a POST to its WebChannel, `/v1/processSession`, in the `req0___data__` field (2–3 KB). `content-main.js` only knew StreamGenerate, so Gemini's own send was never seen. The submit loop took its click as "not sent yet" and pressed Enter about 4 s later, sometimes clicking again too. Each press was an upload, so each became a conversation (trace: `click … enter … reclick`).
- **The fix:** an upload to `processSession` carrying a question (`req0___data__`, over 600 bytes; the channel's own housekeeping posts there are 0–130 bytes) is Gemini's send (`geminiUpload` in content-main, for fetch and XHR). Gemini uploads about 4 s after the click, so on Gemini a second press waits 12 s (`RETRY_GAP_MS`).
- **Live result:** 5 questions in one run, one upload each, 5 conversations, no copies. Before: 21 of 25 questions had copies, with one tab or two.
- **Tests:** `engine-submit-signal.test` (the upload is a send; housekeeping is not; fails on the old code) and `prompt-submit.test`.
- Two changes made along the way stay. Gemini gets its question in `lcfcq`, so it never acts on `?q=` itself. A conversation address seen at any moment counts as sent (`sawConversation`, through the Navigation API), because Gemini flips its address between `/app` and `/app/<id>`. Neither was the cause.
- The board always counted one copy per prompt and engine (`latestAnswers`), so earlier numbers weren't doubled; the cost was the account's usage and the user's Gemini history.

**Speed, reliability and the popup (1.0.5, the owner's asks).**
- **Pace:** every engine now runs fast by default: two tabs, 3–6 s between questions, AI Mode and ChatGPT included (`lib/pacing.js`). The old pace is the Settings switch **Careful pace** (`carefulPace`, read into `loader.options.careful` at the run's start): ChatGPT and AI Mode in one tab, AI Mode 60–120 s apart and at most 30 an hour. Known cost of fast: ChatGPT's hourly limit comes sooner (about 85 questions in 40 minutes in the stress run, one tab), and Google's robot check is likelier; both pause only that engine, as before.
- **Run guard** (background.js, `pauseForOffline` / `retryTurn` / `replaceLegTab` / `pauseForStorage`):
    - **The internet drops:** the run waits and nothing is failed or sent into an error page. It goes on by itself when the connection is back, and the question that was in flight is asked again.
    - **The computer slept:** a turn that ran out its time is asked again, twice at most.
    - **A run tab is closed or crashes:** a new tab takes over at once and the question is asked again, up to 3 replacements per tab.
    - **Browser storage is full:** the run pauses and says so.
    - **Power loss or the browser closing:** this was already handled. The run is saved after every turn and comes back paused at the same question.
    - Tests: `run-guard.test` (offline and back; a tab closed mid-run).
- **Popup:** campaigns are created and edited in the full view only. In the popup, New, Import and Edit open the full view on that campaign (`?campaign=`, `?newCampaign=1`, `?importCampaign=1`). The popup closes when focus moves, and a half-typed setup went with it. Tests: `campaign-popup.test`.
- **Model download bar:** one file finishing no longer shows 100% for the whole model; seen at 0.9 of 1.5 GB.

## 1.0.7: fixes from the go-live test (25 Nov 2026)

A full live test before launch, in the signed-in harness browser (live-harness/audit/golive: findings.md, the scripts, the corpus dump): one question on all five engines, the Dashboard (search, filters, sort, every export), a new campaign created, run on five engines, paused, resumed, retried, every section and drilldown, the campaign exports, share file, delete, Recently deleted, Import (numbers identical after a delete and re-import), Ask, About, the popup.

- **Brands.** Labels were brands ("**Limitation:**", "**Lead Scoring:**", "**Trade-off.**", "**Team features for 10 people**:", "**Avoid HubSpot or Salesforce**") and Grok's pick in a bold opening sentence was missed. Rules in `structuralCandidates` (labelSpan, namedOutside, the lowIn first/last-word test, ABSTRACT_TAIL) and `cleanCandidateText` (closing dot, advice verbs, plan in brackets, lists). Every stored answer (3,070) was re-detected with the old and new code: 611 entries gone (almost all labels), 130 added (HubSpot +18, Bitrix24 +13, Salesforce +12). Known left: "Indian Ecosystem Readiness" (its first word is always capitalised), a few longer forms of junk that was already there in paint answers. Test: `brands-golive.test` (the five live answers as captured, fixtures/golive-crm.json).
- **AI Mode** source chips (" SHK Global Ventures") are dropped from the answer text when they spell a source's site (`adapters/aimode.js`).
- **Speed.** `wordRe` caches its patterns; `extractBrandsFromText` and `brandPresence` skip names whose letters aren't in the text; `brandPresence` prepares each answer once. A 795-answer board: ~10 s → ~6 s, every board identical before/after (compared JSON). Detection over the whole store: 87 s → 9 s.
- **Ask.** Was 35-57 s a question, and once over five minutes. Now 1-2 s: the reply is the one worked out from the data (`askPlanned` `reword` off by default, on with `askReword`, set only by the test model); the model loads only if a question needs it, with time limits (`ASK_LIMITS`) and `timeLimitMs` passed down so it really stops; Ask stops the labelling's reply (`llmEngine.interrupt`) and holds the queue for a minute. Campaigns match by each part of a "Short — description" name ("R2", "the Go-live test campaign"). "Biggest competitor" is a ranking, "X but not Y" a gap.
- **Built-in AI, measured** (Qwen3.5 2B, AMD integrated graphics, 16 GB): ~5 tokens/s; 70 s per labelled answer; the extension's own benchmark scored 2 of 5; rewording turned "LeadSquared 50%" into "does not appear in any of the 24 answers". Loaded, it takes ~4.5 GB (free RAM 11.2 → 6.7 GB). It unloads after 2 minutes idle.
- **Memory.** A five-engine run keeps ~10 engine tabs open, 7.4 GB of tabs; a foreground tab of your own stays smooth (p95 delay 11 ms, as at rest) and is never left or hidden. After a run the labelling loads the model and works through the new answers (~70 s each). On 4 GB or less (`navigator.deviceMemory`) runs use one tab per engine (`tabsForEngine`).
- **Campaign board.** AI Mode's searches "not published"; "Cited by more than one engine" on 3+ engines; "Today's run hasn't happened yet" not shown while it runs; a paused run shows "next:" without a clock; menus close on Escape, one at a time, and no longer add a document listener per redraw. Competitor suggestions take the spelling the answers use most ("India Post", not "India").
- **CI.** `builtin-ai.test` opens "More settings" (the AI card is there since 1.0.6): the 1.0.6 CI failure.
- **Screen fixes, approved and built** (mockup: https://claude.ai/artifact/2LRWnXU4jWCnPK5i8Z5Tjf, private): Dashboard Export opens leftward (`.db-menu-end`); at 3 campaigns the add/import chips stay greyed with `#cpLimitNote`; `.cv-sugg` spacing; topic `.cv-pill-fit` ends with "…"; the full tab keeps its tab in the address (`TAB_HASH`, restored after the script has loaded).
- **Failed prompts asked again** (`queueAutoRetry`): a run that finishes by itself puts a retry of its missing answers first in the run queue; once only, never after Stop. Live: couriers run 13/15 → retry asked 3, got 1; 2 Gemini turns failed twice ("timeout: sent, no answer captured"), though the same prompt by hand was captured in 26 s. Intermittent: the earlier run that day had Gemini 5/5.
- **Language** is beta in Settings: brand lists are tuned for English.
- **Expert mode**: one switch (`data-detail`), `.x-only` hidden by CSS unless Expert, `isExpert()` for the Raw tab and the raw breakdown; Analyze only. New Expert detail must be tagged `.x-only`: `analyze-tab.test` fails if an "Expert" badge shows in Simple.
- **AI Mode signed in** captured fine (sources, cards, brands). Its "signed in" reads "unknown": Google's account cookies are on google.com, which the extension can't read without broader access (as Gemini). "Rated … by X" is now an attribution (RunRepeat); units and "Gen" aren't brands.
- **Security audit** (25 Nov): strict CSP (`'self'` + wasm), no web-accessible resources or externally_connectable; page scripts may send only capture messages (`senderGate.js`, tested); answer HTML escapes everything and links only https (checked with hostile input on all five engines); imported `.cito` files are size-capped, URL-scrubbed and re-keyed; network calls go only to the engine's own site, cited pages (opt-in, public addresses only), model downloads and the (unconfigured) server; the store zip holds only manifest/_locales/icons/fonts/src/ui and refuses secrets. Test fixtures hold expired ChatGPT resume tokens (private repo).
- **Browsers**: Chrome; Edge 158 loaded and all five tabs opened without errors; the Firefox build builds (not run: no Firefox here).
- **Known**: the event log keeps 200 entries and the capture debugger's "capture:fetch" lines fill it during a run, pushing out useful events. Scheduling is mocked up, not built. Update emails need the Supabase project and Vercel deployment (server/README.md), then `src/lib/cloudConfig.js`.

## 1.0.6: simpler, and AI Mode always on (owner's feedback of 24 Nov 2026)

- **AI Mode always on.** www.google.com is in `host_permissions` and both content scripts match `https://www.google.com/search*`; each exits at once on a results page without `udm=50`. No switch and no permission prompt; the scripts 1.0.5 registered at run time are removed on install/startup (`syncAiModeScripts`). **Cost:** Web Store users approve the new site once on update; Chrome keeps the extension off until they do. `security-hardening.test` records the decision. The owner's HAR of an AI Mode answer reads correctly (answer, 8 products, prices), so the miss was the switch, not the reader.
- **A campaign's sections, vertical.** In the full tab a campaign's sections (Overview, Brands, Sources…) are a list down the side of its results (`.cv-layout`, campaignView.js), left by default, right via Settings → Campaign sections (`cito-nav-side` → `data-nav` on `<html>`, set before the first paint in display-boot.js). The app's own bar (Analyze, Dashboard, Campaigns, Ask, About) stays across the top: a first try put that down the side and the owner rejected it ("That was not what I meant … Please change that to what it was"). The popup keeps the sections in a row.
- **About is four pages:** Get started (the steps plus the built-in AI in one button), Settings (Appearance, Campaign sections, Language, built-in AI; everything else under a closed "More settings"; changes save themselves, 0.5 s after the last one), Glossary, Help (capture check, report a problem, data & tools, the activity log folded). Account shows under Settings.
- **Capture debugger on from install,** and switched on once for existing installs (`debugOn106`); it has no switch any more.
- **The built-in AI in one button** (`mountAiSetup`, ui/modelSwitches.js): the writer, then search by meaning, with one bar; the models one by one are folded inside. Download errors are said in words (`plainError`); the meaning model's files are fetched up to three times (meaningEngine.js). "Failed to fetch" on the owner's other computer meant huggingface.co's download server couldn't be reached from there; on this machine the same download took 45 s.
- **A first look**, once, in the full tab (`cito-start-106`); automated browsers see it only with `cito-test-first-look`.
- **No layout jumps:** a campaign's page is built off the page and swapped in once (`swapWhenReady`, `cpFind`): layout shift 0.235 → 0 per visit, measured. The footer stays below the fold.
- **Each number once:** the cards on Overview show the headline only (each engine's figures are the By engine table); the run's date, the answer count and the brand's visibility are said once; Signals no longer repeats Search breadth or Your own site. Ask lists each answer once, with a count, and drops notes that repeat the reply.
- **Brands:** a describing word in front of a maker ("Personalised", "Engraved", …) is dropped (`dropLeadDescriptor`), and a chooser's field labels ("Occasion", "Recipient", …) are noise. Test: `brands-descriptors.test`.
- **No question-mark cursor** on terms with a definition.
- **Approved first.** The owner reviewed all ten screens on a clickable preview of real screenshots (https://claude.ai/artifact/L1UPmBVaxUeTs2wT7iQ2jJ, private) and kept all of them (24 Nov 2026). From now on any UI change gets such a preview, and approval, before code.
- Tests: `layout-106.test` (the campaign sections list, left/right kept, About's four pages, Settings saving by itself, no AI Mode or debugger switch, the first look once, the popup's bar). The older UI tests now check the approved screens: about, ask-ui, display-settings, theme-style, app-header, laya-ui, ai-engines, tour-once, campaign-board-ui, campaign-view-ui, campaign-drilldown, campaign-combined-ui, campaign-share-ui, capture-real-page.
- The owner's 1.0.3 copy (the HCL run, 215 "sent, no answer captured" on ChatGPT at `/c/local-…`) is the bug 1.0.4 fixed; that browser needs this version.

## ChatGPT's local conversation address (1.0.4)

The owner's Birla Opus campaign (23 Nov 2026, 35 prompts, ChatGPT + Gemini, on 1.0.3): Gemini 35/35, one copy each (the 1.0.3 duplicate fix, confirmed on a real account). ChatGPT 10/35: 32 turns "sent, no answer captured", each trace ending `sent:url` at `/c/local-chatgpt-…`, the address ChatGPT shows before its servers have the conversation; no request, no answer on the page. `submittedWhy()` no longer takes a local address, or the question in the transcript while the address is local, as sent; the composer-cleared check then gives up after ~10 s with "ChatGPT showed the question but never sent it (its address stayed local)" (`prompt-submit.test`). Not re-sent automatically: if the question did leave by a route the hook can't see, a second send would ask twice. Why ChatGPT doesn't send is not known yet: Debug capture was off, so the owner's next export with it on should show the requests.

## Live run of 23 Nov 2026 (1.0.3)

Two campaigns of 265 prompts each (small-business CRM, running shoes) on ChatGPT, Gemini and Perplexity, with an independent check of every stored answer (harness in live-harness/audit/r2, not in this repository). Each fix has a test that fails on the old code.

- **Gemini duplicates.** `dropQ()` put back the address the page started on, with no history state; Gemini, already at /app/<id>, re-sent the question into 3 to 5 new conversations. It now only removes q, keeps the state, and leaves Gemini's address alone (`prompt-submit.test`). Not yet confirmed against live Gemini.
- **False rate limit.** Links to other sites are left out of the limit-notice scan (Perplexity's source cards sit outside .prose).
- **Queue.** The header is live only on the running campaign's page (`cpHolding`), so Run queues from any other; `userPaused` separates Pause from an engine's cooldown (`campaign-combined-ui.test`).
- **Panel.** A capture no longer rebuilds an open setup form (`campaign-setup-hold.test`); the capture-missed check is single-flight (`capture-missed-poll.test`).
- **Board.** A copy with an answer always beats one without (ChatGPT's /conversation/resume), in `oneCapturePerPrompt` and `latestAnswers`.
- **Brands.** `cleanCandidateText` keeps the name before a closing colon when it is name-shaped and not a label the answer writes in lower case; "A B & C D" labels split; new NOISE and category words (`brands-label-bullets.test`).
- **Left:** one-off bold names in prose and plain-prose names (Gemini's recall gap); numbered "**Label:**" checklist items; Stop leaves the run's tabs open by design, so repeated stop-and-run piles up tabs.

## Live run of 22 Nov 2026 (1.0.2)

151 questions across industries (shoes, CRMs, insurance, clinics, hotels, SaaS, banks…) were typed by Playwright into ChatGPT, Gemini, Perplexity and Grok in one signed-in Chromium with the unpacked extension, and every stored record was compared with what the engine's page showed (answer text, bold names, links, whether it searched). The harness is not in this repository; the fixes it led to are, each with a test written for it.

- **Grok's free tier ran out after ~28 questions.** Every later turn came back as an empty answer whose `/load-responses` copy carries `streamErrors[].usageLimitReached`; it was stored as an answer and shown "From memory". `adapters/grok.js` `restStreamError()` now sets `gatewayError: "usage_limit_reached"`, and `analyzeView.answerKind()` has a `noanswer` kind (`grok-usage-limit.test`).
- **Gemini's question block gained a screen-reader `h5` ("You said Q")** so `pagePromptNow()` read "Q\n\nQ". `content-iso.js` `geminiQuestionText()` reads `p.query-text-line`; storage collapses a doubled question so Reprocess all repairs old records (`gemini-page-prompt.test`).
- **Duplicates.** ChatGPT card answers' mid-layout copies don't share an opening with the finished text; `sameAnswer.js` joins copies whose ChatGPT `messageIds` are a subset, or that share a 300-letter opening. Perplexity threads are at `/session/<id>`, now an answer key (`same-answer.test`).
- **Places.** Gemini's WebChannel cards (`kind: "place"`) become `places`; ChatGPT's newer listing components carry `local_business` in `action_payload` (`gemini-places.test`, `chatgpt-places-genui.test`).
- **Brands.** `vendorInAnswer()` (multi-word makers whose first word is an ordinary word), bold names after a heading label, bold lists, repeated bold names, sentence lists after "brands/picks/options … include/such as", organisation names in tables, more attribution verbs, and several label filters (`brands-multiword-makers.test`, 30+ cases from the run's shapes, synthetic names).
- **Perplexity answers got short** (~400–600 characters instead of 3,500–8,000) after ~20 questions on the same account: the engine's own limit on fuller answers, not a capture problem.
- **What's left.** Gemini's brand recall is the weakest (~70% of bold names): one-off bold names in prose without a model number ("**Bigin**", "**Pepperfry**") are still missed on purpose, since bold is as often emphasis. Product cards from Gemini's shopping results for the user's own country (an Indian account asking about US meal kits) are kept as shown.

### Audit of the same run against the network data (22 Nov 2026, second pass)

Every stored answer was compared three ways: with the engine's raw network capture read by an independent parser (not the extension's code), with the page snapshot, and with what Analyze draws. Findings and fixes:

- **Short Perplexity answers had no brands.** 66 of 151 were 2–3 sentences with no list, table or bold, naming each pick once ("Groww is likely the easiest…; compare Zerodha and Upstox"). The prose fallback (`proseNameCandidates`) needed a model number or a second mention. It now also takes, when given the sources and the question: a name in a list ("A, B and C"; "and" no longer joins names), a name framed as the pick ("X is a strong all-round pick"), bold that is exactly the name, a source's site or a page title (multi-word) or a snippet naming it. Places ("in Gurgaon", "in cities such as Pune…"), words of the question, labels and dates, and the generic-noun sets stay out. 49 of the 66 now get brands; the rest name none (`brands-short-prose.test`). It still runs only when nothing else found a brand.
- **Perplexity `/session/` answers often never reach the page's fetch** (17 of 151): the network hook saw nothing and only the page copy (one source per citation where the page shows "+1"/"+2") was stored. `content-iso.js` `readPerplexityThread()` now reads `/rest/thread/<id>` once the answer settles and sends the entry as a stream message; the adapter already reads its blocks (10 sources, 3 cited, matching "+2").
- **A second page of a cited site was marked cited.** The page reader matched Perplexity's citation badges by domain prefix; with exact `data-pplx-citation-url` markup present, badges no longer decide for sites that have it. `mergeAnswers` also lets a text that marks its own citations (`[[cite:URL]]`) decide which of its pages are cited (`same-answer.test`).
- **Short answers stored twice** (18): the network and page copies of one `/session/` answer cited differently, and `textsAgree` compared the cite markers' letters. They are dropped before comparing (`same-answer.test`).
- **Snippets.** Perplexity sends a page's search snippet, then another once read; only the last was kept, so "Not in what the engine sent" was shown for brands the first snippet named. All distinct snippets are kept, the last first (`perplexity-block-stream.test`).
- **ChatGPT's "Official … website" links** (`<Link url title/>` in its layout) were stripped as layout code: ~270 links across 82 answers. `genui.js` keeps them as markdown links (`chatgpt-genui.test`).
- **Brands:** a one-word name opening on its number ("91springboard") was dropped; a brand's distinctive short name ("BHIVE" of "BHIVE Workspace", "WeWork") now counts for it, which also fixes "Named first".
- **Checked and fine:** ChatGPT's page shows more words than the record only for page furniture (map controls, follow-up form options, "You said"); Grok's empty records are its free-tier limit (`usage_limit_reached`).

### Third pass: every data point (22 Nov 2026)

- **ChatGPT section headings as products** (124 of 137 answers): a card with no entity and no picture titled "Best…/Top…/My top 4 picks" is a heading; `genui.js readCard()` leaves it as text (`chatgpt-genui.test`). The header chip's "N product cards" now uses the products section's count.
- **Gemini**: `<ProductComparisonTable>` JSON becomes a markdown table; `<br>` in table cells renders as a break (export and Analyze, `exportDoc.markdownToHtml`); place cards get rating and kind from the stream before `places/<id>` (`geminiChannel.channelPlaceDetails`); product pictures (`images[]`) are drawn in Analyze — 569 never showed (`gemini-places.test`, `answer-links.test`).
- **Perplexity**: each source keeps its date (`platformSpecific.pubDate`, 1,133 of 1,379) and the trusted badge from `trust.type_of_trust` (484; it was only read from the page copy) (`perplexity-block-stream.test`).
- **Brands**: half names made whole (every mention continues with the same word and the name ends on "&", an organisation word, the source's site, or an ordinary word that is the name's first word — "Blue Dart"; never a product line, a CamelCase line name, a word of the question, or a tracked name); names bolded side by side in a prose sentence are each a name; map-listing titles cut to the name ("X | Y | Z", "X - Y in City", "X (Area)"); a word the question sets the scene with ("in Seoul", "for WordPress") or its category word written lowercase in the answer is not a brand (`brands-short-prose.test`).
- **Checked and fine:** "from memory" labels (all 18 Gemini ones are real), no ads in the run, follow-up suggestions never counted as searches, ChatGPT places keep rating/reviews/hours, ChatGPT/Perplexity images in Analyze all load (lazy).
- **Campaign, live (5 courier prompts × ChatGPT/Gemini/Perplexity):** Gemini now sends `?q=` itself, so every Gemini turn was asked twice (its own send plus ours typed 0.8 s later; 9 records for 5 prompts). `content-iso.js` gives Gemini the 3.2 s native-submit wait and takes its `/app/<id>` address as sent before typing. ChatGPT's `prepare … "sent"` request came from the `?q=` pre-fill while the question sat unsent; it no longer counts as sent without the page showing it, and the runner waits 8 s after it before pressing Send (3 of 5 ChatGPT turns failed, twice; 3/3 after). Second run: 5/5/5, no duplicates. Analyze now lists a tracked name (the campaign's brand and competitors, `ownBrandFor().competitors`) that the answer writes but detection missed, as the board counts it (`analyze-view.test`).
- **Shown now (asked for after the audit, 22 Nov 2026):** Perplexity's "✓ Trusted" shield on each site in "Every site it read" (`domainsView` carries `trusted`); Gemini place cards' photo, phone, address, website, Maps link, hours, description and up to three dated review quotes (`geminiChannel.channelPlaceDetails`, which reads the stream's exact protobuf strings via `protoStrings`; stored as `image`, `reviewQuotes`, …; drawn in "Places on the map"); "First words after N s" in the header chips from ChatGPT's `ttfvtMs`; ChatGPT answer cards with no price, seller or offers titled "Picks in the answer" (`atCardsArePicks`); a run's totals count what it asked (`campaign-board` passes `asked` from the shown run's `promptIds × engines` to `campaignView`, the plan "Retry missing" reads) (`gemini-places`, `campaign-view` tests). Not done, by the owner's choice: ChatGPT's source thumbnails.
- **Known, not fixed:** "Capital One"/"Wells Fargo" stay "Capital"/"Wells" when nothing but the name itself vouches for the second word; ChatGPT "answer cards" for companies are listed under "Products"; ChatGPT source thumbnails are not stored (owner chose not to add them).

## Architecture in one screen

| File | Role |
|---|---|
| `src/content-main.js` | **MAIN-world interceptor.** Patches `fetch`, XHR and `WebSocket` before page JS runs, tees engine responses and posts the raw text out without parsing it. It also posts `engine-submit` when the engine's own "answer this prompt" request leaves the page (`SUBMIT_RE` per engine; for Grok, the WS `conversation.item.create`; for Perplexity, `perplexity_ask`). |
| `src/content-iso.js` | **ISOLATED world.** Relays captures to the background and drives a campaign turn in its tab: waits for the composer, types, then runs the submit loop. Retries are at least `RETRY_GAP_MS` 3000 apart, at most `MAX_SEND_ATTEMPTS` 5, and stop on `engine-submit`. The loop is ticked by the service worker over the `lcfc-clock` port, because Chrome throttles hidden-tab timers. It answers `loader-probe` with its stage, trace, tick gaps and page facts, even when it has no turn. |
| `src/background.js` | **Service worker.** Raw store, adapter dispatch and campaign orchestration. Each engine has one or more *legs*; each leg walks its prompts. A turn is armed with a watchdog (`turnBudgetMs`) plus up to 2×60s extensions while still streaming, and probes the tab before failing (`PROBE_WAIT_MS` 4000). `describeTimeout` turns probe, tab facts and nav log into a reason. Only the turn in flight (`leg.inFlightIdx`) can be completed by a capture, which stops phantom turns. It also holds the diagnostics message API. |
| `src/adapters/{chatgpt,gemini,perplexity,grok}.js` | Raw payload → normalised record (`src/schema.js`). Raw is kept immutably, so **Reprocess all captures** re-derives everything after an adapter fix. |
| `src/lib/geo.js` | Campaign metrics. `selectTracked` keeps **one capture per run × engine × prompt** (most sources, then longest answer, then earliest). Pass `{allCaptures:true}` for diagnostics. |
| `src/lib/retrieval.js` | ChatGPT retrieval labels: the 69-engine registry, `pipelineOf`, `typeLabel`, `supplierOf`, `retrievalMix`, `enginesNamedIn`. |
| `src/lib/errorlog.js`, `diagnosticsSummary.js` | The single diagnostics log and per-run counts. The export is assembled in `ui/panel.js` in batches, because one Chrome message is capped at 64 MiB. |
| `ui/panel.js` / `.css` / `.html` | Analyze · Dashboard · Campaigns · About (Diagnostics). Compare is a page reached from Analyze, not a top-menu tab, since 0.47.0. |
| `src/lib/analyzeView.js`, `siteKind.js` | The popup Analyze screen's content as plain data (searches, brands and what backs them, pages cited and their kind of site, your brand, changes since the previous answer). `ui/panel.js` `renderAnalyzePopup` only draws it. |
| `fonts/` | IBM Plex Sans (variable), Sans Devanagari and Mono, Latin/Latin Extended/Devanagari subsets only, with `OFL.txt`. Loaded by `@font-face` at the top of `panel.css`; never fetched from the web. |

**Campaign setup screen (0.46.0).** `renderCampaignSetup` in `ui/panel.js`, styles under "Campaign setup" in `panel.css`, guarded by `test/campaign-setup.test.mjs`. The owner approved it from a design canvas first.

- A bar pinned at the top holds Delete, **Save draft** and **Save & start tracking** (lock), plus the five required items (`SETUP_REQUIRED`: campaign name, brand name, website, an AI engine, an active prompt). Pressing Save & start tracking with gaps turns each missing item red in the bar, on its box, and in an error summary. Competitors are recommended, never required.
- Cards: details (name, brand, website, engines), prompts (Upload a file / Add manually, then the existing table), competitors (an add form and compact chips, so adding competitors never pushes the engine picker down).
- Two columns when the setup is at least 880px wide, using a container query on `.cs`, not the window width. The popup and narrow tabs get one column with the required things first.
- Unsaved typing survives re-renders through `setupDraft`. Every prompt add, filter click and search keystroke rebuilds the tab, and that used to wipe it.
- 0.46.0 also fixed sticky positioning in full-tab mode. `body` was a scroll container that never scrolls, so the header and Analyze's context bar scrolled away. It is now `overflow-x: clip`.

**UI redesign, release by release (from 0.47.0).** The owner designed and approved a full redesign on a design canvas (popup and full-tab Analyze, Dashboard, Campaigns, About, Excel/PDF exports) and asked for it to be built "release by release". Each release is its own version, tested and zipped:

1. **0.47.0 (done):** IBM Plex bundled and the type scale tidied (sizes 11/12/13/14/16, weights 400/500/600); the popup Analyze rebuilt (`renderAnalyzePopup`; tests `analyze-view`, `analyze-popup`); Compare out of the top menu, opened from an answer instead.
2. **0.48.0 (done):** full-tab Analyze rebuilt (`renderAnalyzeTab`; test `analyze-tab`): the analysis on the left, the answer as the engine showed it pinned on the right (`atRenderAnswer`, from `buildExportModel(rec).bodyHtml`, brands marked, citations as site chips), adapting to the kind of answer. Engine tabs and "Compare N engines" when one prompt has answers from several engines (`src/lib/compareView.js`; test `compare-view`). The old cards are still built, by `renderAnalyzeLegacy` into a detached div, and the Details tabs take them by id, so their behaviour didn't have to be rewritten.
3. **0.49.0 (done):** the Dashboard (tab and popup) rebuilt as a search-first prompt history (`renderDashboardImpl`; `src/lib/historyView.js` works it out, test `history-view`; browser test `dashboard`). One row per prompt (`historyRows`: `asked` = times on the engine asked most, so a 4-engine run counts once), periods, engines, kinds of answer including "task", the week chart, the searches the engines ran, select → side by side / add to a campaign / export / remove with Undo. Searching answers goes through the background (`search-answers`, `src/lib/answerSearch.js`) because the panel holds light rows only. A campaign's results (the old Dashboard's campaign section, unchanged) now render in Campaigns under the campaign (`renderCampaignResults`) until release 4 redesigns them.
4. **0.50.0 (done):** a campaign's results as one board (`renderCampaignBoard`), and a brand's page against yours (`renderCampaignBrandDetail`, opened from the brand table; it replaces the board until "←"). Both are worked out in the background (`campaign-board`, `campaign-brand-detail`) by `src/lib/campaignBoard.js` (test `campaign-board`), because positions need the answer text. Scope: run (latest with answers by default, compared with the run before; or all runs), engine (`engineFilter` also narrows the engine columns), tags (`promptsInScope` narrows the prompt grid to match the numbers), and "viewing as" any tracked brand. Sections: focus tabs (mentions, citations, product cards, images, map listings; tiles name the viewed brand, never "you"), by kind of answer, product cards and destinations, brands (remove/restore, inferred competitors stated in a banner and never saved silently), as a source, by engine, data collected, across runs, engine heatmap, topics, what each brand is recommended for (`src/lib/aspects.js`, moved out of panel.js), kinds of sites, sites that cite rivals but not you, searches, prompt grid (cells open the answer), sources (the old table and its drill-downs, `renderCampaignSources`). Browser tests: `campaign-board-ui` (new) and `campaign-drilldown` (moved onto the board; its "four headline numbers" rule became the focus tabs, and the test says why).
5. **0.51.0 (done):** About as five pages (`renderAbout` and the `renderAbout*` functions; rules in `src/lib/aboutView.js`, test `about-view`; browser test `about`): Overview, Metric glossary (search + group chips over `glossaryEntries()`, the term beside the list in the tab, a page of its own in the popup), Settings (steppers, a switch, "Unsaved changes" / Undo / Save, the storage meter), Data & tools, Diagnostics (the version check from `checkBuildMatch`, the report and campaign zip, the activity log with per-kind chips). The tab has a side menu (`#abNav`) with the version status under it; the popup opens on a home screen with "Get started": a real capture, a real answer seen in Analyze (`cito-analyzed-real` in localStorage, set only when Analyze is the active tab and the answer isn't the sample) and a campaign. The form controls kept their ids (`setRetention`, `demoToggle`, `diagExportBtn`, …), which other tests use. `withBusy` no longer overwrites a label the action itself changed.
6. Exports, in two parts:
   - **6a, 0.52.0 (done):** the export dialog (`openExportDialog` in panel.js, opened by the board's `#cbExport`) and a real .xlsx. `src/lib/xlsxWrite.js` is a dependency-free OOXML writer: shared strings, styles, formulas written with their cached value, charts (bar, column, line, pie, doughnut), Excel tables, defined names, dropdowns, conditional formats, print setup; it zips with `makeZip`. `src/lib/campaignXlsx.js` builds the campaign on it: `campaignFacts` turns records into eight raw tables (`RAW`), the `Q` class writes each COUNTIFS/SUMIFS/AVERAGEIFS and computes its value from the same rows, so the file shows correct numbers before a spreadsheet recalculates. Overview's run and engine pickers write their criteria to hidden cells (`RunCrit`, `EngCrit`, `PrevCrit`) that every summary formula reads, which also works in Google Sheets. One run drops Trends and Run over run; a table left out drops the sheets that need it. `campaignCsvFiles` writes the same tables as CSV (text starting = + - @ gets a leading `'`), `campaignExportCounts` the dialog's row counts. The background (`geo-export`) returns the parts as text and the panel zips them, so nothing binary crosses the message channel. Tests: `campaign-xlsx` (numbers, every name and sheet a formula uses exists, every formula has a cached value, well-formed XML, CSV quoting) and the browser test `export-dialog` (counts, choices, both downloads opened, popup layout). Checked by hand too: LibreOffice recalculating a synthetic workbook gave the same value as every cached one. The old SpreadsheetML campaign workbook (`campaignWorkbook.js`, `geo-export-workbook`) is gone; the Dashboard's own .xls export is untouched.
   - **6b, 0.53.0 (done):** the designed PDF reports. `ui/report.html` + `report.js` + `report.css` lay out A4 pages from the canvas and call `window.print()` (with `print=1`); Chrome's "Save as PDF" writes the file, so the text is real and no PDF library ships. `?kind=campaign&profileId&runId&sections&engines` is a campaign's run, from the export dialog's third format (pick the run and the pages); its numbers come from `src/lib/campaignReport.js` (on the board and the workbook's raw tables; background `campaign-report`). `?kind=answer&captureId` is one answer, from Analyze's "Save as PDF" (`openAnswerReport`; the bulk "Save as PDF" in the Dashboard still uses `export.html`); `src/lib/answerReport.js` composes Analyze's views (background `answer-report-data` sends the record, the previous answer and the campaigns). Pages are fixed A4 boxes; `paginate()` moves a long table's last rows (or an answer's last paragraphs, `[data-splitbox]`) onto a "(continued)" page, and folds a moved block back into its continuation so a table never appears twice on a page. The answer report is one flow, so overflow shares a page with the answer. Every captured string goes through `esc()` (the markup is built as strings). The @font-face rules moved from panel.css to `ui/fonts.css`, which the panel and the report both link. Tests: `pdf-report` (unit: every number on a synthetic campaign, worked out by hand) and `pdf-report-ui` (browser: the dialog's PDF option, the report tab and its print call, a 40-prompt campaign whose prompt table carries over, every page fitting A4, page numbers, Chrome's own PDF having one page per report page, Analyze's Save as PDF, no network).
7. **Canvas fidelity.** Reported after 6b: "the new layout has not completily and properly been implemented at all." An audit against the boards (render them from the published artifact `E9ZfebbsGUxed1DLxLhqLL`, `project/*.dc.html`) found the Dashboard and About match, and three screens didn't:
   - **0.54.0 (done):** full-tab Analyze, one answer (`atRenderSingle` and the `at*` helpers after `KIND_GROUPS_UI`; styles under "Full-tab Analyze, one answer (0.54.0)" in panel.css). Order: lead line, `#at-glance` (brands named with rank, ×count and a backing dot; pages cited, click to light the citation; searches with lane tags), the memory box (memory answers only; they skip "What backs each brand"), the "your brand" strip, products (`.at-prod-table` rows + `.at-buy`), places, images (`.at-img-card`: who supplied it, kind, where a click leads; no network images), parts (info answers), `#at-backing` (verdict per brand, backer chips coloured by site kind, `.at-todo`), Since/Kinds, `#at-built`, `#at-details` (`.at-seg` switch: tech tiles, grounding, parts, then every page read as the full `#card-sources` card with its index/kind chips and filters, then the earlier layout's other cards when present: search details, brand & page matrix, reasoning, entities — keep them; dropping them lost the Labrador/external labels, caught by `source-pipeline-ui`). The answer panel adds the engine's own line above the answer (`.at-ans-step`; only what the capture holds, no invented "thought for" times) and Perplexity's source cards. The page gutter is the canvas's 20px (`.app-wrapper`), and the answer column 400–590px. Near the page end the pinned answer shrinks (`--at-end-cut`, set in `atCompactOnScroll`) rather than sliding under the header. Tests: `analyze-tab`, `analyze-layout`.
   - **0.55.0 (done):** Campaigns. A locked campaign opens on `renderCampaignHead` (`#cpHead`): a slim switcher line, the name and a counts line, Edit setup / Export… (`#cbExport`, wired once the board loads) / Run again, the run controls (`.cp-live` buttons shown by `.live`/`.paused`, which `renderLoaderStatus` sets), `#loaderStatus`, and `#cpFilters`, which `renderCampaignBoard` fills with the run, engine, brand and tag filters and the scope line. The summary and run cards are gone; run history (`renderRunHistory`) is under "Data collected". Delete is in the header while Edit setup is open. The board's section links go to the app bar's `#headerPage` in the tab (`setHeaderPage`, cleared on every tab switch; the Dashboard puts its note there) and under the filters in the popup. A competitor's page (`renderCampaignBrandDetail`) hides the header and draws `brandDetail()` as the canvas does: KPI strip, one head-to-head stack, a dot track per engine, mirrored kind bars, diverging per-site bars with verdict pills, and verdict cells with a score and filters (`cbVsFilter`). Setup's "What this campaign should measure" saves `profile.measure` (`makeProfile` keeps it; null for older campaigns = every view); the board offers only those views. An unlocked campaign's setup bar carries a breadcrumb and the switcher instead of a chooser card. The top bar is one row in both modes (`.header-brand` is `display: contents`; text-only tabs; the popup's Theme and Full tab are icon buttons). Tests: `campaign-board-ui`, `campaign-drilldown`, `campaign-setup`, `geo`, `app-header` (new).
   - **0.56.0 (done):** the rest. Analyze's full tab puts "Find a captured prompt" and Newer/Older in the bar (`atHeaderTools`, kept in `atHeaderNodes` so `showTab` can restore it; `renderAnalyze` clears it for every other state). The search reads `ALL_RECORDS` (campaign captures too), newest first, 8 at most; paging steps through `RECORDS`, as the popup does. `brandDetail()` adds Mentions in the canvas's order. Light/Dark moved to About → Settings (`#setTheme`, `applyTheme`; applies at once, outside Save/Undo; a `storage` listener keeps the popup and the tab in step); the bar's theme button is gone. Runner checks: new browser test `campaign-run-ui` clicks Start run → confirm → sign-in check → Run anyway, then Pause, Resume and Stop against the real service worker (engine pages stubbed) and reads its state after each. It found two things, both fixed: a header rebuilt mid-run showed "Run again" until the next status reply (`cpLive` now carries the last state), and run history wasn't shown for a campaign with runs but no answers, nor refreshed when a run ended. The background, content scripts and adapters are unchanged since 0.53.0.

- The popup's details sheet says what the capture can't: a product card names its stores but not each store's price, and Gemini doesn't publish its searches. Keep it that way; don't fill gaps.
- Engine comparison: a campaign answer is compared within its own run (same campaign, prompt and run); an ad-hoc answer with each engine's latest ad-hoc answer to the same prompt (`answersToPrompt`). The "All N answers to this prompt" link still opens the run-by-run Compare panel.
- The Dashboard's kind-of-answer colours (`--ak-*`) are the reference categorical hues ordered so neighbours in the stacked bar pass the validator; "task" is a deliberate neutral grey. Each kind also has its glyph and label.
- Don't write `scrollTop` unless it changed. A write, even of the same value, cancels a smooth scroll in Chrome 153, and the Campaigns tab's 1.5s status poll restores the scroll after every tick: board section links stopped short until 0.52.0. `withScrollPreserved`, `refreshFromBroadcast` and `renderCampaignResults` compare first; `campaign-board-ui` counts the writes on an idle Campaigns tab. CI installs the latest Playwright and so the latest Chrome; this machine's is older (141), so a CI-only browser failure is worth reproducing on the CI version (Chrome for Testing downloads from storage.googleapis.com).
- The popup's frame (`body.popup .app-wrapper`) is `overflow: clip`, not `hidden`: a hidden box is still a scroll container, and `scrollIntoView()` inside the popup (section links, a run's "View results") scrolled it — absolutely positioned screen-reader labels deep in the content gave it thousands of pixels to scroll — so the header covered the content and the footer floated mid-popup. Keep it `clip`.
- `.app-wrapper` has its own layer (`position: relative; z-index: 1`) so the logo watermark (`body::before`) stays behind the cards; the watermark is inverted in dark mode because the icon sits on an opaque white square.
- `sanitizeText()` drops the rest of a line after a complete ChatGPT cite marker (U+E200…U+E201); `answerSearch.js` strips whole sequences first. A separate fix for `sanitizeText` itself was suggested as its own task (it affects `extractBrandModels`).
- Panels must not keep a transform. `.panel.active`'s fade-in used `forwards`, which held `translateY(0)`; any transform makes the panel the containing block for `position: fixed` descendants and turns fixed backgrounds into scrolling ones. The popup's details sheet opened half below the footer, and the full tab's header strip (`.at-hero::before/::after`, painted with `--page-backdrop`, two layers because html and body each paint it) couldn't match the page. Both are tested (`analyze-popup`, `analyze-tab`).
- Brand marks in the answer use a `/u` regex. `escapeRegExp()` escapes "-", which is a syntax error under `/u`; a place called "X - Y" crashed the page until `atMarkBrands` got its own escape.
- "Your brand" in an ad-hoc answer comes from the campaigns (`ownBrandFor`): the capture's own campaign, a brand tagged as yours, a tracked brand the answer names, or the only campaign.

**Themes, and no advice (0.59.0).** The owner approved a second design canvas (published artifact `9QPExmJUToe3mqzNNbPtua`, boards in `project/*.dc.html`) and asked for it to be built, with "the option to choose from the theme of 46 and the current one under the setting", and for the tool to stop telling people what to do ("we are not spoonfeeding here").

- **Two looks × light/dark.** `<html data-style="studio|classic" data-theme="light|dark">`. `ui/theme-boot.js` (a plain script in the head, not inline: the extension CSP refuses inline script) sets both from localStorage `cito-style` / `cito-theme` before the body exists; `applyStyle` / `applyTheme` in panel.js keep the Settings radios (`#setStyle`, `#setTheme`) and the other open view in step through the `storage` event.
- **Classic is the 0.58.0 tokens, untouched** (the `:root` and `[data-theme="dark"]` blocks at the top of panel.css), except the blue accent, one step darker (`#0062cc`) so links and white-on-blue buttons pass 4.5:1. **Studio** overrides the same tokens (`:root[data-style="studio"]`, and `…[data-theme="dark"]`), so anything built on tokens follows it. Studio drops the glass (`--glass-blur: none`), the colour-blob backdrop and the logo watermark.
- **Tokens added for the rebuilt screens** (same block): radii `--r-card/tile/ctl/hero`; `--tile-bg`, `--line-soft`, `--tone-neutral-*`; one meaning per colour: `--you` (indigo in Studio), `--cited-fill/-on` (dark grey in Studio, green in Classic), `--read-*`, `--none-fill`, `--first-*` (gold), `--rank-*`, `--heat-0..4` (+`-on`), `--eng-*` per engine (never reused), `--ad-*`, and `--tint-{shopping,local,images,info,memory,lens,dashboard,campaign}` with `-ink` and `-line`. Every `-on`/`-ink` pair was checked at 4.5:1 or more in all four looks; `theme-style.test.mjs` re-checks text, links and the tint inks.
- **Geist** (Studio) and IBM Plex (Classic) both ship in `fonts/` (`Geist-var.woff2`, `GeistMono-var.woff2`, `Geist-OFL.txt`; from npm `geist` 1.8.1). Studio turns on Geist's `ss05` (serifed I), `ss03` (tailed l) and `tnum` (tabular digits), which keep the three reasons Plex was picked in 0.47.0; Geist has the rupee sign; Hindi falls through to the bundled Plex Devanagari.
- **No advice.** Removed: Analyze's "what matters most" lead, the backing lead's "tend to keep their place / can drop out", `atBackingAdvice` and its "What to do" line, "the pages to get onto" (popup and tab), "track them over time", "the prize"; the campaign board's `KIND_ORDER` levers and "The lever that matters here" (replaced by `byKind[].sources`, the kinds of site each kind of answer cited, drawn by `cbSourceMix`), "where to get listed or reviewed", the `gapLine` / `kindsLine` advice clauses, "add prompts like…"; every glossary `howToUse` and its "💡 How to Use" / "How to use it" slots; the PDF report's "Where to act next" (the page is `method` now; an old `sections=actions` link still gets it). The grounding check no longer prints its "High Hallucination Gap" verdict (it only compares sentences with snippets). Rule from now on: **show what the engines did and how it is counted; never what the user should do about it.** Facts the advice was drawn from stay ("Cited without naming X: …").
- The OS `prefers-color-scheme` block in panel.css now follows the picked theme (`:root[data-theme="dark"]`, nested), and the chips it coloured use the semantic tokens.
- `test/tools/screens.mjs` (not a test; not in CI) renders every screen in any look with synthetic captures and a seeded campaign, for comparing with the canvas: `node test/tools/screens.mjs --out DIR --styles studio,classic --themes light,dark [--only analyze-tab,...]`.

**Switches and sturdier capture (0.84.0).** The owner (29 Oct): the model download must be in Ask or new users never find it; models must go with the extension; installing and removing a model should be a switch; everyday capture "is getting broken with each update" on all four engines, and stays broken after a refresh.
- **Switches.** `ui/modelSwitches.js` (`mountModelSwitches`) draws one switch per model (`#swAskModel`, `#swLaya`), in Ask (`#askModels`, open while nothing is ready) and at the top of Settings → Built-in AI (the rest is under More options). On sends `ai-download` / `laya-download`; off sends `ai-cancel-download` while downloading (`aiService.cancelDownload`: reset the offscreen page, then delete the files) or `ai-remove` / `laya-remove` after a confirm. The app bar's `#modelDl` chip shows download progress.
- **Uninstall.** Nothing to build: Chrome deletes an extension's IndexedDB, Cache Storage and storage with it. The switches say so.
- **Capture.** Updating over an old profile isn't the cause (`test/upgrade-capture.test.mjs` installs an older release, captures, updates in place, captures again). The engines' own traffic changes. So:
  - every engine has a page copy (`content-iso.js`: ChatGPT's and Gemini's readers, Perplexity's and Grok's harvesters), started by the person's own send (Enter or the send button) as well as the engine's request, in one shape (`src/adapters/pageCopy.js`, `cito-page-copy`);
  - a page copy defers only to an answer the worker *stored* (`capture-stored-since`), never to forwarded traffic, which after a format change still flows but can't be read;
  - the small-RPC filter for Gemini lets a page copy through;
  - `user-asked` is noted in capture health; `missedAnswers` (`captureHealth.js`) lists a question with nothing stored after 90 s, and Analyze's `#missedBanner` offers Refresh the tab, Copy capture report and dismiss.
- **Clicks and scroll.** `jumpBehavior()` (smooth unless Motion is off or reduced motion) for every `scrollIntoView`; `syncOverflowEdges` fades for sideways rows; pointer cursors, `:active` feedback and 24px targets in `panel.css`.
- **Tests.** `capture-format-change` (an unknown answer address on each engine's page; fails on 0.83.0 for Gemini, Perplexity, Grok and the notice), `upgrade-capture` (CI checks out full history for it), and `ask-ui`, `laya-ui`, `builtin-ai`, `app-header`, `about` and `capture-health` updated.

**Laya, for the labels (0.83.0).** The owner chose (26 Oct) Laya to replace the language model for **labels only**. Ask keeps the language model, or the hand-off.
- **The model.** `duration465/laya-onnx`, folder `multilingual/`: an unofficial ONNX export of `convaiinnovations/laya`'s multilingual checkpoint, which is mmBERT-base (22 layers, 256k vocabulary) with a decision head, under Apache-2.0.
  - Files: `laya.onnx` plus `laya.onnx.data` (fp32, 1.2 GB), `laya_config.json`, `tokenizer/`.
  - Inputs and outputs: `input_ids`, `attention_mask`, `marker_pos`, `marker_mask`, `qtype` → `logits`, `act_probs`.
  - It ships **uncalibrated** (temperature 1).
- **`src/lib/laya.js`** (pure; unit test `laya`).
  - `renderOptions` and `buildSequence` are ported line for line from the reference `rl_common.py`, and `answerOf` follows `rl_agent_api.system_one`.
  - Parity: `test/tools/laya-fixtures.py` runs the Python (copied verbatim) over a tiny WordLevel tokenizer and records every string's ids. The test runs the JS on the same ids, and all 12 cases match exactly.
  - What it asks, all as choice questions over the same label sets the AI check uses (`aiValidate.js`):
    - per answer: intent, funnel, audience and market scope;
    - per brand (the first 10 by position): type and stance.
  - It keeps a label only at p ≥ `MIN_P` (0.55) and confidence ≥ `MIN_CONFIDENCE` (0.3). The rest go in `checks.unsure`. These thresholds are guesses until measured on the owner's data.
  - The output has `aiCheckRecord`'s shape with `source: "laya"`, so `applyAi`, Analyze and the board need no change.
  - A stance's quote is the answer's own text where the rules found the brand: `spanIn` finds the passage again, allowing for folded spacing. Laya never writes words.
- **Engine** (`src/lib/layaEngine.js`, in the offscreen page).
  - It runs on ONNX Runtime's own API, `src/vendor/transformers/ort.webgpu.min.mjs` (the same onnxruntime-web build as Transformers.js, loading the same asyncify `.wasm`; added to `vendor-transformers.mjs` and VENDOR.json), with Transformers.js's `PreTrainedTokenizer` built from the downloaded `tokenizer.json`.
  - The five files are fetched once into Cache Storage `laya-cache`. It uses WebGPU when there is an adapter, else the processor with threads, runs batches of 4, and unloads after 2 minutes idle.
  - The offscreen ops are `laya-load`, `laya-check` (the whole check runs there, where the tokenizer is), `laya-status`, `laya-unload`, `laya-cached` and `laya-remove`.
- **Service** (`src/aiService.js`).
  - `labeller()` returns Laya once it's downloaded, unless "Label answers with" is set to the AI model; otherwise the language model, as before. Ask uses `engine()`, unchanged.
  - The cache id is `laya-v<LAYA_VERSION>:<repo>@<rev>/<sub>`. `state.laya.msPerAnswer` is a running average shown in Settings.
  - The worker messages are `laya-download`, `laya-remove`, `ai-set-labeller`, and `laya-test-model` (local addresses only, for tests).
- **Settings:** the "Fast labels: Laya" card and "Label answers with". **Analyze:** the AI check's chip says "Laya".
- **Smaller weights.** `training/laya-quantize.py` makes an int8 copy: ONNX Runtime `quantize_dynamic` on the MatMul weights, per channel, re-saved as `laya.onnx` + `laya.onnx.data`. `--check` compares it with fp32 on random sequences, and `--upload` publishes it. Then set `LAYA_DEFAULT` in `src/aiService.js`.
- **Not done here.** The container can't download from Hugging Face, so the real model has never run in this project:
  - speed, memory and accuracy are measured on the owner's machine (Settings shows seconds per answer);
  - `LAYA_DEFAULT.rev` is `main` and should be pinned to a commit once checked;
  - the thresholds should be set from real answers.

  The tests use `test/fixtures/laya-tiny`, a stand-in with the same files, inputs and outputs.
- **Tests:** unit `laya`; browser `laya-ui`. The browser test covers download through Settings, a capture labelled by Laya with the language model never downloaded, the unsure label left out, quotes from the answer, no fetches while labelling, the cache on a second answer, the Analyze chip, the labeller choice, and Remove.

**Sharing campaigns and accounts (0.82.0).** Asked: "profiles and login … transfer a campaign to another person who can then run it on their own system". The owner chose Vercel + Supabase.
- **The bundle** (`src/lib/campaignBundle.js`, unit test `campaign-bundle`).
  - What goes in: the campaign's setup, prompts with tags, runs, answers (derived records) and, by default, the raw captures behind them, as versioned JSON (`format: "citoskeleton-campaign"`, `version: 1`), gzipped into a `.cito` file of at most 25 MB.
  - On import every id is new: the campaign, prompts, runs and captures. `geo` links and `mergedFrom` are remapped, and project `runId`s dropped. So importing twice, or back into the computer it came from, never overwrites anything.
  - A same-named campaign gets " (shared)". `profile.importedFrom` records the source.
  - A run still going is sent as stopped.
  - The worker messages are `campaign-bundle-export` (returns base64) and `campaign-bundle-import` (takes base64). `exportCampaignFile` reads raw rows one by one, by key, because the raw store can be large.
- **UI.**
  - Campaigns → ⋯ → **Share campaign…** (`openShareDialog`): "Download file (.cito)", with an "Include the raw captures" box, and "By code".
  - **Import…** (`#cpImport`, beside "+ New campaign", and `#cpImportFirst` on the empty state) opens `openImportDialog`, with a file and "Open a code".
  - About → **Account** (`renderAccount`): sign in, the name on shares, "Campaigns you've shared" with Stop sharing.
- **Accounts** (`src/lib/cloud.js`, unit test `cloud`).
  - Supabase Auth email OTP: `/auth/v1/otp`, then `/auth/v1/verify` with the 6-digit code. There is no password. Refresh happens one minute before expiry; a refused refresh signs out.
  - The session is kept in `chrome.storage.local` `citoCloudSession`.
  - `src/lib/cloudConfig.js` is **empty**. While it is, `cloudReady()` is false: every cloud message answers `{off:true}`, the dialogs and Account say "Accounts aren't switched on yet", and nothing is sent. No host permission was added: Supabase and our functions answer with CORS.
  - The 0.81 email (`citoSignup`) is sent by `syncSignup()` on `signup-saved`, at startup and on install/update. What was sent and its unsubscribe token sit in `citoSignupSent`, so Remove can unsubscribe after the address is cleared.
- **Server** (`server/`, Vercel functions, Node 20, no npm dependencies, unit test `server-api` with Supabase, DNS and the clock stubbed through `server/lib/deps.js`).
  - `api/subscribe`: the email check, an MX lookup (a slow lookup lets the address through), then an upsert; it returns a token. `api/unsubscribe` needs the email and that token. `api/profile` sets the display name.
  - `api/share`: a 10-character code (no I, O, 0 or 1), a signed Storage upload address (the file goes straight to Supabase Storage, because a Vercel function body is capped at 4.5 MB), then `?done=1` checks the file is there. GET by code needs a sign-in and returns a 10-minute download address. The owner can list and DELETE.
  - Limits: 50 live shares each, 90 days per share.
  - CORS answers only `chrome-extension://` (and Firefox/Safari) origins, narrowed by `EXTENSION_IDS`.
  - `server/lib/emailCheck.js` is a copy of `src/lib/emailCheck.js`; `server-api` fails if they differ.
  - `server/supabase/schema.sql`: `subscribers`, `profiles`, `shared_campaigns`, all with RLS on and no anon policy except a person's own profile. Storage bucket `shares` is private, 25 MB.
  - `server/README.md` has the owner's setup steps: the Supabase project and email template with `{{ .Token }}`, a Vercel project with root `server`, the env vars, then filling in `cloudConfig.js`.
- **Not done here:** nothing is deployed. The functions were never run against a real Supabase (the container can't reach one); the REST and Storage shapes follow Supabase's documented API and should be checked on the first deploy. CI parses `server/` as ES modules too.
- Tests: unit `campaign-bundle`, `cloud`, `server-api`; browser `campaign-share-ui` (export in one profile, import in a fresh one: the same board numbers, the raw captures, a run starts; Account says it's off; no network requests).

**Welcome guide and email (0.81.0).** Asked:
- a full-screen first-run guide in pictures, not text;
- an email for update news, collected once, skippable without pushing;
- properly validated, temp mail flagged "in a very Gen Z style way";
- a clear statement that it's only used for updates and offers and never shared;
- and the guide must stop popping up.

What was built:
- **`ui/welcome.html`, `welcome.js`, `welcome.css`.**
  - Five steps, each a hand-drawn SVG (it follows light and dark), then the email step.
  - Keys: arrows, and dots to jump.
  - It writes `citoSignup` (`{email, consent, sent: false, source}`, or `{skipped}`) and `citoWelcomeDone` to `chrome.storage.local`.
  - Skip says once what you miss, then takes the answer.
- **`src/lib/emailCheck.js`** (`checkEmail`, `isDisposable`, `suggestDomain`, `EMAIL_MESSAGES`).
  - The address's shape, a bundled list of about 150 disposable-mail domains plus self-describing names (temp-, trash-, burner…), and one-letter slips in the big providers ("gmial.com" → "gmail.com").
  - The checks run on the computer. Whether the domain receives mail is left to the 0.82 server.
- **Opened once** (`openWelcomeOnce`, `citoWelcomeOffered`): on install, on the update that brings it, or by a panel that finds it never offered (`welcome-open-once`). Never in a headless browser (`HeadlessChrome` in the worker's user agent; the worker has no `navigator.webdriver`) unless asked with `evenAutomated`.
- **The panel.** The modal tour (`runTour`, `TOUR_STEPS`, `.tour-*`) is gone. `#replayTour` ("Open the guide") opens the welcome page.
- **About → Settings → Data and capture → Email for updates** (`#setEmail`, `renderEmailSetting`): the same checks, Save and Remove.
- **`signup-saved` and `signup-removed`** are acknowledged by the worker. Sending to a server comes in 0.82.0.
- **Tests:**
  - `email-check` (unit);
  - `tour-once` (browser, rewritten): no modal on the panel's first open; the welcome page opens once and only once; the five steps; the email step refuses junk and burners and offers a typo fix; skip; a real email kept with consent; Settings shows, checks and removes it.
  - `onboarding` checks the guide link instead of `runTour`.

**Campaigns that make sense (0.80.0).** The owner's list after 0.79.0: the ChatGPT data seemed lost after a Gemini-only run, they couldn't see the difference between runs, there was "Continue in…" everywhere, two campaigns couldn't both run, a stopped run couldn't be restarted, there were too many header buttons, campaign answers had no images or maps, they wanted a brand filter, and the guide kept popping up.
- **One view across runs** (`geo.js` `latestAnswers`, background `pickCampaignAnswers`). The newest answer per prompt and engine, whichever run it came from.
  - When the newest answers all come from one run, that run is shown as before, with its deltas.
  - Otherwise the default is the mix (`runId: "latest"`, `mixedRuns`), and the picker offers "Latest answers · every engine".
  - `campaign-board` and `campaign-brand-detail` use it.
- **Run vs run** (`src/lib/runCompare.js` `compareRuns`, worker `campaign-run-compare`, `campaignView.js` `runsSec`, tab `cv-runs`).
  - It compares only the prompt × engine pairs both runs answered.
  - Brands: visibility and average place in each run, with the change.
  - Rows: your place before → after, who was first, brands gained and lost, sorted worse first.
  - Sites cited in each run.
  - It defaults to the newest run against the last earlier run on the same engines.
- **Queue** (`enqueueRun`, `startNextQueued`, `RUN_QUEUE_KEY` in storage; messages `run-queue` and `run-queue-remove`).
  - `geo-run-start` during a run queues the campaign; the running campaign itself is refused.
  - The next one starts 3 s after a run finishes or is stopped, with the sign-in check skipped (it was offered at queue time).
  - The header shows "Queued", with Cancel.
- **Stopped run.** `geo-run-missing` returns the run's `status`. A stopped run reads "Continue this run · N left", which is the Retry missing path.
- **Header** (`renderCampaignHead`).
  - Idle: a `.cp-split` with Run and a ▾ `.cp-run-menu` holding `.cp-run-private`.
  - Live: Pause/Resume and Stop.
  - `.cp-more-menu` (⋯): Edit setup, `#cbExport`, Delete.
  - Tests list the visible header buttons with `:not(.cp-menu button)`.
- **Share icon** (`mountShareIcon`, `setShare(tab, {getParts, file})`, `#appShare` in `.header-actions`). `handoffButton({icon: true})` draws it.
  - Analyze, Campaigns and the Dashboard (`dashboardParts`) register what they would share; the icon is hidden on other tabs.
  - `#atHandoff` and `#cpHandoff` are gone; Ask keeps `#askHandoff`.
- **Signed-out cards** (`chatgptSource.js`).
  - Generative-UI `Entity` components: `category` product goes to products; local_business or business goes to places (location from `extraParams.location`, `directions_url`).
  - `AsyncImage` `state.images` go to images (thumbnail plus source page).
  - The page copy adds the answer's `img`s as an AsyncImage.
  - Stored signed-out captures are read again once (`lcfcRepaired0800`).
- **The guide once** (`markTourSeen`, `tourSeen`). It's marked seen when it opens, kept in `chrome.storage.local` too, and re-checked after the sample data loads. This also fixes the CI failure in `display-settings` on dd883d9, where the tour opened over the page.
- **Tests:**
  - `run-compare` (unit);
  - `campaign-combined-ui` (browser): three seeded runs; the latest view, Run vs run, and the queue starting the second campaign when the first is stopped;
  - `tour-once` (browser: fails on 0.79.0);
  - `chatgpt-signed-out` (cards);
  - `campaign-board-ui`, `campaign-run-ui`, `campaign-view-ui`, `campaign-edit-ui`, `campaign-setup` and `handoff-ui` adjusted to the new header, share icon and tab.

**ChatGPT fast and reliable (0.79.0).** The owner, on 0.78.1: ChatGPT and Gemini run together, ChatGPT fails far more often, its answer shows but is recorded 1–2 minutes later, and the run time is "fake and broken". What was wrong, and what changed:
- **Hand-off at the end line** (`src/content-main.js` `drain`, `CHATGPT_END_RE`, `KEEPALIVE_LINE_RE`). A ChatGPT stream was handed over only when it closed, or after 30 s (3 s signed out) without data, and every chunk restarted that clock, keep-alive lines included: a stream that stays open and pings was never handed over until it closed. Now the copy goes out the moment the stream's own end line arrives (`data: [DONE]`, `message_stream_complete`, signed out `{"version":N,"type":"end"}`, which every one of the owner's 166 finished signed-out captures carries), keep-alive lines don't count as data, and the quiet fallback is 4 s signed in. Each copy says how it was handed over (`end`: marker, close, quiet); content-iso passes it on.
- **A quiet copy waits** (`loaderOnCapture`, `QUIET_SETTLE_MS` 6 s, `quietHolds`). A copy handed over on silence may be an answer paused mid-search; the turn waits for the end line or the close, and only then (or at the watchdog) completes with the latest copy. `completeTurn` is the success half of `loaderOnCapture`, split out.
- **Stored size, not raw size** (`storeCapture`). Signed-out answers run to 8.4 MB of mostly page markup; the 8 MB limit was on raw length, so the longest were dropped and their turns timed out with the answer on screen. The limit now applies to the compressed copy; raw text past 64 MB (`RAW_HARD_CAP_BYTES`) is still refused. `enforceRetention` is no longer awaited before the turn completes.
- **Resume after a limit** (`resumeAfterCooldown`). The auto-resume called `loaderAdvanceLeg`, which never existed: the legs were un-paused, never restarted, and the heartbeat then failed the waiting prompt as "watchdog lost". Now the same prompt is asked again; the cooldown end (`rateLimitedUntil`) is saved with the run and the heartbeat also resumes it, since a 30-minute timer doesn't survive the worker sleeping. The page's limit notice is sent with the words after it (content-iso `limitHit`), so "try again in 1 minute" is read; before, every on-page limit waited the default 30 minutes.
- **One ChatGPT tab** (`pacing.js` `TABS_PER_ENGINE`, `tabsForEngine`; the owner's choice). ChatGPT's tabs share one session, so a second tab halved the time to its limit and put two answer streams on one session. Gemini keeps two.
- **Prompt check** (`normPrompt`): entities decoded, Unicode folded, punctuation dropped before comparing, so an echoed prompt with `&#39;` or a curly quote isn't dropped as a late capture.
- **Answer on screen, capture missing** (`armWatchdog`). The probe reports how much answer the page shows (`answerChars`, a count only). At the deadline a held quiet copy completes the turn; a finished answer on screen gets one 15 s grace; if it still fails, the reason says "answer shown on the page, but its capture never arrived".
- **ChatGPT read off the page** (content-iso `chatgptPageCopy`). The owner's 0.78.1 network report (22 Oct, ChatGPT + Gemini) showed no ChatGPT conversation request at all from the page, only `ws.chatgpt.com/p30/ws/user/:id` per prompt, while Gemini's `StreamGenerate` was captured 64 of 64. When a question is asked in the page (a campaign send via `pageFacts.onAsked`, or the user's Enter or send click, read before the page adds the question) and the answer finishes (no stop button, text unchanged 3 s) with no network capture forwarded since (`pageHealth.lastForwardAt`), the answer is read with `domToMarkdown`, its links become cited sources, and it goes to the worker shaped like the signed-out stream with `harvestSource:"dom"`; the adapter marks it `transport:"page-copy"`, `pageCopy:true`. A conversation only opened is never copied. With Debug capture on, `ws.chatgpt.com` frames are kept as probes (content-main), so the next bundle shows the socket's format for a real reader.
- **Signed-out answers keep their lines** (`adaptSource`). `cleanPassage` folds all whitespace and ran over the whole answer, so lists and headings reached brand detection as one line; it now runs line by line. On 40 of the owner's signed-out answers, brands per answer went from 4.05 to 5.67. `REPAIR_KEY_0790` reads stored signed-out captures again once.
- **Signed out, statuses matched whole** (`geo.js` `STILL_WRITING_RE`). The old pattern also matched finished words such as "stream_complete".
- **A sleeping worker** woken by an answer restores the run first (`restoreRunIfAny`, shared with the heartbeat).
- **Private runs resume private** (`resumeWindowId`): new tabs on Resume open in the run's private window, reopened if closed.
- **Honest times** (`pacing.js` `legEta`, `perPromptFromFinishes`, `runTookMs`, `formatDuration`; `loaderStatus`; panel). Time left comes from the spacing between the last finished prompts (`finishTimes`, answered or failed), so failures, cooldowns and capture delays are in it; the old estimate counted successful turns only. The per-tab timer isn't capped at its budget ("2m 10s, past its 1m 30s limit"), a paused engine says when it resumes, the header shows the run's working time (`activeMs`, paused time left out via `setLoaderPaused`), the per-engine average is a real mean, and a run's "took" is its working time (`run.activeMs`, a retry adds its own) with hours and days instead of "2529m".
- **Not done, and why:** cookie and cache clearing every 20 prompts in a private window, which the owner asked for, is left out on purpose: it exists to get round ChatGPT's limit for anonymous users. Signed in, pacing, Retry missing after the cooldown, and the limit detection above are the supported route.
- **Tests:** `chatgpt-page-copy` (browser: a stub ChatGPT page answers with nothing on the network; a campaign turn and a typed question are captured with prompt, markdown and cited links, an opened old conversation isn't; fails on the earlier commit), `chatgpt-stream-end` (browser: a local HTTPS chatgpt.com keeps each stream open with pings; signed in with an end line, signed in without one, signed out, and a 9.7 MB signed-out answer; all four fail on 0.78.1), `limit-resume` (browser: a stub page shows "try again in 1 minute" once, the run resumes by itself and the prompt is answered; fails on 0.78.1), `pacing` (measured pace, run took, durations, one ChatGPT tab), `chatgpt-signed-out` (whole-word statuses, lines kept). `concurrency-live` and `timeout-diagnostics` were adjusted for ChatGPT's single tab.

**Sunban Windows fixes (0.78.1).** The owner sent the diagnostics and five raw exports of a 376-prompt × 2-engine campaign, run signed out on 0.73.1: 752 turns, 651 "answered", 101 missing.
- **What the data showed.**
  - Of 436 ChatGPT raws, 173 (about 40%) were ChatGPT's "Message limit reached — You have reached the anonymous message limit" card, read as an answer of 92 characters with no brands or sources. The stream marks it twice: a `diagnostic` event whose payload has `status: 429` (`source_submission_unavailable`), and a gate `{kind: "rate_limited"}` in the card's html.
  - None of the signed-out ChatGPT captures had a prompt: the page posts a form whose `prompt` field holds it, and the reader only knew JSON bodies.
  - Gemini's 400 captures were clean.
  - The 65 "send control never accepted the prompt" failures can't be placed on an engine: the turn log only keeps the newest 300, and run reasons weren't kept per engine (they are now).
- **Fixes.**
  - **The limit card.** `chatgptSource.js` `limitOfSource` detects it. `adaptSource` then stores no answer text and sets `platformSpecific.gatewayError`, so `usageLimitOf` → the loader pauses that engine (`pauseForLimit`, 30 min) and asks the same prompt again. After `MAX_LIMIT_STREAK` (4) cooldowns in a row with no answer between them, the engine's remaining turns are failed as "usage limit: … still limited after 4 cooldowns" so the run can finish; a success resets the streak.
  - **The prompt.** `promptOfSourceRequest` reads the form's `prompt` field.
  - **Repair.** `repairOnce` re-derives every raw from `/unauth-mweb/conversation/updates` once (`lcfcRepaired0781`), so stored cards become refusals and get their prompts back.
  - **Retry missing.** `geo.js` `missingTurns(run, prompts, records)` gives, per engine, the run's prompts with no answer; a refusal isn't an answer.
    - Starting it: `geo-run-start {retryRunId}` → `geoRunRetry` → `loaderStart(..., {only: {engine: [positions]}})`.
    - The legs: they hold only those prompts plus `leg.geoIdx`, their positions in the full list. `geoIdxOf(leg, i)` replaces every `startOffset + idx`, for attribution and logs, and `geoIdx` is persisted.
    - The run's record: it reuses the same `geoRuns` id with `options.geo.retryBase`, so `syncGeoRun` adds recovered answers to `captured`, takes them off `failed`, prefixes new reasons with "retry " and appends to `run.retries`.
    - The panel: `geo-run-missing` feeds the header's `#cpMissing` note and its `#cpRetryMissing` button, which goes through the same sign-in check as Run.
  - **Diagnostics.** `syncGeoRun` keeps `run.reasonsBy[engine]`. `summarizeRunDiagnostics` counts answers only as `stored`, refusals as `limited`, and gives `byEngine`. Both reports print them.
- **Tests.** `chatgpt-signed-out` (the card, a bare 429, the form prompt, the record), `retry-missing` (unit: missing per engine, a deleted prompt, refusals apart, diagnostics by engine) and `campaign-run-ui` (Retry missing on a stopped run: the note, the run of only those prompts into the same run, counts not doubled). Checked against the owner's raws in the scratchpad (never committed): 173 of 436 limit cards flagged, none left as an answer, every prompt recovered.

**Smoother, tighter, clearer (0.78.0).** The rest of the owner's list from after 0.73.1.
- **Tooltips.**
  - `TOOLTIP_DELAY` is 2500 ms. Tooltips show on hover, and on keyboard focus (`:focus-visible`); Escape hides them.
  - A native `title` is moved to `data-tip` the moment the pointer or focus arrives (`adoptTitle`), so there's one style and never two tooltips. A control with no text keeps the title as its `aria-label`.
  - `ui/defs.js` (`DEFS`, `applyDefs`) gives controls without a tip their definition, by selector. A MutationObserver applies it as things render.
  - A duplicated 351-line block of panel.css (the tooltip and nearby rules, pasted twice) is gone.
- **Brand links.**
  - `.brand-icon` (`#brandIcon`) is a button: `chrome.tabs.create` opens https://www.oshwetank.com/tools/citoskeleton.
  - `.brand-title` (`#brandTitle`) clicks the Dashboard tab. The popup now shows the name, without the version.
- **Dashboard.**
  - In the tab, `.db-toprow` holds the search and `#dbFiltersBtn` (aria-expanded, plus the count of filters away from their defaults). The labelled filter grid is in `#dbFilters`, hidden by default (`dbFiltersOpen`).
  - `.db-recent` shows only while `.db-top` has focus; chips use mousedown preventDefault so the click lands.
  - The three summary cards are one `.db-strip`.
  - The header note "Everything you've captured · stored on this computer" was removed (`switchTab`).
  - The `dashboard` test checks that the history starts under 320 px down at 1440×900, and that Filters opens.
- **Settings.**
  - `details.ab-group` sections:
    - Display: closed by default; Theme, Appearance, Motion, `#setDisplay`.
    - Language and detail.
    - Data and capture.
    - Built-in AI.
    - Reading and capture.
  - Whether each is open is kept in `cito-settings-open`. Tests that click Display controls open `#setGroupDisplay` first.
- **Motion.**
  - `cito-motion` → `data-motion` on `<html>`, set in display-boot.js before paint (`CitoDisplay.applyMotion`). It is off whenever the system asks for reduced motion.
  - Off sets `animation` and `transition` to none on everything.
  - On: a page fades in when opened (`.panel-enter`, added by `switchTab` for 500 ms, so re-renders on every keystroke don't replay it), cards and rows rise in, and controls get short colour transitions.
  - Tokens are `--motion-fast/base/slow` and `--motion-ease`.
- **Spacing.** `--space-1…5`, `--card-pad` (14px), `--card-gap` (12px) and `--sec-gap` (16px) are used by `.card`, `.cv-sec` and `.db-card`; compact density redefines them.
- **Ask as a chat** (`ui/askView.js`).
  - Layout: `.ask-chat` fills the height; `#askLog` scrolls; `.ask-form` is sticky at the bottom with an auto-growing textarea.
  - Messages: bubbles carry `.ask-meta` (who, and a time stored as `at`). `mdNodes` renders paragraphs, lists, **bold**, `code` and links as DOM nodes, never HTML.
  - Suggestions only show in the empty chat; `#askClear` reads "New chat".
  - `#askTyping` shows while it works. Its text follows the worker's `ask-step` broadcasts: `ask({onStep})` in assistant.js, passed through aiService, `stepText()` for the words.
- **Raw breakdown.**
  - "Not recognised" (`data-section="other"`) opens by default when it has fields.
  - It notes the empty fields not listed, and fields past the first 1,500 when truncated.
  - Nothing was ever dropped: unknown fields were always kept there with samples. The owner's question is answered in the README.
- **Tests.** `app-header` (the name in the popup, the name → Dashboard, the logo's tab address via chrome.tabs), `dashboard` (height, Filters), `display-settings` (groups, Motion off/on, kept across a reload), `ask-ui` (pinned box, bubbles, working bubble, suggestions only when empty), `analyze-tab` (Not recognised open), `theme-style` (opens Display first).

**Campaigns without the friction (0.77.0).** The owner: adding the competitors a run found meant opening the campaign and unlocking it, and editing was tedious; the setup was long and the competitor box easy to miss; they asked for an Excel template with a primary and a secondary tag.
- **Locked means measured the same way, not frozen.**
  - `geo.js` `needsUnlock(existing, next)` is true only when the brand name or website changes. The worker's `geo-profile-save` refuses that without `unlockOverride` and replies with `needsUnlock`.
  - Anything else is saved, and `profileChanges` appends to `profile.changes[]` (`{at, kind, name?, detail?}`, capped at 300, kept by `makeProfile`). Prompt adds, edits, removals and tag changes are logged too, through `logCampaignChange`.
  - `changeText` gives the words. The board shows them as `#cbChanges`.
- **One-click competitors.** `geo-competitor-add {profileId, name | names}` runs `addCompetitor`: never the own brand, never twice (by `normName`), it undoes a left-out brand, and it is logged.
  - `campaign-board` now returns `suggested` (`autoCompetitorsFrom`, which already skips configured brands), so suggestions stay after one is added.
  - The banner is `#cbSuggest .cb-sugg` (+ Add, ×) plus `#cbAddAll`. Leaderboard rows marked "found in answers" get `.row-add` (`D.addCompetitor` in `ui/campaignView.js`).
  - This replaces "Save these as competitors", which sent a plain `geo-profile-save` and so always failed on a locked campaign.
- **Setup.**
  - `renderCampaignSetup` on a locked campaign is editable (`locked` inside the function). Changes autosave 500 ms later, the status is `#csSaved`, and the brand and site fields stay disabled until `#csBrandChange`.
  - There's no checklist or Save button on a locked campaign. Closing the setup reloads the board if something was saved (`cbNeedsReload`).
  - Competitors (`.cs-card-comps`) sit inside the details card, right after the brand. Engines and measures are chip rows, and explainers moved to `data-tip`.
- **Tags.**
  - `tags[0]` is the primary tag; storage is unchanged.
  - `rowsToPrompts` reads "Primary tag" and "Secondary tag" (and aliases) in any column order, with a Tags column after them, and returns `primary`.
  - `src/lib/promptTemplate.js` builds the .xlsx template (a Prompts sheet with the campaign's tags as a dropdown on column B, and a How to fill it sheet) and the CSV template.
  - The prompt table has Primary tag and Secondary tags columns: × removes one tag, clicking a secondary makes it primary, and `#csTagRole` filters by role.
  - The answers export has Primary tag and Secondary tags columns, at the end so no formula moves.
- **Tests.**
  - `campaign-edit` (unit): unlock rules, the log, add competitor, suggestions, the template round trip through `parseXlsx`, and older files.
  - `campaign-edit-ui` (browser): banner add on a locked campaign with suggestions staying, the change note, leaderboard add, primary and secondary tags, single-tag removal, the role filter, and the downloaded template read back.
  - `campaign-setup` was re-baselined: competitors under the brand, engine chips, a locked setup that autosaves, a brand change that asks first, and the worker refusing a brand change without the unlock.

**Continue in… (0.76.0).** The owner: when the built-in AI can't do something, "take the data from the tool to a specific llm of there choice and in one click not only should it transfet the data but also the prompt, question and request".
- **The pack** (`src/lib/contextPack.js`, pure). `campaignParts(insights)` (from `insights.js`, via background `campaign-insights`: the campaign asked for, else the one run last), `answerParts(record, {ownBrand})` and `askParts({question, answer, steps, results})` return ordered `{title, text}` parts, most important first. `buildPack({engine, task, question, parts})` writes markdown: who the user is, what was measured and the glossary definitions of the measures used, the parts, then the request (a `TASKS` template or the user's question). Each engine has a character budget (`ENGINES`: ChatGPT 40k, Claude and Gemini 60k, Perplexity 14k, Grok 30k); parts are dropped from the end until it fits, the first is cut if it alone is too long, and the pack lists what was left out (`dropped`).
- **The button** (`ui/handoff.js`, `handoffButton`): a menu of the five AIs, Copy for any AI, Download as .md. Placed on each Ask reply (`askParts` with the reply's lookups), Ask's composer (`#askHandoff`) and the AI-off card (`#askOffQ` + `#askOffHandoff`), Analyze's header tools (`#atHandoff`) and the campaign head (`#cpHandoff`). `openPreview` is the editable preview (`#hoEngine`, `#hoTask`, `#hoQuestion`, `#hoText`, `#hoSize`, `#hoAuto`, `#hoSkip`, `#hoSend`); changing engine, task or question rebuilds it unless the text was edited. "Skip this preview" is `localStorage cito-handoff-direct`. `sendTo` asks for the site's permission inside the click (only claude.ai isn't already granted; it's under the `<all_urls>` optional permission).
- **Delivery** (background `handoffOpen`, `src/handoff.js`). The worker refuses without the host permission (`needsPermission`), opens the engine in a new tab and keeps the job in memory by tab id; on load it injects `src/handoff.js` (chrome.scripting), which claims the text by message (`handoff-claim`; never in the URL), waits for the chat box (per-host selectors), fills it (execCommand insertText, then a synthetic paste, then the value setter), presses send or Enter unless "Send it straight away" was unticked, and reports `handoff-result` (stored as `lcfcHandoffLast` in storage.session, logged if it failed).
- **Not captured.** Hand-off tab ids are kept in storage.session (`lcfcHandoffTabs`, survives a worker restart) and `capturePausedFor` drops their messages unless `settings.keepHandoffCaptures` (About → Settings, `#setHandoffKeep`).
- **Not done, on purpose:** a file attachment for packs over the budget (trimming covers it; Download .md is the fallback), and a Dashboard-selection placement.
- Tests: `context-pack` (unit: budgets and trimming, tables, definitions, tasks, no ids) and `handoff-ui` (browser). The engines are stand-in pages served by a local HTTPS server that the test browser resolves the real hostnames to (`--host-resolver-rules`), because tabs the extension opens aren't covered by Playwright's routing. It checks: the text arrives whole and is sent on each engine's kind of box; fill-only; no capture from a hand-off tab while an ordinary tab is captured; the setting; Claude refused without permission; the menu, preview, edited text, Copy, Download; the campaign pack; Ask's question. Chrome's permission prompt can't be answered in a test browser, so the preview's Claude path isn't clicked.

**Ask, trained (0.75.0).** The owner asked to train the AI to "answer the tool data more comprehensively and thoroughly".
- **Tools.** `assistantTools.js` now has 22 tools; 15 of them are built on `insights.js`:
  - `campaign_overview`
  - `prompts_where_absent`, `prompts_behind`, `prompt_detail`
  - `rival_wins`
  - `source_gaps`, `own_site_share`
  - `topic_breakdown`
  - `engine_compare`, `engine_disagreement`
  - `products_named`, `fanout_searches`, `ads_seen`
  - `data_quality`
  - `glossary`

  `campaign` may be omitted: it then means the only campaign, or the one run last. Each campaign and engine is computed once per question (`data._insights`).
- **Knowledge** (`lib/askKnowledge.js`):
  - `WHAT_IT_IS`: what is and isn't captured. No clicks, traffic, rankings or spend.
  - `definitions()`: taken from `glossary.js`, so the wording is the same as the tooltips.
  - `PLAYBOOKS`: 12 kinds of question. Each has keyword routing in en/es/pt/fr/hi/ar, the tools it uses, the steps of a complete answer, and a worked example.
  - `playbooksFor` / `toolsFor` (≤ 8 tools) / `systemFor` (under 4.5k characters, so it fits Chrome's model).
  - `assistant.ask` uses all of these.
- **Number checker.** `checkNumbers(answer, toolResults)` lists numbers in the answer that no tool returned.
  - Matching allows ±0.15 and rounding, and ignores signs (so "down 60" matches −60).
  - It skips integers ≤ 10 and years.
  - Ask returns `unverified`, and `askView` shows "Not in your data — check these numbers".
- **Fine-tuning** (`training/`; see `training/README.md`).
  - `synth.mjs`: made-up campaigns in the real record shape, 10 kinds of business.
  - `phrases.mjs`: questions and answer wording in 6 languages, as drafts.
  - `gen.mjs`: the system prompt and tools the extension itself would give, tool calls run by `runTool`, and answers from the results. An example is dropped if its answer has any number that is not in a tool result. The test set uses another seed and holds out one kind of business.
  - `eval.mjs` scores tools, args, faithful, complete, language and honest.
    - `--oracle` must score 100%; it does, and a lazy model scores low (`test/training-gen`).
    - `--openai` scores any OpenAI-compatible server.
  - `train.py`: LoRA, with loss on the assistant's turns only, then a merge.
  - `export.py`: ONNX, `onnx/model_q4.onnx` (+q4f16), puts the chat template into `tokenizer_config.json`, and can upload.
  - `colab.ipynb`.
  - **Verified end to end on the processor with `--tiny`.** It trained 30 steps (loss fell), exported, and the extension loaded the exported folder and ran a check and Ask with it.
  - **The real Qwen3.5 run needs a GPU and Hugging Face**, neither of which is available here.
- **Settings.** "Your trained model" (`ai-custom-model`) loads `owner/name` from huggingface.co.
- **Tests.**
  - `ask-knowledge`: routing in 6 languages, ≤ 8 tools, the system prompt, the new tools on `test/helpers/campaign-fixture.mjs`, and the number checker.
  - `training-gen`: made up, deterministic, real tool results, no unverified numbers, languages, the holdout, and the scorer.
  - `assistant` (22 tools, routed).
  - `ask-ui` (the unverified-number flag).

**Fast AI engine (0.74.0).** The owner said the built-in AI was "very slow", that the tool was "heavy" once it was downloaded, and that one processor thread with the small model would be "bad for output quality and speed — find a better solution".
- **Two engines behind one surface:** `{messages, maxTokens, schema, tools} → {text, ms}`.
  - `lib/nanoEngine.js` wraps Chrome's Prompt API (Gemini Nano):
    - `responseConstraint` holds replies to a JSON schema;
    - base sessions are kept per system prompt and `clone()`d for each reply;
    - Ask's tools are written into the instructions (`toolText`) in the `<tool_call>{json}</tool_call>` form that `assistant.parseToolCalls` reads.
  - `lib/llmEngine.js` runs Qwen.
- **Choosing the engine** (`lib/aiBench.js`):
  - `chooseEngine({choice, nano, qwen, bench})` picks the engine.
  - "Test this computer" (`ai-benchmark`) checks `BENCH_RECORD`, a made-up Zento/Kovo/Brisa answer, with each available engine and scores it out of 5 (`benchVerdict`). An engine that fails is ruled out.
  - Choices are Automatic, Chrome's, or Downloaded (`ai-set-engine`). `ai-use-nano` asks Chrome to fetch its model.
  - The `ai` store key uses the model id `chrome-nano` or the Qwen repo, and `attach` looks up both.
- **Threads.**
  - The manifest sets `cross_origin_opener_policy: same-origin` and `cross_origin_embedder_policy: credentialless`, so every extension page is cross-origin isolated.
  - `llmEngine.threadCount()` = `min(8, cores − 1)`; it was 1.
  - Verified in Chromium: `crossOriginIsolated === true`, and remote images still load.
  - The Firefox build drops both keys.
  - `pickTier` now suggests Standard on the processor for machines with 8+ cores and 8 GB of memory.
- **One check per piece of the answer** (`aiCheck.checkPrompt`, `PROMPT_VERSION` 2):
  - Facts, entities and missed names come back in one JSON reply. It used to be three prompts per 3,500-character piece; pieces are now 2,500 characters.
  - `replyBudget` caps each reply.
  - `checkSchema` is passed to engines that take a schema.
- **Memory.** `ui/offscreen.js` closes itself after 150 s with no job, because a WebAssembly heap can't shrink. `ensureOffscreen` re-checks `getContexts` and reopens it. Tests shorten the wait with `ai-test-offscreen-idle`.
- **Campaigns come first.**
  - `createAiService({isBusy})` pauses the queue while `loader.running`; the minute heartbeat restarts it.
  - The old Nano brand pass (`enrichCaptureWithAI`) runs only when no engine is set up and no campaign is running.
- **`insights.js`:** a campaign run's findings, using the board's own measures.
  - Per brand and per engine, with the change since the previous run.
  - Prompt rows, `absent`, `behind` and `rivalWins`.
  - Source gaps (sites cited for rivals but never with you) and your own site's share.
  - Topics by primary tag, engine disagreement, product cards, searches, ads and data quality.
  - `refs` for every answer used.

  Ask's tools (0.75) and the hand-off (0.76) are built on it.
- **Lighter panel.**
  - On `capture-updated {captureId}` the panel fetches only that record (`get-record-light`), patches it into `ALL_RECORDS`, and redraws only the tab on screen.
  - A new capture still runs `load()`.
- **Tests.**
  - Unit: `ai-check` (one call per piece, caps, schema), `ai-bench`, `hardware-tier` (many-core processors), `insights`.
  - Browser: `ai-engines`, `panel-refresh`, `builtin-ai` (one call per piece). `ai-engines` covers:
    - isolation and the thread count;
    - the test's verdicts;
    - a stand-in Nano in the worker;
    - choosing an engine by hand;
    - the AI page closing when idle and reopening;
    - the Settings block.
- **Not verified here.** Real Chrome Nano and real Qwen speeds. The headless Chromium here reports Nano as "downloadable" but can't fetch it. "Test this computer" on the owner's machine is the measurement.

**Capture first (0.73.1).** "For some reason the tool is not able to get the data of prompt which i add on my chatgpt … if the basic working of the tool is not there everything else is then a scrap." Nothing appeared at all; loaded unpacked. The engine sites are blocked from the cloud container, so real traffic couldn't be watched; a code audit found these, each now with a test that fails on 0.73.0:
- **The page↔extension marker.** content-main.js puts a random channel id on `<html data-lcfc-ch>`; content-iso.js read it only when the first message arrived, then removed it, and dropped every message without it. A page that rebuilds `<html>` after load (React re-rendering the document) wiped it first, so every capture was dropped unseen. Now content-main restores it whenever it goes (MutationObserver, bounded), content-iso takes it the moment it appears and leaves it, and a message dropped for it is reported (`capture-drop`). The debug flag is cached once seen. Proven by `capture-real-page` case 1: 0 stored on 0.73.0.
- **Retention.** `enforceRetention` pruned `count − cap` prunable records, but only manual captures are prunable, so once campaign records filled the cap every new manual capture was deleted on arrival. Now the cap counts manual captures only and never takes the one just stored (`retentionVictims`, geo.js).
- **ChatGPT matching.** `CHATGPT_RE` also takes `…/conversation/{resume,updates,stream}` (GET too); any other event stream from `/backend-api|backend-anon|unauth-mweb` (not a card panel) is taken as an answer (`transport: "fetch-stream"`) and named in the check; request bodies sent as Blob/bytes are read; a ChatGPT stream left open is handed over after 30 s quiet; `isBackgroundSubscription` (Perplexity GraphQL/keep-alives) no longer applies on ChatGPT, where one ping frame threw the whole stream away. `SUBMIT_RE` keeps the strict pattern.
- **No silent drops.** `lib/captureHealth.js` keeps per engine the last conversation request, the last stored answer, unrecognised streams and drop reasons (`lcfcCaptureHealth` in storage; also logged as `capture:drop:<engine>`). Content-main's `health()` sends method + masked path + content type only. The worker pings each engine tab (`cs-ping`); no answer = script cut off (extension reloaded) → "Refresh the tab". `detectAnswerLang` and `aiSvc.attach` race a 3 s timeout before `db.put("derived")`.
- **About → Diagnostics → Capture check** (`renderCaptureCheck`): a row per engine with a verdict, Refresh buttons, Copy capture report (`healthReport`: addresses, counts, reasons; no prompt or answer text — the test checks).
- **Still unverified on the real sites.** If ChatGPT now answers over a WebSocket, it isn't captured yet (only Perplexity/Grok sockets are); the report lists every same-site socket the capture doesn't read ("live socket not read"), so the owner's report will show it. Ask the owner for the report.
- Tests: `capture-real-page` (browser: marker wiped, resume GET, unfamiliar stream, ping frame, the check and its panel, pause), `capture-health` (unit), `retention` and `interception-endpoints` extended.

**Ask (0.73.0).** "It will later power an AI assistant."
- **The tab.** `ui/askView.js` `renderAsk(root, {openCapture, openSettings})`, shown only in the full tab (`body.popup .nav-tab[data-tab="ask"]{display:none}`). With the built-in AI off it shows one card with "Set up the built-in AI" (opens About → Settings and scrolls to `#setAi`). Chats are kept in `chrome.storage.local` `lcfcAsk` (last 40 messages); Clear empties it. Suggestions are four fixed questions.
- **The loop.** `src/lib/assistant.js` `ask({question, history, generate, data})`: the system prompt says the data are the user's own captures and every number must come from a tool; the tools go to the chat template (`llmEngine.generate({tools})` → `apply_chat_template(..., {tools})`, decoded with special tokens kept so the tool call survives). `parseToolCalls` reads Qwen's `<tool_call><function=name><parameter=k>v</parameter></function></tool_call>` and the JSON form `<tool_call>{"name","arguments"}</tool_call>`. At most `MAX_STEPS` (4) rounds; then a final answer is forced. Returns `{answer, steps:[{tool,args,ok}], refs:[{id,engine,prompt}]}`.
- **The tools.** `src/lib/assistantTools.js` — read-only, no network: `list_campaigns`, `campaign_metrics` (latest finished run, `computeMetrics` as the boards), `query_answers`, `get_answer`, `compare_brands`, `top_sources` (with `siteKindOf`), `brand_trend`. Each result is small (clipped text, capped rows) and carries the record ids it used, which become the answer's links.
- **Where it runs.** Background `case "ask"` loads derived records, profiles and runs, then `aiService.askQuestion` runs the loop against the loaded model (or, in tests, `state.custom.script`: `ai-test-model` takes a list of scripted replies so the browser test can exercise a tool call without a model).
- **Limits.** A 2B model picks tools reliably for these narrow questions but writes plainly; Strong (4B) is recommended. The real Qwen weights were never loaded in this container (Hugging Face blocked), so tool-calling quality on the real model is unverified: run `node scripts/eval-llm.mjs` on a machine with network.
- Tests: `assistant` (unit: tool results on synthetic Zento/Kovo data, parsing both tool-call forms, the step limit, refs), `ask-ui` (browser: setup card with the AI off, a scripted tool call → answer with links that open Analyze, persistence across reload, Clear, hidden in the popup). `app-header` measures shown tabs only; `full-audit` covers the Ask tab.

**Browsers and screens (0.72.0).** "Compatible to be able to use across any browser and screen size from Windows, Linux, Apple."
- **Chromium browsers** (Edge, Brave, Opera, Vivaldi, Arc) run the Chrome build unchanged; every Chrome-only API was already behind a check (`chrome.tabGroups`, `chrome.notifications`, `chrome.cookies.getAllCookieStores`, `chrome.offscreen`, `LanguageModel`).
- **Firefox.** `scripts/build-firefox.mjs` writes `dist/firefox/` (ignored by git): `background.page = background.html` (Readability, then `ui/offscreen.js`, then `src/background.js`), drops offscreen/tabGroups/favicon/languageModel, adds `browser_specific_settings.gecko` (id `citoskeleton@citoskeleton.app`, Firefox 128+ for MAIN-world content scripts). With no `chrome.offscreen`, `extractPage` and `aiService.llm` call `globalThis.citoOffscreen.{extract,llmOp}` in the same page (progress through `citoOffscreen.onProgress`). CI builds it and runs `web-ext lint` (0 errors; warnings are the guarded Chrome calls and the vendored runtime). **Not run in a real Firefox here:** Playwright can't load extensions into Firefox. Load it with about:debugging → Load Temporary Add-on and run a capture before relying on it.
- **Safari.** No code of its own: the README gives the `xcrun safari-web-extension-converter dist/firefox` steps (needs a Mac with Xcode). Notifications, tab groups and private-window runs are off there; the code already checks each.
- **About → This browser** (`aboutView.browserSupport`): which parts work here, named by user agent.
- **Screens.** `test/screens-ui` opens every tab at 360, 768, 1024, 1440, 2560 and 720 wide (= 1440 at 200%), checks the layout width and that nothing overflows sideways. `pointer: coarse` makes controls ≥32 px; `.drill-table`, `.src-table`, `.cmp-matrix`, `.prompt-table`… scroll inside their card. `icons/icon16.png` and `icon48.png` were 128×128; now their real sizes.
- Tests: `firefox-build` (unit: manifest transform, background page order, the in-page AI call), `about-view` (browserSupport), `screens-ui` (browser).

**Interface languages (0.71.0).** "This tool should also be able to work across any language."
- `ui/i18n.js`: dictionaries `ui/i18n/<lang>.json` map **the English text** to its translation (es, pt-BR, fr, hi, ar; ~1,285 keys each from 0.84.3, drafted, need native review). `tr()` returns the translation or the English, keeping punctuation around a known label ("Brands:"); `tp()` plural with `Intl.PluralRules`; `translatePage()` translates the static page's text nodes and placeholder/title/aria-label. `pickLang`/`chosenLang`: `localStorage["cito-lang"]` ("auto" = Chrome's UI language, then navigator.languages), falling back by base language ("es-419" → es, "pt-PT" → pt-BR). panel.js awaits `loadLang` (top-level await) before drawing.
- **How strings get translated without touching call sites:** `el()` in panel.js runs every string child and `textContent`/`title`/`placeholder`/`aria-label` through `tr()`; aiSettings.js and displaySettings.js do the same in their `h()`. So any exact English label that has a key translates. **Sentences built from numbers and names (0.84.2):** when the exact text has no key, `tr()` tries its shape (`patternKey`): every number becomes `#` and an engine's name `{engine}`, so "3 of 6" looks up `# of #` and "Asked Perplexity" looks up `Asked {engine}`; the numbers go back in order, or by `#1`/`#2` when the language turns them round (Hindi: `#2 में से #1`). Text joined by " · " is translated part by part. Text set *after* a view is drawn (`x.textContent = …`, `setAttribute("aria-label", …)`) does not pass through `el()`: wrap it in `tr()` yourself, which is what the 0.84.2 sweep fixed in panel.js, aiSettings.js, displaySettings.js and modelSwitches.js. To translate more, add the English string as a key to all five files (`test/i18n` checks they share one key set). Engine and product names stay as they are.
- **Right to left.** theme-boot.js sets `dir="rtl"` before the first paint for Arabic; i18n.js sets lang/dir. All physical CSS (margin/padding/border/text-align/float/left/right) in panel.css and report.css was converted to logical properties (207 declarations; renders the same left to right). Engine text keeps its own direction: `dir="auto"` on the answer body, `unicode-bidi: plaintext` on prompts, quotes and search lists; code, URLs and numbers stay LTR.
- **Formatting.** UI numbers and dates use the UI language (`uiLang()`); `historyView.setDateLocale` makes the Dashboard's month/day names follow it (English keeps "12 Oct"). Reports and pure libs use the browser's locale.
- **Store listing.** `_locales/{en,es,pt_BR,fr,hi,ar}/messages.json` (`appName`, `appDesc` ≤132, checked in CI); manifest `__MSG_appName__`/`__MSG_appDesc__`, `default_locale: "en"`. The diagnostic report resolves the name through `chrome.i18n.getMessage`.
- Tests: `i18n` (unit: picking, dictionaries share keys and keep engine names, `tr`, `_locales`), `i18n-ui` (browser: Settings → Language, Spanish tabs and Analyze titles, Arabic right to left with the rail on the right, English answers still left to right, no sideways scroll at 1280 and 540, back to English).
- **Finding what's still English.** Load the sample answer, set `localStorage["cito-lang"]` to `ar`, open every tab and About page, and list the visible text and `title`/`aria-label`/`placeholder` values that still hold Latin letters; Arabic makes the leftovers obvious. The 0.84.2 sweep went from 483 such strings to the sample's own data and names.
- **Sentences with names in them (0.84.3): `fmt(template, values, singular)`.** A brand, site, tag, prompt or date inside a sentence goes in through `fmt("Show {brand} in the answer", { brand })`, and the template is the dictionary key. Never let `tr()` guess names out of finished text: it also sees the user's prompts and the engines' answers, and "Compare iPhone with Samsung" must stay as typed. A number value is written in the language's style; pass the singular as the third argument and it is used when the language calls the count "one" (this also fixes the English "1 prompts"). `test/i18n` checks every `fmt()` template in `panel.js` and `campaignView.js` has a translation in all five files, and that each keeps its `{name}` slots.
- **Dates** in the panel use `dateLocale()` (the chosen language; `undefined`, i.e. the browser's, for English). The `en-GB` formats are file names and stay as they are.
- **The campaign board** (`ui/campaignView.js`) goes through panel.js's `el()`; its `seg()`/`chips()` builders call `tr()` on labels they append themselves.
- Left for later: the PDF and workbook text (`campaignReport.js`, `campaignXlsx.js`, `exportDoc.js`), the welcome guide, the full-tab head-to-head page for a competitor (`panel.js` around `cbH2h`, whose sentences still build English with names), error and toast messages, the product names and example placeholders ("e.g. Northwind", left on purpose). More languages: add a JSON file and a row in `LANGS`.

**Built-in AI (0.70.0).** The owner: a "powerful, capable and reliable" model that lives in the extension — open source, no backend, no API, no cost, no data out — and gets language, region and nuance right, and will later power an assistant.
- **Model.** Qwen3.5 (Apache-2.0, 201 languages), onnx-community builds, text-only through `AutoModelForCausalLM` (Transformers.js resolves the multimodal 2B/4B repos text-only, so no vision files): Light `onnx-community/Qwen3.5-0.8B-Text-ONNX` (q4f16 ≈0.47 GB), Standard `…/Qwen3.5-2B-ONNX-OPT` (decoder q4f16 1.09 GB + embed 0.29 GB), Strong `…/Qwen3.5-4B-ONNX-OPT` (≈2.8 GB). `src/lib/llmTiers.js` `pickTier(hw)` (graphics adapter, its maxBufferSize, deviceMemory, storage estimate): Standard by default with a GPU, Light without one; Strong is offered, never picked.
- **Runtime.** Transformers.js 4.3.1 + ONNX Runtime Web (asyncify build: WebGPU and WASM in one file) vendored in `src/vendor/transformers/` by `scripts/vendor-transformers.mjs` (VENDOR.json hashes; `--check` runs in CI). Manifest CSP `script-src 'self' 'wasm-unsafe-eval'`. The bundle has one embind `new Function` (emval method invoker) that our paths don't reach — verified in Chromium on WASM and on WebGPU (swiftshader); the check allows exactly that one. `env.useWasmCache=false` (Cache Storage can't key chrome-extension:// URLs), single thread (no cross-origin isolation). Weights: Cache Storage "transformers-cache". **Once ORT fails to start WebGPU on a page it keeps asking for WebGPU**, so the engine checks for an adapter first and `aiService.download` reopens the offscreen document and retries on WASM.
- **Where.** `src/lib/llmEngine.js` runs in the offscreen document (`ui/offscreen.js`, `target: "llm"` ops: hardware, status, load, generate, unload, cached, remove); unloads after 2 min idle; greedy decoding, Qwen's non-thinking template. `src/aiService.js` (service worker): state in `chrome.storage.local` "lcfcAi", queue in IDB `aiQueue`, results in IDB `ai` (DB v8) keyed `aiKey(rec, repo)` = text hash + repo + prompt version. `attach()` runs in `deriveAndStore`, so Reprocess restores checks without the model; `record.aiStatus` is done / queued / not-checked / failed / off.
- **Checks.** `src/lib/aiCheck.js`: three small prompts per answer (facts; labels for the rules' names; missed names), long answers in paragraph-cut chunks, tolerant JSON with one retry; the answer is fenced as data. `src/lib/aiValidate.js`: Intl-valid language/country/currency, market evidence must be text from the answer or prompt, currency must appear in a price, stance needs a quote in a sentence naming the brand, missed names must be written in the answer and pass `isPlausibleProseName`; everything dropped is listed in `checks.dropped`. Intents are campaignView's THEMES ids.
- **Counts.** Unchanged unless `aiInCounts`; then `applyAi` adds missed names counted from the text (`aiAdded`). Labels (`aiType`, `aiOwner`, `aiStance`, `aiQuote`) always go on the rows. **Nano** no longer writes `brandMentions`: `enrichCaptureWithAI` saves its additions and stances as an `ai` row (`source: "nano"`), used when the built-in model has no check.
- **Text in any script.** `src/lib/textMatch.js` (`wordRe`, `textHas`, `textMatches`): Unicode letter/mark edges, none for scripts without spaces. Replaced `\b` name matching in ai-brands, brands, geo, pageText, funnel-omitted, campaignView, analyzeView; `geo.normName` keeps letters of every script (an ASCII-only key made non-Latin tracked brands "").
- **UI.** Settings → Built-in AI (`ui/aiSettings.js`): hardware line and suggestion, sizes, Download / Switch / Remove, progress, three switches (campaigns, everyday, counts), queue line. Analyze → **AI check** (`atAiSection`). Dashboard rows carry `langs`/`markets`; `historyView` filters `lang`/`market` and returns their counts. `record.answerLang` from `chrome.i18n.detectLanguage` without the model.
- **Messages.** ai-status, ai-hardware, ai-download {tier, device}, ai-remove, ai-check-capture, ai-check-now {record} (no storage), ai-progress (from offscreen), ai-test-model (tests; 127.0.0.1/localhost only).
- **Tests.** `ai-check`, `hardware-tier`, `text-has` (unit), `builtin-ai` (browser: the 260 KB stand-in model in `test/fixtures/llm-tiny` served locally — download, check, no requests while checking, Reprocess, by-hand check, Analyze section, Remove, WebGPU→WASM fallback), `history-view` (language/market).
- **Not verified here.** Hugging Face is blocked in the cloud container, so the real Qwen3.5 weights have not been loaded. `scripts/eval-llm.mjs light standard strong [--gpu]` runs the real sizes on `test/eval/answers.json` (10 made-up answers, 6 languages, consumer/B2B/public/local) and writes `test/eval/results.md`; `--stand-in` runs the same script offline. Run it on a machine with network before trusting the speed and accuracy figures in the README. Gemma 4 E2B (the runner-up) is not wired in; add it as a tier only if the eval says so.
- **Left for later.** A per-campaign AI switch (the two global switches cover it for now), "Group by AI intent" on the board, the AI check in the popup's Analyze. "Load from a folder" (Settings) writes a folder of the model's files into the cache under the Hugging Face addresses, for computers that can't reach it.

**Any brand, any market (0.69.0).** From the owner's 22:12 uploads (two Motorola runs on 0.68.1, signed in and signed out) and "this tool is made for people across the world, for every type of brand and product".
- **Money.** `src/lib/money.js`: `PRICE_RE` (symbol or ISO code before or after; grouping in any style; lakh/crore/k/m/bn), `parsePrice` → `{amount, currency, raw}`, `parsePrices`, `formatMoney` (Intl, the price's own currency), `averageByCurrency`. A bare `$` is USD, `¥` JPY, `kr` SEK — the raw text is always kept. Used by `genui.js`, the Gemini adapter (cards and place price ranges), `rawBreakdown`, `text-sanitize`, `fanout` pricing intent, campaignView's "Price or budget", the workbook (Product cards gains **Currency**), `campaignReport` (per-currency average, `avgCurrency`) and `ui/report.js` `money()`.
- **Topics.** `campaignView.THEMES` are intent buckets with ids (`comparison`, `local`, `price_value`, `trust`, `careers`, `howto`, `for_use`, `best_top`, `other`) and words in en/es/pt/fr/de/hi/ja/zh/ar; `themeIdOf`, `themeLabel`, `themeOf`; prompt rows carry `topicId`. `\b` never works next to a non-Latin letter in JS, so those words carry none. The 0.70.0 AI uses the same ids.
- **Pages and sites.** `pageTypeOf` knows shops in any market (`/products/`, `/item/`, `/shop/`, `-price`). `siteKind.js`: new group **Public & reference** (`isPublicOrReference`: .gov/.gouv/.gob/.go.jp/.gc.ca/.govt.nz/.mil/.int, europa.eu, un.org…; .edu/.ac.*; encyclopedias, statistics, analysts, journals), more retailers and forums; `brands.js` MARKETPLACE_DOMAINS / EDITORIAL_DOMAINS gained international marketplaces and news/review/B2B review sites; every country's English name (from `Intl.DisplayNames`) and currency words are prompt stop words, so never brands. The group is in `KIND_GROUPS`, the panel's lists, `compareView`, the workbook and the report colours (`--kind-public`).
- **Neutral copy.** Display settings' preview and the manual prompt placeholder use made-up brands and no market.
- **Probes.** `geminiChannel.probeIsRead`: with Debug capture on, a processSession upload with a readable prompt, or a RID=rpc stream that reads as an answer, is not kept as a probe; batchexecute and unreadable streams still are.
- **From the uploads, already in 5930ec9:** signed-out ChatGPT (`chatgptSource.js`, `/unauth-mweb/conversation/updates` ndjson, drained with `quietMs` 3000), Gemini mid-search hand-over (`turnAnswered` needs text; empty webchannel records dropped), sign-in by the page's URL plus the `https://google.com/*` host permission (Google's `__Secure-1PSID` sits on `.google.com`; without the permission `chrome.cookies` can't see it), price-only card titles and `STORE_RE`, Grok left out of private runs (`leftOut`).
- Tests: `money`, `site-kind` (new); `campaign-view` (intent topics in 14 prompts across verticals and languages, shop page types), `campaign-xlsx` (Currency), `pdf-report` (avgCurrency), `gemini-answer` (£/kr/₩ cards), `gemini-channel` (`probeIsRead`).

**Dashboard grouping and Side by side (0.68.0).** The rest of the owner's 18 Oct message.
- **Dashboard.** `historyRows` keys a campaign capture by `profileId|prompt`, so a campaign's prompt is its own row (and carries `profileId`). `historyView` takes `campaigns`: "group" (default; ad-hoc rows in day groups, then `campaignGroups()`, one block per campaign, `campaign: true`), "hide" or "only" (the old `campaign: true` still means "only"). The panel's `dbCampaigns` is kept in `localStorage["cito-db-campaigns"]`; the tab shows "Campaign prompts: Grouped · Left out · Only" (`.db-campseg`), the popup a menu (`.db-campsel`). A campaign block shows its five latest prompts until "Show all" (`dbOpenCampaigns`), and links to the campaign.
- **Side by side.** `compareView` adds per engine: answer length, mentions per brand and in total, cited pages in order (kind of site, kind of page), product cards, `site:` searches, words per search; plus `brandGrid[].mentions/share/firsts`, `siteGrid[].kind/pages`, `kindMix`, `productGrid` (cards matched by name) and `overlap`. `atRenderCompare` draws tabs (`.at-cmp-tabs`, `atCmpPane`): Summary (`#at-cmp-diffs` with five agreement tiles, `#at-cmp-table`), Brands (`#at-cmp-brands`, Place/Mentions/Share), Sources (`#at-cmp-kinds`, `#at-cmp-sites`, `#at-cmp-cites`), Products (`#at-cmp-products`), Searches, Ads (only when an ad was shown). Lists page with `atCmpPaged`. The popup's side by side is unchanged.
- Tests: `history-view` (group/hide/only, separate rows), `campaign-view-ui` (the Dashboard block and the three modes, remembered), `analyze-tab` (Side by side tabs and their content), `dashboard` (the popup's menu isn't campaign results).

**Campaign page as tabs (0.67.0).** From the owner's 18 Oct message ("why is all the things in one infinite scroll … FIX the campaign layout", prompts clickable with a way back to the same screen, compare with one or more brands, any brand's data, one/several/all engines, a tag or a group of tags).
- **Tabs.** `ui/campaignView.js` renders a tab list (`.cv-tabs`, role=tablist, sticky, arrow keys) and one section in `#cvPanel`; `goSection(id)` swaps it. The open tab is `S.section`, kept in `localStorage["cito-cv-section"]` and read once per page load. The app bar no longer carries section links (`cbHeaderNav` stays null). Long lists use `paged(key, list, per, redo)` with `S.pg[key]`: brands 15, the brand grid 15, sites 15, prompts 15, products 10, compare prompts 12, site: rows 8, ads 10, engine disagreements 8, gaps 8; citations keep their own pager of 20.
- **Prompts open Analyze.** `promptLink(text, captureId)` everywhere a prompt is shown (prompt rankings, compare, citations' detail, quotes, site: rows, the three-engine example, signals); without a capture id it opens the first answered engine's capture (`answerFor`). In prompt rankings the text opens the answer and a separate arrow (`.cv-ptoggle`) shows its searches.
- **Coming back.** `openCapture` pushes a history entry (`{cito:"analyze"}`); `popstate`, the Analyze Back button (which calls `history.back()` when that entry is there) and the Campaigns nav button (when `returnTab === "loader"`) show the Campaigns panel without rebuilding it, so its tab, sub-state, pager and scroll (`TAB_SCROLL`) are as left.
- **Filters.** Engines are chips (`.cb-engs`, `geoEngineFilter` holds any number). "Viewing" (`.brand-picker`, `cbViewAs`) is back: `campaign-board` passes `campaignView` the brands with `isOwn` moved to that brand, and returns `ownBrand` so the board says "Viewing", not "You", and "<brand>'s own site". Tags take `cbTagMode` "any"/"all" (shown with two or more tags); `selectTracked` honours `tagMode` and every campaign message passes it.
- **Compare.** Up to four rivals (`S.rivals`); tables have a column per brand (`.cv-cmp`, `--n`, `--cols`) and the best value in a row gets `.cv-best`: Measures (eight, with "Best on n of 8"), Engine by engine and Topic by topic (one measure at a time, `S.cmpMetric`), Named in the same answers (a bar per rival), Prompt by prompt (one engine at a time, `S.cmpEng`, filters), Product cards and How the answers word it. All of it is built in the UI from `view.compare[rival]`; `campaignView()` is unchanged. A leaderboard name adds that brand and opens Compare. Below 640px the compare tables drop their minimum width.
- Tests: `campaign-view-ui` (tabs, keyboard, compare with two rivals, back three ways, engines/brand/tags filters), `geo` (tagMode); `campaign-board-ui`, `campaign-drilldown`, `full-audit` re-baselined to open a tab before each section (full-audit now fails if a control is missing instead of skipping it).

**Gemini, pause, signed out (0.66.0).** From the owner's 18 Oct Motorola run ("gemini and grok did not run") and their asks for a pause switch and for answers captured signed out.
- **Gemini.** Gemini stopped sending StreamGenerate. Its answer comes down `geminiweb-pa.clients6.google.com/v1/processSession` (GET, `RID=rpc`, `TYPE=xmlhttp`) as WebChannel frames `<length>\n[[id,["<base64 protobuf>"]]]`, and each frame repeats the answer so far. The prompt goes up in a POST to the same path, in the form field `req0___data__` (protobuf `1.8.5.1.1.1`).
  - `content-main.js` reads the GET as it grows, keeps only the newest and the largest data frames (frames run about 50 KB, mostly a topic list), and emits them as one capture (`transport: "webchannel"`) 2.5 s after the stream goes quiet, with the last upload longer than an acknowledgement as `reqBody`.
  - `src/lib/geminiChannel.js` holds the field map (in its header): answer `2.7.1.4.4.5.2.1`, "Searched the web" pages `…5.38.2.8`, product cards `…5.13.16` with stores, the reply id, place, country and model. `adapters/gemini.js` takes this path when `isChannelText(raw)`; the reply id becomes `turnId`, so repeated hand-overs fold into one answer (sameAnswer.js). With no upload seen, the prompt comes from the page's `?q=`.
  - Mapped from the owner's probes; the tests use made-up frames from `test/helpers/gemini-channel.mjs`. Gemini doesn't send its search queries here, only "Searched the web" and the pages.
- **Grok, in that run.** 0 of 4 answered: Grok returned `usage_limit_reached` for the account. Nothing to fix in the reader; the run pauses Grok's leg as 0.62.2 does.
- **Pause capture.** `capturePaused` in settings, switched from `#capToggle` beside the logo in the popup and the tab. While on, the background drops `raw-conversation`, `page-interaction`, `probe` and `netlog` from engine pages (`capturePausedFor`), except from a running campaign's own tabs. The toolbar badge reads "off" (`idleBadge`). Nothing is filtered in the page itself; the messages reach the service worker and are dropped there, unstored.
- **Signed out and private windows.** Every capture now carries `session: {private, signedIn}`: `private` from the sender tab's `incognito`, `signedIn` from the session cookies in that tab's cookie store (`checkEngineAuth` with its `storeId`), or "out" for ChatGPT's `backend-anon` stream, which `CHATGPT_RE` now captures. Analyze shows "Private window · Signed out". The manifest says `"incognito": "spanning"`, so a private window's tabs report to the same worker and store; the owner has to tick "Allow in Incognito" at chrome://extensions. A campaign's **Run signed out** button starts the run in a new private window (`geo-run-start` with `privateWindow`, which skips the sign-in check); without that permission it says how to allow it. The run record carries `privateWindow: true`.
- **Resume Now** on the cooldown banner called a `refresh()` that only exists inside another function, so it threw ("refresh is not defined", in the owner's diagnostics). It now does what the header's Resume does.
- Tests: `gemini-channel` (unit), `gemini-channel-ui`, `capture-pause` (browser), `loader-status-stability` (Resume Now), `interception-endpoints` (backend-anon).

**Display settings (0.65.0).** Planned as 0.63.0; numbered after 0.64.0, which shipped first. Asked for: a font picker with bundled and Google fonts, and stylish sliders for size, brightness, contrast, spacing and density.
- **Rules.** `ui/display-boot.js` is a plain script loaded in `<head>` after theme-boot, so settings apply before the first paint. It publishes `globalThis.CitoDisplay` (`normalize`, `read`, `apply`, `googleUrl`, `FONTS`, `MONO`, `LIMITS`), the one copy of the rules; the unit test runs it in a vm. Stored as JSON in localStorage `cito-display`; unknown values fall back, numbers clamp to range and step.
- **How it applies.** `--font-sans` / `--font-mono` on `<html>` (the Devanagari fallback stays second); text size is `zoom: var(--ui-zoom)` on `.app-header` and `.app-content` (not `<html>`, so the popup keeps 540×600 and reflows); brightness and contrast are a `filter` on those two, set only when one is off 100% (`data-display-filter`, since a filter changes how fixed children position); line spacing scales the body's 1.5; `data-density="compact"` tightens card, row and table padding.
- **Fonts.** 13 variable Latin faces plus Lato 400/700 in `fonts/display/` (Fontsource, SIL OFL; `fonts/display/LICENSES.txt`), declared in `ui/fonts.css`. ₹ isn't in these subsets and falls back.
- **Google Fonts.** `ui/google-fonts.json` lists 1,892 Latin families (name, category, weights) from google-font-metadata; it loads only when the search box is used. Picking one adds a single `<link id="cito-gfont">` to fonts.googleapis.com (CSS2 API, the family's weights among 400–700). The note under the search says Google sees the request. No page CSP blocks it (MV3's default restricts scripts only).
- **UI.** `ui/displaySettings.js` draws `#setDisplay` in About → Settings: typeface cards (each in its own face), a Google search with keyboard (↑↓, Enter, Esc), code font, four sliders (styled `input[type=range]`: accent fill via `--p`, value pill, ticks, native keyboard steps), density, a preview card, Reset display. The storage event keeps the popup and tab in step.
- **Tests.** Unit `display` (normalize, Google URL, apply). Browser `display-settings` (applied before panel.js runs, keyboard sliders, popup → tab sync, reflow in the popup, no request for bundled faces, Google request only to Google hosts, both themes, reset).

**Campaign board (0.64.0).** Built from the canvas the owner approved (https://claude.ai/artifact/YSXaPV2SC43EvJRogE6L2G, private; it holds the owner's real Motorola numbers, so it is never committed). Asked: the headline numbers first, then a per-engine breakdown, then Semrush-style detail in our own format for manual runs; "don't go for which source is responsible to which brand getting cited"; a detailed All citations; a me-vs-competitor view with every breakdown; a section on site: and ads; logos rather than text.
- **Data.** `src/lib/campaignView.js` (pure): `campaignView(recs, {profile, brands, prompts, engineFilter})` returns `overview`, `brands`, `compare` (one entry per rival), `sources`, `citations`, `prompts`, `products`, `topics`, `searches` (with `site`), `ads`, `signals`. Numbers are over answers with text (`answerChars > 0`); unanswered prompts go to `signals.quality`. Topics come from prompt tags, else `themeOf` words. `pageTypeOf(url)` classes cited pages. No row links a page to a brand (unit test checks). The background's `campaign-board` reply carries it as `view`; `campaignBoard()` is unchanged (the PDF and the old KPI deltas use it).
- **Logos.** `src/lib/logos.js`: Simple Icons paths (CC0) for ~60 brands and sites, `brandSlug`, `siteSlug`, `letterBadge`, `markSvg`. Site icons come from Chrome's favicon cache (`"favicon"` permission, `chrome-extension://<id>/_favicon/?pageUrl=…`); Chrome's grey globe for unknown sites is detected by comparing with the icon of `cito-none.invalid` and swapped for a letter badge. Engine marks reuse `engineIconEl`.
- **UI.** `ui/campaignView.js` draws nine sections (`#cv-overview` … `#cv-signals`), each with its own state so a filter redraws one section. panel.js keeps the header, filters (the "Viewing as" picker is gone: any rival is in You vs rival), the inferred-competitor banner, the sources drill table (`#cb-sources`, at the foot of Sources) and run history (in Signals). KPI deltas come from `campaignBoard().focus.mentions`. A leaderboard name puts that brand in You vs rival; "Full comparison" opens the old brand page (`renderCampaignBrandDetail`). Setup's "What this campaign should measure" no longer hides anything on the board.
- **Exports.** Raw tables gain: Sources data — kind of page, place among citations, search result, found through, published; Engine searches — uses site:, site: sites, sites left out; Answers — ad shown, advertisers.
- **Tests.** Unit `campaign-view` (all sections, logos). Browser `campaign-view-ui` (sections, logos, filters, citations, site:, ads, no request from the board), with the seed in `test/helpers/campaign-seed.mjs`. Re-baselined to the new ids: campaign-board-ui, campaign-drilldown, full-audit; campaign-xlsx extended.
- **Checked on the owner's run** (scratch, not committed): share of voice 37.4, 273 citations from 53 sites, 83 cited by both engines, 1 site: search (Grok's), Grok 0 of 30 with the usage limit.

**Campaign fixes (0.62.2).** From the owner's 30-prompt Motorola campaign (ChatGPT, Perplexity, Grok): diagnostics zip, Gemini probes and HARs, Semrush AI-visibility PDFs as ideas. None committed.
- **Bounce.** Every capture ran `refreshFromBroadcast` → `load()` → `renderCampaigns()`, which emptied `#loader`; every scroll restore hit the one-line placeholder. Now `loadGeo` doesn't rebuild the page of a campaign whose run is going when called from a broadcast (`cpFromBroadcast`, `cpHolding`); `renderCampaignsImpl` reads scroll before emptying (`cpScrollY`); the page is drawn once when the run ends (renderLoaderStatus, `wasProfile`). `loader-status` carries `profileId`. Test: campaign-run-ui.
- **Finished runs only.** `campaign-board` leaves out runs with status `running` (default, "all", the run list, across-runs); the board says a run is in progress.
- **Grok.** All 33 captures had no answer: the account hit Grok's usage limit, and the gateway handed over a capture at each pause, which `hasSignal` counted as the turn. `turnAnswered` (geo.js) needs `gatewayStatus === "completed"` and text for Grok's gateway; `usageLimitOf` reads `gatewayError`; `loaderOnCapture` pauses the engine with `pauseForLimit` (extracted from `loader-rate-limited`); content-main hands a Grok capture over only on `response.done` or close. Tests: geo, grok-gateway.
- **Doubled ChatGPT prompts.** 13 of 29 ChatGPT campaign prompts were sent doubled (the stream's own user message shows it): the page's ?q= fill landed on the typed prompt. content-iso checks the composer before the first submit and, when it holds the prompt more than once, clears and types again (`retypes`, at most 3). Test: prompt-submit (fails on 0.62.1).
- **Gemini.** Its answer is on a Google WebChannel (`geminiweb-pa.clients6.google.com/v1/processSession`): the prompt goes up as base64 protobuf in `req0___data__`, the answer down a long GET (HAR drops its body). The probe now reads at every state change, any responseType, and keeps the upload. `src/lib/protoStrings.js` reads strings out of protobuf with no schema (the real upload yields the prompt). Next: the owner's probes of the down-channel → a Gemini reader.
- **Campaign board redesign.** Owner wants KPIs first (share of voice, visibility, average position, mentions, responses), a per-engine breakdown, then a brand leaderboard, sources, prompt rankings, products & topics, and more; no source→brand attribution. Canvas first, then 0.64.0 (see the plan).

**The owner's review of 0.62.0 (0.62.1).** From five feedback bundles (Grok ×2, Perplexity, ChatGPT ×2), the network recorder's reports for Perplexity, ChatGPT and Gemini, and a ChatGPT HAR taken while opening every product card and using the follow-up form. None of it is committed.
- **Phantom prompt "Youbest…".** content-iso's page-text reader (`dom_harvest`) ran whenever a Grok or Perplexity conversation was on screen. Reopening one 44 minutes later stored the answer again: the prompt took Grok's hidden "You" label, the text took "## Grok / Worked for 19s", and `sameAnswer`'s 10-minute window let it in. Now the reader needs `engineSubmit.at` (a prompt sent from that page); `grokPromptText` drops the label; the Grok adapter cleans older copies (`cleanPageCopy`) and marks page copies `pageCopy` (Perplexity's too), which never win a merge; a reply or turn id joins copies up to 7 days apart. `repairOnce` re-derives everything once on update (`lcfcRepaired0621`). Test: `page-copy` (browser).
- **ChatGPT card panels** (HAR). `search/product_update` and `sidebar/conversation` are event streams whose request names the product (and, for the panel, the conversation and message). `watchInteraction` keeps them by path (`PANEL_PATHS`, also `dil/view_state` and `bazaar/…/ads`) with the request body. `offers.js`: `productUpdateFrom`, `productPanelFrom`, `formChoicesFrom`, `cardIndexFor`. Records keep `platformSpecific.messageIds`, so `recordForInteraction` links a panel to its answer exactly; otherwise the latest answer of the conversation within 7 days. Products carry `opened` and `panel`; the record carries `followUpChoices`. ChatGPT's lookup can return something else (a case for the earbuds); the UI says so. `result_source` was null on all 52 panel pages: the index labels really are gone.
- **GenUI bindings.** Cards bind values by name (`{turn168326product0.displayed_price}`), sent under `opGenui.modelDataBindings` (whole, or a product at a time as patches): `genUiBindings` + `readGenUi(code, {bindings})`. A card and its listing merge when `sameProduct` holds (all card words in the listing, no extra variant word: "Nord Buds 4" ≠ "Nord Buds 4 Pro"). "Listed at …" lines are kept out of brand detection.
- **Brands.** `NOISE` gains verbs and fillers that open bullets and bold leads; `SPEC_TOKEN` drops IP ratings, feature acronyms and "Dual-…" counts.
- **Where it came from.** `brandsView` verdicts: `unchecked` (cited pages not read; inline read button), `none` (pages read, none names it), `nocited`. Each brand row lists its products (`at-backing-products`); the Products table's column is a brand link (`atJumpToBrand`).
- **Perplexity.** NOISE_RE (both copies) gains `/rest/sse/notifications`; the socket patch checks NOISE_RE (the suggest socket was stored on every keystroke). A `fetch_url` workflow step is `fanout.opened`, not a search.
- **Layout.** `at-parts` only in Details. The rail is a 52px strip that opens on hover or focus as an overlay; the pin (`cito-rail-pinned`) keeps it open. "Searches it ran" always states site: searches (`searchesView().scoped`).
- **Feedback bundle** carries every `mergedFrom` raw (the Grok "65 vs 55" needs them; still to check with the owner's next bundle). Grok marked none of 55 pages cited in that answer; unexplained until the full raw arrives.
- **Gemini.** No StreamGenerate in the owner's report; candidates are `geminiweb-pa.clients6.google.com/v1/processSession` (WebChannel, streaming XHR) and `batchexecute` (rpcids). With Debug capture on they are kept as probes (session storage, newest 20, never derived); About → "Payloads it couldn't read" saves them. The recorder keeps `NET_VALUE_KEYS` values (rpcids, TYPE, VER, CI, rt). Next: write the reader from the owner's probes, against a synthetic fixture.

**Deeper data (0.62.0).** The owner said "Which sources name which brands" and "Products and where to buy" gave poor data, and asked for a look at all browser traffic.
- **Cited pages, read locally** (`src/lib/pageText.js`, `ui/offscreen.html`/`.js`, background `readCitedPages`). Off by default (`readCitedPages`); turning it on asks for `<all_urls>` (an optional host permission) from the click. After a capture, only `outcome === "cited"` URLs (one per page, `#anchor` dropped, at most 15) are fetched, 3 at a time, 10 s each, `credentials: "omit"`, HTML ≤5 MB. The service worker has no DOMParser, so the HTML goes to an offscreen document running Mozilla Readability 0.6.0 (Apache-2.0, vendored in `src/vendor/`). A bot wall or a page under 150 words is tried once more in an inactive tab (`chrome.scripting`, one at a time). Stored in IDB `pages` (v7) for 7 days; the record gets `sources[i].platformSpecific.page` = status, method, words, brands (matched with the answer's brand vocabulary). `computeBrandMatrix` uses page brands when a page was read and marks `basis: "page"|"snippet"`. `attachPages` runs in every derive, so Reprocess keeps it. Tests: `page-text` (unit), `cited-pages` (browser; a local server stands in for the cited sites, with ACAO:* because a test can't click through the permission prompt).
- **What ChatGPT loads after the answer** (`content-main.js` `watchInteraction`, `src/lib/offers.js`, background `onPageInteraction`/`attachInteractions`). After a capture, the page's own later `/backend-api/` JSON replies (≤2 MB) are looked at if they carry shopping keys; account, settings, model and conversation paths are denied. Stored in IDB `interactions`, linked to the latest ChatGPT record with that conversation id within 60 min; a tolerant reader puts stores on `products[i].offers` (by id, then title, then the product named in the request path). The real endpoint's shape is unknown (no real capture of a card being opened yet), so `offers.test.mjs` covers several plausible shapes. When the owner sends one, add it as a synthetic fixture.
- **Network recorder** (`content-main.js` `netlog`, `src/lib/netlog.js`). Debug capture only. Every fetch (any method), XHR, WebSocket and EventSource (newly patched, logged only) on an engine page: host, path masked (uuid/hex/numeric/long tokens to `:id`, slugs and long or spaced segments to `:text`), query key names, status, type, size, time, matched, frames, and the key names of an uncaptured reply's first 2 KB. The page's masking copy must match the library's: `netlog.test.mjs` runs both on the same paths. content-iso batches (50 or 2 s, flushed on pagehide); the worker keeps the newest 3000 in `chrome.storage.session` (`lcfcNetlog`), cleared by Clear all. "Copy diagnostic report" groups by engine page and path. Test: `network-recorder` (a stand-in gemini.google.com page). Next: when the owner sends a report from Gemini, Perplexity or Grok, the "not captured" rows with answer-like keys show which path the patterns must learn.
- **Retrieval labels.** None in current ChatGPT traffic (only 21 May – 21 July 2026); Expert's "Every site it read" says so in one line. `result_source` is still read if it comes back.

**The owner's review of 0.60.1 (0.60.2).** From a second real capture ("best foldable phone…", raw file, our PDF and ChatGPT's screenshot; not committed) and a list of UI notes.
- **Card layouts vary.** That answer put the product in a bold `<Entity>` line, the chipset in `<title size="lg">`, a `<badge>` on top and the price in a grey `<text>` note. `genui.js` now reads by role: the name is the Entity (else the large title), the price is whatever matches `PRICE_RE`, and badges, titles and notes are kept as ordered `parts`. Forms keep each `radio-group` with its label and the `DIL.useState` default.
- **Blocks.** `readGenUi` returns `blocks` (md / card / form); the adapter stores them as `platformSpecific.genUiBlocks`, with each card's picture. `exportDoc.renderChatGptAnswer` draws them (`.gu-*` CSS in panel.css, report.css and the export's inline styles), so the panel, PDF and HTML export match. A card's leading "2. " is kept from the list pass with a zero-width joiner that is stripped after.
- **News chip.** It needs a news-typed block in the stream; a cited `…newsN` ref is not a carousel. No fixture has a real news carousel yet, so its shape is unknown.
- **Raw breakdown.** Every distinct value (≤50, each ≤20,000 chars), the longest value, and `joined` text for append ops. Rows clamp to three lines with Show all.
- **Fixture.** `chatgpt-genui-entity-cards.txt` is made up (Zento, Kovo, Lumora tablets). `campaign-drilldown` seeds every fixture, so its URL check now opens URL rows until one names a tracked brand (CI went red on `09a2a48` before that).
- **UI.** Images shown rebuilt; "Ran for your prompt" whole and linked; Custom date range (`historyView` `f.from`/`f.to`, `rangeLabel`); the top bar is a 3-column grid in the tab with the pages centred; Simple/Expert is one `role=switch`; no search box on Analyze; one typeface and size set in both themes (fonts.css weights fixed).
- **Owner decisions for what follows.** Cited pages read locally with free, open-source tools (Readability, a hidden-tab fallback), opt-in. Fonts: a bundled set plus any Google Font on request. Order: fixes (0.60.2), then data (0.62.0), then display (0.63.0), then 0.61.0. ChatGPT sends no retrieval-pipeline labels in current traffic; product stores only load when a card is clicked (0.62.0 records that click).

**ChatGPT card answers and the raw breakdown (0.60.1).** From one real "best camera phone under 40000" capture (the owner's; not committed). The fixture `test/fixtures/chatgpt-genui-cards.txt` is made up (Zento, Kovo, Lumora) with the same stream shapes, built by a generator kept out of the repo.
- **Generative UI.** Some ChatGPT answers stream as layout code (`<row>`, `<Entity>`, `<Cite refs>`, `<AsyncImage>`, a `<radio-group>`/`<button onClick={() => GenUI.issueNewTurn(…)}>` form), with the components under `message.metadata.genui_components` and `model_dil_v2.appData.opGenui.componentResults`. `src/lib/genui.js` turns it back into markdown, cards and the follow-up form; `chatgpt.js` uses it (`markGenUiCited`, `genUiImages`, `mergeGenUiCards`).
- **The "c" field.** In the v1 delta encoding an op's `c` is the index of the message header it patches, in arrival order. Card answers send each chunk twice, to the physical message and (with `c`) to the logical answer, so `reconstructAnswer` routes by `c` and prefers a message whose text contains the final one (the intro sits before the search).
- **Brands.** Price and spec words ("Around", "Triple", "Single"…) are in `GENERIC_SPEC_NOUNS`.
- **News chip.** Only when a cited source carries a `…newsN` ref, not when any cited page has a date.
- **Raw payload breakdown** (`src/lib/rawBreakdown.js`, panel `atRawPanel`). It is schema-agnostic on purpose: framing is detected (SSE, Google's length-prefixed batches, JSON, JSON lines, HTML, text), JSON inside strings is opened, ids in keys become `{id}`, lists become `[]` while mixed-kind tuples keep slot numbers (`[2].⟨json⟩.[4]`, how Gemini is read), and ChatGPT patch ops fold onto the path they patch. Sections come from the most specific telling name in a path, then from values (an address, a price, prose). Unknown fields go to "Not recognised" with samples; always-empty slots are counted. `labelRawFieldsWithNano` (nano.js) suggests labels on request; replies are schema-held and re-checked (only asked paths, only known sections) and shown as guesses. Expert only, closed by default, fetches and parses only when opened, and draws a section's rows only when that section opens. Tests: `chatgpt-genui`, `genui-answer-ui`, `raw-breakdown` (every fixture, made-up formats, a fake on-device model) and `analyze-tab`.
- **Scroll shake.** Compacting the header near the threshold made scroll anchoring move `scrollY` back below it, so it flipped every frame. It compacts past 220px and expands under 24px (`atCompactOnScroll`).
- **Still open:** the owner reports Gemini, Perplexity and Grok not capturing on 0.60.0. Capture code is unchanged since 0.57, so the engines' formats or endpoints have likely moved; waiting on the diagnostic report and raw files.

**Analyze to the canvas (0.60.0).** The Answer, AnswerLocal/Images/Info/Memory, Engines, OverTime and Popup* boards, built on the 0.58.0 views.

- **Full tab** (`renderAnalyzeTab`, `atRenderSingle` in panel.js). The hero is tinted by `answerKind` (`.at-hero.kind-*`, `--tint-*`). `atAnswerStrip` gives a card per answer to the prompt (`answersToPrompt`), dashed cards for a campaign's engines with no answer in the run, and the two lenses (class names are the 0.48 tabs': `.at-engine-tab`, `.cmp`, `.at-overtime`). `.at-grid` has three columns: `nav#at-rail` (built by `atBuildRail` from the sections actually rendered; `atRailSpy` lights the one in view, called from the scroll handler and only touching a row whose state changes), `.at-main`, and `#at-answer` unless "Hide the answer" is on (`atSplit`, localStorage `cito-at-split`). Picking a brand or citation with the answer hidden turns it back on (`atShowAnswerFor`).
- **Section order** is the canvas's: glance, your brand, products/places/pictures/parts/memory, the ad, where it came from (`#at-backing`), every site it read (`#at-sites`), searches (`#at-built`), since last time (`#at-changes`), Details. This replaces 0.58.0's order (sites second, backing last); analyze-layout and analyze-tab assert it.
- **New data** (analyzeView.js, unit-tested): `brandsView` rows carry `backing.pages`/`readPages` (url, title, `pos`, `date`) and `took` (aspects); `resultPositions` (ChatGPT `turnNsearchM` refs, Perplexity `sourceIndex`; others none); `sourceBrandMatrix`; `productsView` (stores in card order with the brand's own store, cited pages naming the model: brand word + the model's telling word, whole words). `src/lib/overTimeView.js` for Over time. `computeSearchIntentGraph` read `{query}` objects as "[object Object]" — fixed.
- **Simple / Expert**: `html[data-detail]` set by theme-boot.js from `cito-detail`; `.x-only` is hidden unless expert; `setDetail` re-renders Analyze. Raw tab: `rawSummary(rec)`, the fields read, not the stream.
- **Popup**: `apTab` and `apRenderTab`; Overview is the popup as it was, so the 0.47–0.58 popup tests still hold on it. Tabs carry ids `#ap-tab-*` and panels `#ap-view-*`.
- **Not captured, said on the page**: a store's own price, which source supplied each field on a place card, a picture's click destination, which search found which page, ad clicks/impressions/cost.

**Answers: copies, cards, ads and links (0.57.0).** From the owner's report on one question asked on three engines (their PDFs, raw exports, audit CSV and records; none of it committed): "i only run 1 query but the tool captured multiple responses", location names taken as brands, "not able to see all the cited, featched domain and there urls", "not able to see site: searches", "the format in which the answe came it was not captured", and ChatGPT's ad.

- **One answer, one record** (`src/lib/sameAnswer.js`, `settleSameAnswer` / `dropCapture` in background.js, `db.getByTimeRange`). Grok's one reply was six records: three gateway snapshots, the gateway's completed copy, the REST copy (the fullest, with the `site:` search) and a late REST copy with no pages whose only "search" echoed the question, which was the newest and so the one every view opened. `answerKey` names the answer (Grok's `?rid=` reply id; else the conversation path and the question); copies within 10 minutes merge under the earliest id, keeping the fullest copy's text and brands and the union of pages (cited wins), searches (an echo of the question dropped) and cards. Keyed only by conversation and question, the shorter text must be the start of the longer (letters and digits compared), so "regenerate" or a re-ask stays separate. Every raw copy is kept and listed in `mergedFrom`, so Reprocess (oldest first now) rebuilds the same merge and deleting or pruning removes them all. A campaign capture is judged (`rejectCapture`) and attributed (`attributeGeo`, which rewrites its own raw row) before it merges, so every raw copy carries its own prompt. Tests: `same-answer` (unit), `same-answer-store` (browser); `capture-attribution` now expects the late copy inside A's record with both raw rows on A. Tests that seed "the same prompt asked twice" must give the second ask its own conversation (`compare-tab`, `dashboard` rewrite `conversation_id`): the same stream twice in one conversation is one answer.
- **Brands in local answers** (`src/lib/brands.js`). The table's name column was chosen by prose vote, which an Area/Location column won; it is now the column whose header names the things listed (`NAME_HEADER_RE`, "Hotel / Stay" split on `/`), never one headed area/location/price/why/notes (`NOT_NAME_HEADER_RE`). Lower-case table fragments and bare venue words ("Hotel", "near", "Central") are not names; "Hotel X" stays whole; markdown links are unwrapped first; a cited site's name counts only when written as a name. Test: `brands-local`.
- **Gemini's Google Hotels card** (`collectHotels` in `adapters/gemini.js`, now gemini@0.3.0): `payload[4][0][12][17][0]` = [hotels, ?, [placeholder, ?, "<query> · <dates> · <guests>", …, ["Google Hotels", logo, ?, "hotels"]], query, check-in, check-out, ?, ?, guests]; a hotel is [name, [photos], rating, reviews, class, description, ?, google.com/travel link, price]. Found by shape (the travel link), like products by their Shopping link. Hotels become places (`listingUrl`, `image`, `priceRange`, `description`); the search goes into `fanout.search` with `tool`, `checkIn`, `checkOut`, `guests`, shown as its detail line. The `http://googleusercontent.com/<kind>_content/<id>` placeholder is cut from the text and kept as `platformSpecific.cards`. Test: `gemini-hotels` (fixture `gemini-hotels.txt`, made up).
- **ChatGPT ads** (`extractAds` in `adapters/chatgpt.js`, chatgpt@0.4.0; `record.ads` in `schema.js`; `adsView` in analyzeView.js). A separate SSE event `{type:"ads", content:{type:"single_advertiser_ad_unit", preamble, advertiser_brand, ad_cards[…]}, placement_name:"conversational_bottom"}` after the answer. Kept: advertiser, label, preamble, title, body, target address and domain, image, format, placement; dropped: data: logos and tracking tokens. Not a brand mention. Shown as a chip, a section in Analyze (tab and popup), a card under the answer text in the full tab, a card in the answer report, and a CSV column. Tests: `chatgpt-ads` (fixture `chatgpt-ad-event.json`, made up), `answer-extras-ui`.
- **Addresses and links.** Each page's full address in Analyze (sources card, "Every page it read", the popup's new "Every page it opened" sheet), the answer report and the detailed CSV. `markdownToHtml` turns `[text](http…)` into links (set aside before the emphasis passes; only http(s)); brand marks go inside them. Booking sites count as Retailers (`BOOKING_SLUGS` in siteKind.js). Tests: `answer-links`, `answer-extras-ui`.

**Engine specifics worth knowing**

- **ChatGPT.** An SSE delta stream on `/backend-api/f/conversation`. It carries `search_result_groups`, `content_references`, `ref_id.ref_type` and product/place entities.
  - `result_source` (the pipeline: labrador, bright, oxylabs, serp) was sent only from 21 May to 21 July 2026. Current traffic has none, and nothing is inferred.
  - The A/B flag is kept from `analytics_meta["ab_test.search_engine_all.allocated_experiment"]`.
- **Gemini.** `StreamGenerate` over XHR, in batchexecute framing.
- **Perplexity.** SSE `/rest/sse/perplexity_ask`, arriving as `blocks`:
  - `markdown_block` chunks placed by `chunk_starting_offset`, or a `workflow_block` patched by JSON-Patch `diff_block`s
  - sources in `web_result_block.web_results`, the prompt in `query_str`
  - `[n]` markers become `[[cite:URL]]`

  This reading follows `henrique-coder/perplexity-webui-scraper`. Beware: the account-wide GraphQL sidebar calls match the broad capture pattern.
- **Grok.** grok.com moved chat to a WebSocket gateway, `wss://grok.com/ws/mgw/`. Events: `conversation.item.create`, `response.chunk`, `response.output_text.delta`, `response.search.result`, `response.done`. The adapter folds the frames into the old REST node shape. Sources: `anojndr/grok.com-to-openai` (`grok_gateway.py`) and `stabey/Aether-upstream-fork`.

## Real-run history

All runs are the owner's, on Windows Chrome 153. Captured counts are per prompt × engine.

| Build | Result | What it exposed | Fixed in |
|---|---|---|---|
| 0.38 / 0.39 | 3/80, then 3/80 | Almost all "tab reloaded repeatedly": the engine's own post-submit navigation was read as a lost prompt | `ea8adc7` |
| 0.40 / 0.41 | 12/40, all failures bare `timeout` | Every engine died at about 5 minutes, which is Chrome's hidden-tab timer throttling. The prompt lists also jumped to the top during runs | 0.42 (`bf49c5c`) |
| 0.42 | "35/40" (inflated) | Phantom turns completed prompts that were never asked. The 64 MiB export failure. Perplexity's stream was unreadable. Grok "page script not responding" | 0.43 (`215f04a`, `4d14c4b`) |
| 0.43 | **27/40**: ChatGPT 10, Perplexity 10, Gemini 7, **Grok 0** | Gemini got up to 9 identical sends per prompt. Duplicate captures skewed metrics. Grok tabs never answered the probe | 0.44 (`fe31348`) |
| 0.45.3 | **25/40**: ChatGPT 10, Perplexity 10, Gemini 5, **Grok 0** | All 15 failures "Chrome froze the tab", each ~60s after the page stopped loading. Every Grok turn bounced `grok.com/?q=…` → `/tos-gate` → bare `grok.com/`, losing the prompt | 0.45.4 |
| 0.45.4 | **10/20** (Gemini + Grok only): Gemini **10**, Grok 0 | The freeze fix held (Gemini 5 → 10). Every Grok turn read `composer … sent:url` with nothing typed: the `/tos-gate` hop happens in the same document and counted as a send | 0.45.5 |
| 0.45.5 / 0.46.0 | not run yet | | |

## Open problems, in priority order

1. **Grok has never captured an answer in a real run.**
   - **v0.45.3 export.** Tab logs read `… 6.9s:L,grok.com/tos-gate 7.0s:C 7.1s:L,grok.com/ … 67.5s:frozen`.
   - **v0.45.4 export (the real cause).** Every turn's page trace read `composer … sent:url` with no `typed`, and the tab log put `sent` at the instant of the `/tos-gate` hop. The hop is a **same-document** route change: the submit loop's "path changed and got longer = sent" rule fired on it during the native-`?q=` grace period, so nothing was ever typed. 0.45.4's cross-document `loader-claim` (below) was built on the wrong reading of the tab log and never engaged: `L` entries don't distinguish same-document route changes from page loads.
   - **Fixed in 0.45.5**, from outside evidence rather than our own code:
     - **grok-brain** (github.com/ops120/grok-brain, `references/site-map.md` and `scripts/grb/src/site.mjs`, selectors verified on the live site 2026-09) and four open-source multi-AI extensions (PromptCast, Mosaic, GenAIPromptExtension, Parallel AI) agree that the composer is a Tiptap/ProseMirror contenteditable in `[data-testid="chat-input"]`, and that the send control is `[data-testid="chat-submit"]`, labelled "Submit".
     - The page also has a hidden `aria-hidden` textarea with an "Ask Grok…" placeholder, which was our first composer match. `pick()` now skips aria-hidden and unlaid-out elements.
     - The URL "sent" signal needs a conversation path (`/c/<id>`, `/app/<id>`, `/search/…`), and only counts after the script has typed.
     - `/tos-gate` that doesn't clear within ~10s gives up with "accept Grok's updated terms". It never clicks accept for the owner.
     - The DOM harvester reads `.message-bubble` outside `[data-testid="user-message"]`.
     - Tests: `prompt-submit` ("Grok: the app hops through /tos-gate…"), `dom-harvest-multiturn` (today's layout).
   - **Still unproven: capture.** grok-brain records the answer on `/rest/app-chat/conversations/…`, which `GROK_RE` already intercepts, as well as the WebSocket gateway. If the next run sends Grok prompts but captures nothing, look in `unreadable/`.
   - **Watch for:** grok-brain notes that opening grok.com can restore the last conversation. Our tab stays on `/` after the hop, so it isn't handled; if Grok answers look like follow-ups, click `[data-testid="new-chat"]` first.
   - **`loader-claim` (0.45.4).** A page without markers in a run's tab asks for its unsent turn. It is kept because it covers real reloads, but it was not what Grok needed.
   - **About 0.45.2.** It spotted the `/tos-gate` hop, but reloaded the tab on every Grok address change, re-sending healthy turns; 0.45.3 undid it (`test/grok-navigation-timeout.test.mjs`).
2. **Chrome froze every turn still waiting at about a minute (v0.45.3: 5 Gemini, 10 Grok).**
   - **Why.** Chromium calls a page that never goes quiet "loaded" at most one minute after it stops loading (`kWaitingForIdleTimeout` in `page_load_tracker_decorator.h`); a hidden tab is freezable from then unless something exempts it. Holding a Web Lock does (`CannotFreezeReason::kHoldingWebLock`). The turn's lock was released when the post-send watch ended, a minute after the send.
   - **Fixed in 0.45.4.** The lock is held until the turn gives up, the page goes away, or 5 minutes pass (longer than any turn). `prompt-submit` checks it is still held after the post-send watch ends.
   - **Confirmed by the v0.45.4 run:** Gemini 10/10 (from 5/10), every turn 12–16s, no freezes.
3. **ChatGPT pipeline labels.** These are not a bug: current traffic doesn't carry them. Captures from 21 May to 21 July 2026 do, and pick them up via Reprocess all.
4. **Freeze coverage.** Chrome's actual freeze decision can't be exercised in the harness. The Web Lock is tested as held for the right span, not as preventing a freeze; Chromium's source is the evidence it does.

**When the next export arrives:** read `unreadable/` and the per-turn trace and context for every failed turn. The tab log (`| tab:` in the trace) now also records `claimed`, `claim:sent`, `claim:refused` and `sent`. Tie each fix to what the export shows.

## Feature backlog

The owner asked for these after the Peec AI and Konitzny articles. **1 and 2 are built (first versions, 0.45.2–0.45.3)**; confirm with the owner before starting the next.

1. **Title vs search-query match.** In Ahrefs' 1.4M-prompt study, cited pages' titles matched ChatGPT's hidden search queries more closely than uncited ones (0.602 vs 0.484). Fan-out queries are in `record.fanout`, and sources have outcome `fetched` or `cited`. **Built:** Analyze tags a read-only source "title mismatch" when its title shares no meaningful word with any fan-out query (`titleMatchesQueries` in `src/lib/fanout.js`; plurals folded, filler words and `site:` ignored). Word overlap, not semantic similarity, so it flags only the clear case.
2. **Fetched → cited rate per domain.** ChatGPT cites about half of what it retrieves, and Reddit is read but rarely cited. **Built:** "Cited %" in Source Domains = answers citing the domain ÷ answers it appeared in (`citedRate` in `src/lib/sources.js`, glossary `citedRate`). Counted per answer on both sides, never citations ÷ pages.
3. **Source freshness.** Labrador has separate news indexes (last day, last 7 days, older). Search results carry `pub_date`, kept as `pubDate`. Show the age of cited sources.
4. **Local listings considered vs shown.** ChatGPT's `raw_search_entities` lists the local businesses it considered. The adapter extracts only the displayed `local_business` entities (supplier b1) today.
5. **Fast vs thinking mode.** Thinking-mode (`system2-*`) engines reach Reddit, PDFs and YouTube. A campaign option could run ChatGPT in Thinking mode to compare.
6. **Shopping experiments.** Surface the recorded A/B flag when a product answer came from one of the index experiments, for example `prefer-index-over-serp-v3`.

**Research used.** The owner pasted both Peec articles because peec.ai is blocked from the sandbox.

- Peec AI, "ChatGPT built its own search index"
- David Konitzny, "The Complete List: Every Search Engine Hidden Inside ChatGPT's Retrieval Leak" (Peec AI, 17 Sep 2026): 69 engines, 47 internal and 22 external
- RESONEO, think.resoneo.com/chatgpt-retrieval
- Search Engine Land on hidden pipelines and the retrieval stack
- suganthan.com, "How ChatGPT picks sources" part 2
- Ahrefs, "Why ChatGPT cites pages"
- `nkindschi-ld/seo-wiki` PR #1, the registry

## Environment notes for cloud agents

- **Blocked by the egress proxy:** peec.ai, searchengineland.com, suganthan.com, dev.to, grok.com and others.
- **Reachable:** WebSearch works, and so do github.com and raw.githubusercontent.com. Open-source clients of the engines' endpoints are the most reliable outside evidence.
- **Chromium** is preinstalled for Playwright at `/opt/pw-browsers`. Don't run `playwright install` there.
