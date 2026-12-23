# Chrome Web Store listing — CitoSkeleton 1.4.0

Everything the Chrome Web Store developer dashboard asks for, in the order the dashboard asks for it, ready to paste. Checked against `manifest.json`, `_locales/en/messages.json`, `store/PRIVACY.md` and the code on 23 December 2026.

- **Upload:** `dist/citoskeleton-1.4.0-chrome.zip`, built with `CITO_API_BASE=https://citoskeleton-api.vercel.app node scripts/build-store.mjs`. Never a zip of the whole repository.
- **Images:** real screenshots in `store/screenshots/` (1280×800, made-up brands only) and the full-size logo in `store/brand/`. Prompts to make the promo tiles and framed screenshots are in `store/IMAGE-PROMPTS.md`.
- **Must do before submitting:** bring the public privacy page up to date with `store/PRIVACY.md` (see "Privacy policy URL" below).

---

## 1. Package tab

Upload the zip. The dashboard reads the name, version (1.4.0), summary and icons from it.

## 2. Store listing tab

### Name
CitoSkeleton

(Read from `_locales/en/messages.json`. 12 characters; the store allows 75.)

### Summary
Already in the package (`appDesc`, 117 of 132 characters). It names no engine: the 1.2.0 submission was rejected for keyword spam (11 Dec 2026, "Yellow Argon") over the repeated list of engine names.

> See the searches, sources and brands behind AI answers, and track your brand's AI visibility. Local-only, no account.

### Description

Paste everything between the two lines. Plain text: the store does not render Markdown, so section titles are in capitals and lists use "•".

---

CitoSkeleton shows you what happens behind an AI answer. It works with ChatGPT, Gemini, Perplexity and Grok, and with the AI answers in Google Search. When one of them answers a question, CitoSkeleton records the searches the engine ran, the pages it read, the pages it cited, and the brands it named, in the order it named them.

It works inside your own browser, on the answers your browser already receives. There is no account to create, and everything it captures stays on your computer.

WHO IT IS FOR
• Marketers and brand teams who want to know whether AI assistants recommend them, and who they recommend instead
• SEO specialists who need evidence of which sites AI engines trust
• Agencies that report AI visibility to clients
• Content teams deciding what to write so it gets cited

ANALYZE ONE ANSWER
Ask a question on any supported engine as you normally would. Open CitoSkeleton and you see:
• The answer exactly as the engine showed it, with brands and citations highlighted
• Every brand mentioned, in the order it was named, and whether a cited page backs it
• Cited pages versus pages the engine only read: the gap between what an AI read and what it credited
• The engine's hidden searches (query fan-out) behind the answer, where the engine exposes them
• Products, prices, places and pictures shown in the answer
• Side by side: the same prompt across every engine you use

TRACK YOUR BRAND WITH CAMPAIGNS
Set your brand, your competitors, the engines and a list of prompts once. CitoSkeleton asks every prompt on every engine in tabs in your own browser, at a human pace, and builds a dashboard:
• Brand brief: finds the other names your brand is written as, its product lines and likely competitors, for you to check before the first run
• Visibility, share of voice and average position, per engine and over time
• Which sites and pages the engines cite, by platform and by kind of page (reviews, comparisons, best-of lists, forums, video)
• Head to head with each competitor, and what changed since the last run
• Intent layers: answers grouped by what the question was for (best-of, price, how-to, local and more), and who is named in each
• The searches each engine ran for each prompt
Every number shows how many answers it rests on, so you can tell a trend from a single answer.

FIND ANYTHING AGAIN
Every prompt you have asked, on every engine, grouped by day and searchable, including the searches the engines ran.

ASK YOUR DATA
Ask questions in plain words, such as "How visible is my brand in my latest campaign?" or "Which sites cite my rivals but not me?", and get answers worked out from your own captures, with the answers they came from linked. An optional AI model can run on your computer to reword replies; nothing you capture is sent anywhere.

SHARE AND EXPORT
Excel workbooks, CSV, PDF reports of one answer or a whole campaign, and a campaign file a colleague can open and run on their own computer.

PRIVACY
• No account, no tracking, no analytics
• Captured answers and campaigns stay in your browser's storage on your computer
• On Google Search, it reads only the AI answers, including the one at the top of your own web searches, and keeps it on your computer. Never ordinary results, and never in private windows
• The only thing that ever reaches CitoSkeleton's server is an email address, and only if you choose to give one for update news. You can remove it at any time.
Full privacy policy: https://www.oshwetank.com/tools/citoskeleton/privacy

GOOD TO KNOW
• Campaigns type prompts into the AI sites for you, using your own signed-in accounts. Keep runs to a sensible size: each engine's own terms of use apply to your account.
• Brand detection is tuned for English. The interface is also available in Spanish, Portuguese (Brazil), French, Hindi and Arabic (beta).
• New to it? A short guide opens on install, and About → Help & FAQ answers the common questions.

CitoSkeleton is an independent tool, not affiliated with or endorsed by any AI company. Product names belong to their owners.

---

(About 2,900 characters; the store allows 16,000.)

### Category
**Productivity → Tools.** (Developer Tools is the alternative; people looking for SEO and GEO tools usually browse Productivity.)

### Language
English. The interface also ships in Spanish, Portuguese (Brazil), French, Hindi and Arabic. Add those languages to the listing only once the description is translated; the summary in those locales is already in `_locales/`.

### Graphic assets

| Asset | Size | Required | File / how to make it |
|---|---|---|---|
| Store icon | 128×128 PNG | Yes | Taken from the package (`icons/icon128.png`): the logo shape on a transparent background, no box, about 88% of the square, as Chrome asks for round icons (85–90%) |
| Screenshots | 1280×800 PNG or JPEG, 1 to 5 | At least 1 | Real screens: `store/screenshots/`. Upload as they are, or framed with a headline using the prompts in `store/IMAGE-PROMPTS.md` |
| Small promo tile | 440×280 PNG or JPEG | Yes | `store/IMAGE-PROMPTS.md` → "Small promo tile" |
| Marquee promo tile | 1400×560 PNG or JPEG | No (needed to be featured) | `store/IMAGE-PROMPTS.md` → "Marquee promo tile" |
| Promo video | YouTube link | No | `docs/media/citoskeleton-tour.mp4` exists but shows the old logo; re-record before using |

**Screenshot order** (the first is the one people see first):

| # | File | Headline to use if you frame it |
|---|---|---|
| 1 | `01-analyze-answer.png` | See what AI engines say about your brand |
| 2 | `02-campaign-overview.png` | Track your AI visibility across six engines |
| 3 | `03-cited-vs-read.png` | Cited or only read: see which pages earn the credit |
| 4 | `05-fanout-searches.png` | The hidden searches behind every answer |
| 5 | `04-compare-engines.png` | One prompt, six engines, side by side |

Spare screens: `06-campaign-sources.png` (sites the engines trust), `07-prompts-and-fanouts.png`, `08-history.png` (every prompt, searchable), `09-ask.png` (Ask your data), `10-analyze-dark.png` and `11-campaign-dark.png` (dark theme).

The brands, domains and prompts in every screenshot are made up (Stridewell, Kestrel Run, runnerslab.org…). They were taken from the real extension (1.2.0) with Playwright; only the "Sample" banner and the Get started card were hidden. The small engine marks inside the screens are part of the real interface. Don't put other companies' logos in the framing around a screenshot.

### Additional fields

| Field | Value |
|---|---|
| Official URL | Leave empty unless the domain is verified in Google Search Console for this developer account |
| Homepage URL | https://www.oshwetank.com/tools/citoskeleton (the page the logo in the extension opens) |
| Support URL | The same page, or a contact page on it |
| Mature content | No |

## 3. Privacy practices tab

### Single purpose description

> CitoSkeleton shows how AI answer engines answer questions: the searches they run, the pages they read and cite, and the brands they name, and tracks a brand's visibility in those answers over time.

### Permission justifications

The dashboard shows one box per permission in the manifest. Paste the right-hand column.

| Permission | Justification |
|---|---|
| `storage` | Stores the user's settings, campaigns and run state on their computer. Nothing is synced or uploaded. |
| `unlimitedStorage` | Captured answers are kept locally in the browser. A campaign of several hundred answers, plus the optional on-device AI model, exceeds the default storage quota. |
| `tabs` | Opens the AI sites in tabs to run the prompts of a campaign the user starts, and finds the user's open AI-engine tabs to show whether capture works there. |
| `tabGroups` | Puts the tabs a campaign run opens into one group, so they don't mix with the user's own tabs. |
| `alarms` | Keeps a long campaign run going while the browser is open, and resumes it after a pause or restart. |
| `notifications` | Tells the user when a campaign run has finished, or when an AI engine's usage limit has paused it. |
| `cookies` | Before a campaign starts, checks that the user is signed in to each AI engine (only whether the engine's session cookie exists; its value is never stored or sent), so the run doesn't type prompts into a login page. |
| `scripting` | Types the "Continue in…" message the user chose into that AI site's chat box. If the user turns on "Read the cited pages" and grants site access, it also reads the text of a page an answer cited. |
| `offscreen` | Turns a cited page's HTML into text, and runs the optional on-device AI model, outside the service worker. |
| `languageModel` | Uses Chrome's built-in on-device AI (Gemini Nano), where the device has it, for the optional Ask features, instead of downloading a model. Nothing is sent to a server. |
| `favicon` | When the user turns site icons off (Settings → Display), shows site icons on the campaign board from Chrome's own favicon cache instead, with no network request. |
| Optional `webRequest` | Requested only if the user turns on Debug capture. Records the method, masked path, status and error of ChatGPT's own requests (`chatgpt.com/backend-api/*`) into a local debug log so a capture problem can be diagnosed. Never blocks or changes a request; the log stays on the computer. Off by default. |
| Optional host access to all sites (`<all_urls>`) | Never requested at install. (1) Brand brief: when the user presses "Build a brand brief", access to that one brand's website is requested, to read its home page for the names the brand uses; if the user then presses "Check rivals' sites", access to those competitors' sites only. (2) "Read the cited pages", off by default: requests access to all sites, to fetch the text of the pages an AI answer cited and see which brands they name; it skips addresses on the user's own computer or network. Both fetch without the user's cookies. |
| `incognito: "spanning"` | Lets a campaign run signed out in a private window when the user chooses "Run signed out" and allows the extension in incognito. Capture of the user's own Google searches is off in private windows. |

**Host permission justification** (one box covers chatgpt.com, chat.openai.com, gemini.google.com, perplexity.ai, www.perplexity.ai, grok.com, x.com and www.google.com):

> CitoSkeleton reads the AI answers these sites send to the user's browser, on these sites only, and types campaign prompts into them when the user runs a campaign. x.com is where Grok also runs. On www.google.com it reads only Google's AI answers: AI Mode pages, and the AI Overview box at the top of a results page, including on the first results page of the user's own searches, where it keeps the search words and the overview's text on the user's computer. It reads none of Google's ordinary results and no other Google page, does nothing in private windows, and stops while the user has paused capture. On chatgpt.com, after the user asks a question in a tab, it reads that one conversation the way ChatGPT's own page loads it, to record the answer; it never requests, reads or sends a sign-in token. Everything captured stays on the user's computer.

### Remote code

**No, I am not using remote code.**

> All code is in the package. The optional on-device AI downloads model weights (data, not code) from huggingface.co, run by the ONNX runtime bundled in the package. An optional Google Font is a stylesheet and a font file.

### Data usage

Tick these. Everything except the email address stays on the user's computer; declaring local handling is the safe choice and matches the privacy policy.

| Category | Tick | Why |
|---|---|---|
| Personally identifiable information | **Yes** | An email address, only if the user chooses to give one for update news. Sent over HTTPS to CitoSkeleton's server (Vercel), stored in Supabase, emails sent through Resend. |
| Website content | **Yes** | The text of AI answers, and the sources, searches and brands in them, from the AI sites listed above. Stored on the user's computer only. |
| Web history | **Yes (recommended)** | It keeps the user's own Google search words and the time of each search, with the AI Overview shown for it, on the user's computer. A reviewer can read that as browsing history, so declare it. |
| Authentication information | No | The sign-in check only looks at whether a session cookie exists; its value is never stored or sent. No token is read. |
| Health, Financial and payment, Personal communications, Location, User activity | No | Not collected. |

**Certify all three:**
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

### Privacy policy URL

https://www.oshwetank.com/tools/citoskeleton/privacy. **Needs doing for 1.4.0:** the page still carries the 1.2.0 text; it must say what `store/PRIVACY.md` says (site icons, and the brand brief reading websites) before this version is submitted. The policy's last section says contact details are on the store listing, so the listing must show a working contact (the developer email the dashboard asks you to verify).

## 4. Distribution tab

| Field | Value |
|---|---|
| Payments | Free (there are no payments in the extension) |
| Visibility | Public. Or Unlisted first, to check the live listing through its link before anyone can find it |
| Regions | All regions |

## 5. Account and trader status

- **Developer contact email:** verify it in the dashboard's Account tab; the store shows it on the listing.
- **Trader declaration (EU Digital Services Act):** the dashboard asks whether you act as a trader. Because the update emails include offers about CitoSkeleton, declaring yourself a trader is the cautious answer; that shows a business address and contact on the listing. Decide this yourself: it is a legal declaration.

## 6. Test instructions for the reviewer

Paste into the "Test instructions" box:

> No account or login is needed for CitoSkeleton itself.
> 1. After install, a short welcome guide opens; it can be skipped. Click the CitoSkeleton icon in the toolbar to open the panel. On first open one sample answer is loaded (labelled "Sample"), so Analyze and Dashboard show what a capture looks like. It can be removed in About → Data & tools.
> 2. For a live capture, open https://chatgpt.com in a new tab, signed in or signed out, and ask any question, for example "best running shoes for beginners". When the answer has finished, open the CitoSkeleton panel: Analyze shows that answer with the brands it named, the pages it cited and the searches it ran. The same works on gemini.google.com, perplexity.ai and grok.com, and with Google AI Mode.
> 3. Campaigns → New campaign: enter a brand, two competitors and two prompts, pick ChatGPT, and press Run (or "Run signed out" without an account). The extension opens ChatGPT in a tab, asks each prompt, and shows the campaign dashboard when the answers are in.
> 4. Everything stays in the browser. The only request to the developer's server is the optional email signup in the welcome guide, which can be skipped.

## Before you press Submit

1. Build the zip (command at the top) and upload `dist/citoskeleton-1.4.0-chrome.zip`.
2. Update the public privacy page to the 1.4.0 text, and paste the new `<all_urls>` justification in the Privacy practices tab.
3. Work through `store/MANUAL-TESTS.md` on a real machine with real accounts.
4. Make the small promo tile (required) from `store/IMAGE-PROMPTS.md`.
