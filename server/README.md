# CitoSkeleton server

These are the accounts, update emails and shared campaigns for the extension, added in 0.82.0. The server runs on Vercel functions, with Node 20 and no npm dependencies, in front of Supabase (Postgres, Auth and Storage).

The extension works without it. Until `src/lib/cloudConfig.js` is filled in:
- campaigns are shared as `.cito` files;
- update emails stay on the computer that collected them;
- Settings says "Accounts aren't switched on yet".

## What it does

| Endpoint | Who | What |
|---|---|---|
| `POST /api/subscribe` | anyone | Takes an email for update news. Checks the address shape, refuses burner inboxes, and checks the domain has an MX record. Returns an unsubscribe token. |
| `POST /api/unsubscribe` | holder of the token | Stops update news. |
| `GET/POST /api/profile` | signed in | Reads or sets the display name shown on shared campaigns. |
| `POST /api/share` | signed in | Starts a share and returns a 10-character code plus a one-time upload address. The extension uploads the file straight to storage, then confirms with `?done=1`. |
| `GET /api/share?code=` | signed in | Returns a short-lived download address for that campaign. |
| `GET /api/share` | signed in | Lists what I've shared. |
| `DELETE /api/share?code=` | the owner | Stops sharing and deletes the file. |

Sign-in is Supabase Auth with an emailed code, and it has no password. The extension calls Supabase's `/auth/v1/otp` and `/auth/v1/verify` directly with the public anon key. Everything else goes through these functions, which hold the service key.

Files go straight to Storage because a Vercel function accepts at most 4.5 MB per request, and a campaign can be up to 25 MB.

The limits:
- 25 MB per campaign;
- 50 live shares per person;
- shares expire after 90 days.

## Set it up (the owner's steps)

1. **Supabase.** Create a project at supabase.com.
   - In **SQL editor**, run `supabase/schema.sql`.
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

**Not built yet:** the `GET /u` one-click unsubscribe page and `POST` handler that the links point to, the code that sends `welcome` after a subscription, and a way for the owner to send an `update` to everyone subscribed. Until they exist, don't send marketing mail: the links would go nowhere.

## Privacy

- Nothing is sent until someone signs in, shares a campaign, opens a code, or leaves an email for updates.
- Captures are never sent, only a campaign someone chose to share.
- Subscriber emails are readable only with the service key, so only by the developer. They are never sold or shared with third parties.

## Tests

`node test/server-api.test.mjs` from the repository root calls each handler with Supabase, DNS and the clock stubbed (`lib/deps.js`). It needs no network.
