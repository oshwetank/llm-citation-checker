# CitoSkeleton privacy policy

_Last updated: 23 December 2026 · applies to version 1.4.0_

CitoSkeleton is a browser extension that shows how AI answer engines (ChatGPT, Gemini, Perplexity, Grok, and Google's AI Mode and AI Overviews) answer questions: the searches they run, the pages they read and cite, and the brands they name. This policy says what it handles, where that goes, and what you control.

## The short version

Everything CitoSkeleton captures stays in your browser, on your computer. There is no account, no tracking and no analytics. CitoSkeleton does not sell your data.

The one thing that leaves your computer is an email address, and only if you choose to give one for update news. It goes to CitoSkeleton's server, is used only to email you about CitoSkeleton, and you can stop the emails at any time. Details are in "Your email address" below.

## What CitoSkeleton handles

- **Answers from AI engines.** When you use ChatGPT, Gemini, Perplexity or Grok, CitoSkeleton reads the answer your browser receives on those sites: the prompt you asked, the answer text, the sources and searches in it, and the brands named.
- **Google's AI answers.** On Google, CitoSkeleton reads AI Mode answers, and the AI Overview box at the top of a results page. That includes the first results page of your own Google web searches: it keeps your search words and the overview's text, or a note that no overview showed, so you can see what Google's AI said for the searches you make. Like everything else here, this stays on your computer. It is not done in private (incognito) windows, it stops while capture is paused (the Capturing switch at the top of the panel), and it reads none of Google's ordinary results and no other Google page. Apart from these AI engines, CitoSkeleton reads a website only when you ask it to, through the brand brief or "Read the cited pages", and only after you allow it in Chrome; both are described below.
- **Your campaigns.** The brand, competitors, prompts and settings you enter.
- **Brand briefs, only if you build one.** The brand's other names, its product lines and its competitors, found on the brand's website and in the AI engines' replies. The replies themselves are not kept as answers. The findings are kept for up to 90 days so your next campaign for that brand can start from them, and are deleted sooner if you permanently delete the brand's last campaign or clear all data.
- **Whether you're signed in to an engine.** Before a campaign runs, CitoSkeleton checks that a sign-in cookie exists for each engine, so a run doesn't type prompts into a login page. It never stores or sends the cookie's value.
- **Your email address, only if you give it** for news about updates and offers: in the welcome guide, or in About → Settings → Email for updates. This is the one item sent to CitoSkeleton's server; see "Your email address" below.

## Where it is kept

Your captured answers and campaigns are kept in your browser's own storage on your computer (IndexedDB and extension storage). They are not uploaded anywhere. The email address is the one exception, described below. Uninstalling CitoSkeleton deletes all of it, and About → Data & tools lets you export or delete it at any time.

## When CitoSkeleton connects to the internet

CitoSkeleton makes no network requests of its own, except in these cases:

- **A ChatGPT question you just asked:** once ChatGPT has answered a question you asked in a tab, CitoSkeleton reads that one conversation from chatgpt.com, from that tab, the same way ChatGPT's own page loads it to show it to you: with the cookies your browser already sends to chatgpt.com and the device and account identifiers ChatGPT's page sends. It asks for, reads and sends no sign-in token. This is how the answer is recorded when the page itself can't be read (for example when another extension takes over the page's connections). It reads only the conversation you just asked in, only until that answer is recorded, and the request goes to chatgpt.com and nowhere else. An old conversation you merely open is never read.

- **Site and brand icons** (on unless you turn them off in Settings → Display): to draw the icon beside a cited site or a named brand, your browser asks Google's icon service (gstatic.com) for that site's icon, the same service the AI pages use to show those icons. Google sees the site's address in that request; nothing else is sent.

The rest happen only when you turn them on:

- **Read the cited pages** (off by default): it fetches the pages an answer cited, without your cookies, to see which brands they name. It skips addresses on your own computer or local network.
- **Brand brief** (only when you press "Build a brand brief"): it reads the home page of your brand's website, after Chrome asks you to allow that one site, and, if you press "Check rivals' sites", the home pages of the competitors it found, after Chrome asks again. No cookies are sent. It also asks one question about the brand, with its name, website and the competitors you entered, in the AI engines you pick, in tabs in your browser with your own accounts. ChatGPT is asked in a temporary chat, or in an ordinary chat if that gets no reply; in the other engines the question stays in your chat history there. Chrome remembers the sites you allowed until you remove them in the extension's site access settings.
- **On-device AI** (off until you turn it on): it downloads the model's files once from huggingface.co. The model then runs on your computer; your captures are never sent.
- **Email for updates** (only if you give an address): the address is sent over HTTPS to CitoSkeleton's server (citoskeleton-api.vercel.app), together with a note that you agreed to be emailed and whether you gave it in the welcome guide or in Settings. If you press Remove in Settings, the extension asks the server to stop emailing you.
- **A Google Font** (only if you pick one in Settings → Display): your browser asks fonts.googleapis.com for that font, and Google sees that request.
- **Campaign runs:** CitoSkeleton opens the AI sites in tabs in your browser and asks your prompts there, as you would yourself.
- **"Continue in…":** when you choose to send your data to another AI's chat, it is typed into that site's chat box, in a tab you see.

## Your email address

You never have to give one. If you do:

- **What we keep.** The address, the fact that you agreed to be emailed, which screen you gave it on, and the dates. We also keep a random code that lets only you unsubscribe.
- **Why.** To send you a welcome email, news of new versions and features, what you can do with CitoSkeleton, the occasional seasonal greeting, and offers about CitoSkeleton. Nothing else. We do not sell it, rent it or use it for advertising, and we do not give it to anyone to market their own products.
- **Who handles it for us.** Only the developer can read the list of addresses. Three services handle it on our behalf, and only to run this: Supabase (the database, hosted in Mumbai, India), Vercel (hosts the server and keeps ordinary request logs) and Resend (sends the emails, so it sees your address, each message and whether it was delivered). They may handle it in other countries, including the United States.
- **The emails.** Every marketing email has an Unsubscribe link, works with your mail app's own Unsubscribe button, and shows the sender's postal address. Our emails contain no tracking pixels of our own.
- **Stopping.** Unsubscribe from any email, or press Remove in About → Settings → Email for updates. It takes effect straight away. A message that bounces or is reported as spam also stops further emails to that address.
- **How long we keep it.** While you are subscribed. After you unsubscribe we keep the address, marked as unsubscribed, so that we never email you again by mistake, until you ask us to delete it. We keep a log of each send: the date, the subject and how many people it went to, never their addresses.
- **Your rights.** You can ask for a copy of what we hold about you, ask us to correct it, ask us to delete it, and withdraw your consent at any time, as laws such as the EU's GDPR and India's Digital Personal Data Protection Act provide. Use the contact details below.

## Sharing

A campaign is shared only when you choose to: it is saved as a file you send yourself. Sign-in, accounts and uploading campaigns to a server are not part of this version. Apart from the email address above, nothing reaches CitoSkeleton's server.

## Children

CitoSkeleton is not directed at children under 13 and does not knowingly collect their information.

## Changes

If this policy changes, the new version will be published at the same address with a new date, and noted in the extension's What's new.

## Contact

Questions about privacy, or a request to see, correct or delete your email address: use the contact details on the CitoSkeleton store listing, or the developer's site linked from the extension (About).
