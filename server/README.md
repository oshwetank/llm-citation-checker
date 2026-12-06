# CitoSkeleton server

These are the accounts, update emails and shared campaigns for the extension, added in 0.82.0. The server runs on Vercel functions, with Node 20 and no npm dependencies, in front of Supabase (Postgres, Auth and Storage).

The extension works without it. Until `src/lib/cloudConfig.js` is filled in:
- campaigns are shared as `.cito` files;
- update emails stay on the computer that collected them;
- Settings says "Accounts aren't switched on yet".

## What it does

| Endpoint | Who | What |
|---|---|---|
| `POST /api/subscribe` | anyone | Takes an email for update news. Checks the address shape, refuses burner inboxes (about 10,000 domains, `lib/disposableDomains.js`), checks the domain has an MX record and that its mail servers don't belong to a throwaway service. Returns an unsubscribe token. |
| `POST /api/unsubscribe` | holder of the token | Stops update news. |
| `GET/POST /api/profile` | signed in | Reads or sets the display name shown on shared campaigns. |
| `POST /api/share` | signed in | Starts a share and returns a 10-character code plus a one-time upload address. The extension uploads the file straight to storage, then confirms with `?done=1`. |
| `GET /api/share?code=` | signed in | Returns a short-lived download address for that campaign. |
| `GET /api/share` | signed in | Lists what I've shared. |
| `DELETE /api/share?code=` | the owner | Stops sharing and deletes the file. |
| `GET /u?e=&t=` | anyone with the link | The unsubscribe link in every marketing email: a page with one button. A GET changes nothing (mail scanners open links). |
| `POST /u?e=&t=` | the page's button, or the inbox's one-click "Unsubscribe" (`List-Unsubscribe=One-Click`, RFC 8058) | Unsubscribes. Plain `200` for one-click, a page for the button. |
| `POST /api/send-update` | the owner (`Authorization: Bearer $SEND_ADMIN_KEY`) | Sends a "what's new" mail to `testTo` or `all`. **A dry run unless the body says `"dryRun": false`.** |
| `POST /api/mail-events` | Resend (Svix-signed) | A hard bounce or spam complaint unsubscribes the address. |

After `/api/subscribe` succeeds, the welcome mail goes out once per consent (`subscribers.welcome_sent_at`). A failed send never fails the subscription. A repeat subscribe keeps the token, so earlier links keep working; someone who unsubscribed and signs up again gets a new token and a new welcome.

Sign-in is Supabase Auth with an emailed code, and it has no password. The extension calls Supabase's `/auth/v1/otp` and `/auth/v1/verify` directly with the public anon key. Everything else goes through these functions, which hold the service key.

Files go straight to Storage because a Vercel function accepts at most 4.5 MB per request, and a campaign can be up to 25 MB.

The limits:
- 25 MB per campaign;
- 50 live shares per person;
- shares expire after 90 days.

## Set it up (the owner's steps)

1. **Supabase.** Create a project at supabase.com.
   - In **SQL editor**, run `supabase/schema.sql`. It is safe to run again; re-run it after pulling changes to it (Dec 2026 added `welcome_sent_at` and `mail_log`).
   - In **Authentication → Providers → Email**, keep Email on and turn on "Confirm email".
   - In **Authentication → Email templates**, paste `email/built/sign-in-code.html` into **both** **Confirm signup** and **Magic link**, with the subject from `sign-in-code.subject.txt`. The extension asks for the 6-digit code, not a link, and calls `/otp` with `create_user: true`, so a first-time person gets *Confirm signup* and everyone after gets *Magic link*. Fill the code into only one and half your people see a link that does nothing. Build the file with your deployed address first, so its pictures load: `EMAIL_ASSET_BASE=https://<your deployment> node scripts/build-email.mjs --out <folder>`.
   - **Authentication → URL configuration:** set **Site URL** to the deployment (it is `http://localhost:3000` until you do).
   - **Authentication → SMTP:** set up a custom sender (see "Email" below). Supabase's built-in sender allows about 2 messages an hour, which is why sign-in fails for the third person.
2. **Vercel.** Create a project from this repository with **Root directory** `server`. The framework preset is "Other", with no build command.
3. **Environment variables** (Vercel → Settings → Environment Variables):
   - `SUPABASE_URL`: `https://<project>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY`: from Supabase → Settings → API. Keep it secret: it never goes into the extension.
   - `EXTENSION_IDS` (optional, recommended): the Chrome Web Store id, so only the published extension is answered. Unpacked copies have other ids; leave it empty while testing.
   - `ALLOWED_ORIGINS` (optional): web origins allowed too, comma-separated.
   - Sending (all needed before any marketing mail goes out; until then `/api/subscribe` saves the address and sends nothing):
     - `RESEND_API_KEY`: from Resend. Secret.
     - `MAIL_FROM`: `CitoSkeleton <hello@mail.<your domain>>`, on the domain verified in Resend.
     - `MAIL_REPLY_TO`: an inbox someone reads. Also shown as "Contact us".
     - `MAIL_POSTAL_ADDRESS`: the sender's postal address, printed in every footer (CAN-SPAM).
     - `PUBLIC_BASE`: this deployment's own `https` address, no trailing slash. Pictures and `/u` links are built from it.
     - `SEND_ADMIN_KEY`: a long random string (24+ characters) only the owner has. Authorises `/api/send-update`. Secret.
     - `RESEND_WEBHOOK_SECRET`: the `whsec_…` secret of the webhook in Resend → Webhooks (endpoint `<PUBLIC_BASE>/api/mail-events`, events `email.bounced`, `email.complained`). Secret.
     - `MAIL_PRIVACY_URL`, `MAIL_CTA_URL` (optional): the footer's Privacy link and the welcome button's link (the Web Store page, say).
4. **Deploy**, then fill in `src/lib/cloudConfig.js`:
   - `apiBase`: the Vercel address;
   - `supabaseUrl`;
   - `supabaseAnonKey`: Settings → API → anon public.

   Reload the extension.

## Email

All the mail is built by `email/` (no dependencies), from one shell in `email/layout.js` and the messages in `email/templates.js`:

| Template | Kind | Sent by | Unsubscribe |
|---|---|---|---|
| `signInCode` | Transactional | Supabase Auth, pasted into the dashboard | None: a code someone just asked for isn't a mailing list |
| `welcome` | Marketing | this server, after `/api/subscribe` | Required |
| `update` | Marketing | this server, when the owner sends news | Required |

How it's built: nested tables and inline styles with a 600 px column, a button that is a real button in Outlook (VML), a hidden preheader, light and dark colours, absolute `https` pictures with alt text and fixed sizes (`public/email/` is served by Vercel), a plain-text twin of every message, and a footer that says who sent it, why, how to stop, and the sender's postal address.

`render(name, vars)` refuses to build a marketing message without an `https` unsubscribe link and a postal address. It also returns the `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers that Gmail and Yahoo require of anyone sending in volume.

Look at them: `node scripts/build-email.mjs` writes `email/built/*.html`; open one in a browser. The committed build uses made-up values; `test/email-templates.test.mjs` fails if it is out of date.

**Sending needs a domain you control**, with SPF, DKIM and DMARC records set at the sender (Resend, Postmark, Amazon SES or similar) and the same sender used for Supabase's SMTP. Without them most messages go to spam. Use a subdomain such as `mail.<your domain>` so it can't hurt the main domain's reputation.

**Sending** (Dec 2026) goes through `lib/mailer.js`, Resend's HTTPS API with `fetch` and no SDK. Every message has an HTML and a text part; every marketing message has the person's own `/u` link and the `List-Unsubscribe` headers. `/api/send-update` sends in batches of 50 and writes one `mail_log` row per send (template, subject, counts, never an address or a body).

Sending an update, from a terminal (keep the key in an env var, never in a file):

```bash
curl -X POST "$BASE/api/send-update" -H "authorization: Bearer $SEND_ADMIN_KEY" -H "content-type: application/json" \
  -d '{"version":"1.2.0","headline":"…","intro":"…","items":[{"title":"…","text":"…"}],"testTo":"you@example.com"}'
# → a dry run: count and text preview. Add "dryRun": false to send. Then "all": true instead of testTo.
```

Not verified on Vercel itself yet: that `/api/mail-events` gets the raw request body (it reads the stream before touching `req.body`; the signature check fails if the platform has already re-serialised it). Resend's "Send test event" will show it.

## Privacy

- Nothing is sent until someone signs in, shares a campaign, opens a code, or leaves an email for updates.
- Captures are never sent, only a campaign someone chose to share.
- Subscriber emails are readable only with the service key, so only by the developer. They are never sold or shared with third parties.

## Tests

`node test/server-api.test.mjs` and `node test/server-mail.test.mjs` from the repository root call each handler with Supabase, Resend, DNS and the clock stubbed (`lib/deps.js`). They need no network.
