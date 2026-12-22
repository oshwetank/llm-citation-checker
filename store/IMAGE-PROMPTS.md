# CitoSkeleton listing images: prompts and recipes

Prompts for every image the Chrome Web Store listing uses, plus the GitHub and social images. Each one says exactly what to attach, what the image must contain, the words on it, and what must not appear.

Files these prompts use:

- **Logo:** `store/brand/citoskeleton-logo-1024.png` (transparent background, 1024×1024)
- **Screenshots:** `store/screenshots/*.png` (real 1.2.0 screens, 1280×800, made-up brands only)

---

## Read this first: the two ways to make them

**Route A (recommended): AI makes the background, you place the real screenshot.**
Image generators redraw interface text as gibberish and invent buttons that don't exist. The Chrome Web Store asks for screenshots that show the real product. So for every image that contains the interface:
1. Generate only the background and empty frame with the prompt's "Background-only prompt".
2. In Canva, Figma or Photoshop, place the real screenshot file on top, unchanged, at the size given, then type the headline in Geist.

**Route B: one-shot generation with the screenshot attached.**
Tools that accept a reference image (ChatGPT image generation, Gemini, Midjourney with an image reference, Ideogram, Firefly) can use the full prompt with the screenshot and logo attached. Check the result closely: if a single word or number in the screen has changed, use Route A instead.

Paste the **Brand brief** below into the same message as any prompt, every time.

---

## Brand brief (paste with every prompt)

```
BRAND BRIEF — CitoSkeleton
Product: CitoSkeleton, a Chrome extension that shows what AI answer engines (ChatGPT, Gemini, Perplexity, Grok, Google AI Mode, Google AI Overviews) search, read, cite, and which brands they name. Used by marketers, SEO/GEO specialists and agencies. Everything stays on the user's computer.

Logo: use the attached logo file EXACTLY as supplied: a glossy rounded lens shape in a sky-blue to royal-blue to violet gradient, with a white branching tree inside ending in three white round nodes, and a small white ball at the bottom tip. Never redraw, restyle, recolour, crop, rotate or simplify it. Never put it inside a box, tile, square, circle, badge, frame or coloured background shape: the logo shape itself is the whole logo, placed directly on the background, like the ChatGPT logo. Keep clear space around it equal to a quarter of its height.

Colours (taken from the logo):
- Sky blue #199EEA
- Light highlight #5CB5EE
- Royal blue #2F4FDA
- Violet #7C3CE3
- App accent blue #0062CC
- Ink (text on light) #0F172A
- Deep navy background #0B1020 to #111833
- Off-white background #F7F8FC

Typography: Geist (free on Google Fonts). Headlines Geist Semibold or Bold, tight letter spacing (-1%). Supporting text Geist Regular. Wordmark "CitoSkeleton" in Geist Semibold, ink or white.

Style: clean, precise, modern SaaS; calm and confident, not playful. Soft depth: subtle gradients drawn from the logo colours, gentle shadows under screenshots, very light grain at most. Lots of empty space. Sharp, crisp edges, no blur on text or UI.

Never include: other companies' logos (no OpenAI, ChatGPT, Gemini, Google, Perplexity, Grok or X logos or marks), people, hands, laptops or phones with fake UI, robots, brains, glowing circuit boards, sparkles, emoji, stock-photo scenes, fake star ratings, "#1", "best", "free", award badges, invented numbers, invented features, lorem ipsum, watermarks, borders around the whole image, text smaller than readable at the final size.
```

---

## 1. Small promo tile — 440 × 280 (required)

Shown in store search results and category pages, often small. It must read at a glance: logo, name, one short line. No screenshot (too small to read).

**Prompt (variant A, dark):**
```
Create a 440×280 pixel Chrome Web Store small promo tile for CitoSkeleton, following the brand brief.
Background: deep navy (#0B1020 to #111833) with a soft, large radial glow of the logo's gradient (sky blue #199EEA into violet #7C3CE3) behind the logo, at low intensity, fading to the edges. No patterns, no shapes.
Left side, vertically centred: the attached CitoSkeleton logo, exactly as supplied, about 150 px tall, no box or background behind it.
Right of the logo, left-aligned, vertically centred as a block:
 - "CitoSkeleton" in Geist Semibold, white, about 38 px
 - below it, two short lines in Geist Regular, #C7D2FE, about 17 px: "See what AI engines cite," / "and which brands they name"
Margins at least 28 px on every side. Nothing else on the tile. Crisp text, high contrast, must stay readable when shown at half size.
```

**Prompt (variant B, light):**
```
Same layout as variant A, on an off-white background (#F7F8FC) with a very faint gradient wash of #5CB5EE at 8% opacity in the top-left corner fading out. "CitoSkeleton" in Geist Semibold #0F172A; the two lines in Geist Regular #334155. The logo exactly as supplied, no box, with a soft shadow beneath it (8% black, 12 px blur, 4 px down).
```

**Background-only prompt (Route A):**
```
440×280 background, deep navy #0B1020 to #111833, with one soft radial glow mixing sky blue #199EEA and violet #7C3CE3 at about 25% intensity, centred at 30% from the left. Empty: no text, no logo, no shapes, no patterns.
```

**Check:** shrink it to 220×140; the name and first line must still be legible and the logo must not turn into a blob.

---

## 2. Marquee promo tile — 1400 × 560 (optional; needed to be featured)

**Prompt:**
```
Create a 1400×560 Chrome Web Store marquee banner for CitoSkeleton, following the brand brief.
Background: deep navy #0B1020 with a broad, soft diagonal light from the logo gradient (sky blue #199EEA top-left to violet #7C3CE3 bottom-right) at low intensity, plus a very subtle fine dot grid at 4% opacity on the right half only.
Left 45% (text block, left-aligned, vertically centred, 96 px from the left edge):
 - the attached logo exactly as supplied, 88 px tall, no box, with the word "CitoSkeleton" to its right in Geist Semibold white 40 px
 - 32 px below: headline in Geist Bold, white, 56 px, two lines: "See what AI engines" / "say about your brand"
 - 20 px below: Geist Regular #C7D2FE 22 px, two lines: "The searches they run, the pages they cite," / "and who they recommend. On your own computer."
Right 55%: the attached screenshot (02-campaign-overview.png) shown at about 760 px wide, flat (not tilted or rotated), with 14 px rounded corners, a thin 1 px border of white at 10% opacity and a large soft shadow (35% black, 60 px blur). Let it run off the right and bottom edges by about 80 px, as if the window continues. Do not redraw or alter anything inside the screenshot.
No other elements.
```

**Background-only prompt:** the first two sentences of the prompt above, ending with "Empty: no text, no logo, no screenshot."

**Recipe:** place `store/screenshots/02-campaign-overview.png` at 760×475, rounded corners 14 px, shadow as described.

---

## 3–7. Framed store screenshots — 1280 × 800 each (up to 5)

The store accepts the raw screenshots as they are; framing them with a headline usually converts better. Keep one design for all five so the gallery looks like a set.

**Shared frame prompt (use for each of the five, changing only the three lines marked ◆):**
```
Create a 1280×800 Chrome Web Store screenshot for CitoSkeleton, following the brand brief.
Background: off-white #F7F8FC with a soft gradient wash in the top-right corner made of #5CB5EE and #7C3CE3 at about 10% opacity. No patterns.
Top area, centred, 48 px from the top:
 ◆ Headline in Geist Bold #0F172A, 44 px: "<HEADLINE>"
 ◆ Sub-line in Geist Regular #475569, 22 px, 14 px below the headline: "<SUBLINE>"
Bottom-left corner, 28 px from the edges: the attached logo exactly as supplied, 28 px tall, no box, with "CitoSkeleton" in Geist Semibold #0F172A 16 px beside it.
Centre: ◆ the attached screenshot "<FILE>", scaled to 1040 px wide (650 px tall), centred horizontally, its top 170 px from the top of the canvas, so its bottom runs off the canvas edge slightly. Rounded corners 12 px, 1 px border #E2E8F0, soft shadow (12% black, 40 px blur, 16 px down). Reproduce the screenshot pixel for pixel: do not redraw, retype, translate, crop or change any text, number, colour or element in it.
Nothing else in the image.
```

| # | File to attach | ◆ Headline | ◆ Sub-line |
|---|---|---|---|
| 1 | `01-analyze-answer.png` | See what AI engines say about your brand | Brands named, pages cited and searches run, for every answer |
| 2 | `02-campaign-overview.png` | Track your AI visibility across six engines | ChatGPT, Gemini, Perplexity, Grok, AI Mode and AI Overviews |
| 3 | `03-cited-vs-read.png` | Cited or only read? | See which pages earn the credit, and which brands they back |
| 4 | `05-fanout-searches.png` | The hidden searches behind every answer | Query fan-out: what the engine searched before it answered |
| 5 | `04-compare-engines.png` | One prompt, six engines, side by side | Where the engines agree, and where they don't |

Engine names in the sub-lines are plain text describing compatibility, which the store allows. Don't add their logos.

**Dark variant** (if you prefer a dark gallery, use the dark screenshots `10-analyze-dark.png` and `11-campaign-dark.png` for 1 and 2):
```
Same as the shared frame prompt, but background deep navy #0B1020 with the gradient wash at 18% opacity, headline white, sub-line #C7D2FE, wordmark white, screenshot border white at 10% opacity and shadow 40% black.
```

**Recipe (Route A):** generate the background once at 1280×800 with "off-white #F7F8FC with a soft gradient wash in the top-right corner made of #5CB5EE and #7C3CE3 at about 10% opacity, empty". In Canva/Figma: screenshot at 1040×650, x = 120, y = 170, radius 12, shadow; headline and sub-line centred; logo and wordmark bottom-left. Export PNG at exactly 1280×800, no transparency.

---

## 8. GitHub social preview — 1280 × 640

(GitHub → Settings → Social preview. Also works for LinkedIn and X link cards.)

```
Create a 1280×640 social preview image for CitoSkeleton, following the brand brief.
Background deep navy #0B1020 with the logo-gradient glow behind the logo.
Centred block: the attached logo exactly as supplied, 150 px tall, no box; below it "CitoSkeleton" in Geist Semibold white 64 px; below that, Geist Regular #C7D2FE 28 px: "AI visibility and query fan-out tracker for ChatGPT, Gemini, Perplexity, Grok and Google AI".
Keep everything inside the central 1200×560 (GitHub crops the edges). Nothing else.
```

## 9. LinkedIn / X post image — 1200 × 627

```
Create a 1200×627 post image for CitoSkeleton, following the brand brief.
Left 50%: logo exactly as supplied, 72 px, no box, with "CitoSkeleton" beside it; headline in Geist Bold white 48 px: "Which brands do AI engines recommend?"; sub-line Geist Regular #C7D2FE 22 px: "See the searches, the sources and the names behind every answer."
Right 50%: the attached screenshot 03-cited-vs-read.png at 560 px wide, rounded 12 px, soft shadow, unaltered, running off the right edge.
Background deep navy with a soft logo-gradient glow. Nothing else.
```

## 10. Product Hunt gallery — 1270 × 760

Use the shared frame prompt (section 3–7) with canvas 1270×760, screenshot 1000×625, headline 40 px. Same five headlines.

---

## Final checks for every image

1. Exact pixel size (the store rejects anything else). JPEG or 24-bit PNG, no transparency, for the store images.
2. The logo is the supplied file, not redrawn: same gradient, same tree, three nodes, white ball at the tip. No box, tile or circle behind it.
3. Every word and number inside a screenshot matches the original file. Zoom to 200% and compare.
4. No other company's logo anywhere outside the screenshot itself.
5. Headline spelling is exactly as written above.
6. Readable at half size (the small tile at 220×140).
7. Nothing claims what the product doesn't do: no "free forever", "#1", ratings, user counts or invented numbers.
