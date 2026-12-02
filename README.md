# Hanger — your wardrobe, styled

A web app that keeps your whole wardrobe, builds outfits from it, and helps you
shop by showing how every new piece would work with the clothes you already own.

## What it does

- **Wardrobe** – catalogue your clothes (upload a photo or pick a type + color; the
  main color is detected from photos automatically). See how many good outfit
  combinations your closet makes, your most versatile piece, pieces that don't match
  anything yet, and gaps worth filling.
- **Shop** – browse a catalog ranked by *"best for my wardrobe"*: each item shows how
  many new outfits it unlocks and how many of your pieces it pairs with. Open an item to
  see the actual outfits you'd wear it in, a buy verdict, and buttons to wishlist it or
  mark it bought (it moves into your wardrobe).
  **Add a find from any store** lets you enter something you spotted elsewhere
  (photo, price, link) and evaluate it the same way before buying.
- **Outfits** – an outfit generator with occasion (casual/smart/formal/sporty/street) and
  season filters, "build around this piece", shuffle, and a *mix in wishlist* toggle so you can
  see outfits that combine what you own with what you're thinking of buying.
- **Lookbook** – saved outfits, with a "wore it" counter.
- **Stylist** – learns your style from your wardrobe, saved outfits and wishlist (and, with the
  AI stylist, photos of looks you love), then names your style, shows your palette, picks shop
  items for you, suggests outfits and tells you what else to look for. It works on-device out of
  the box; with a server key it uses Claude for a much richer read.
- **Today & wear tracking** – a daily outfit that favours pieces you haven't worn lately; log
  what you wear, see cost per wear, a day-by-day history, and what's been sitting unworn.
- **Pack for a trip** – pick days, occasions and season; it chooses the fewest pieces that give
  a different outfit each day, with a checklist and a day-by-day plan.
- **Add several photos at once** – Claude reads each photo and fills in type, name, color, style
  and seasons for you to review (also on single photos).
- **Ask the stylist** – chat about your own clothes ("what do I wear to a May wedding?"); answers
  come with outfits from your wardrobe and, when relevant, pieces worth buying.
- **Make your own outfit** – pick each slot by hand and watch the score and reasons update.
- **Share an outfit** – save any outfit as a 1080×1350 image.
- **In the wash** – mark pieces as away so suggestions skip them; "All clean" brings them back.
- **Wardrobe stats** – color mix, category balance, value and wear.
- **Back up / restore** – the whole wardrobe, photos included, as one JSON file.
- **Live finds** – in Shop → *Live finds*, the server searches the live web for new pieces that fit
  your style, palette and wardrobe gaps (Claude with web search), within your budget and country.
  It checks automatically (daily, every 3 days or weekly) whenever the app is open or comes back to
  the foreground, never repeats a find, and sends you a notification when something new turns up.
  Finds work like any shop item: match stats, outfits, try-on and wishlist.
- **Virtual try-on** – "Try on" on any outfit, recommendation or shop item. It dresses a full-body
  photo of you (pose detection runs on your device with MediaPipe; the photo never leaves it) or an
  adjustable avatar, and you can swap pieces from your wardrobe, wishlist or the shop while trying
  things on. With a FASHN API key on the server, **Photoreal AI try-on** renders the outfit on you.

Everything is stored in your browser (localStorage). A sample wardrobe is loaded on first
open; "Clear everything" at the bottom of the Wardrobe tab starts fresh.

## How outfits are scored

`src/lib/outfits.ts` enumerates combinations (top + bottom or a dress, shoes, optional
outerwear and accessory) and scores each one on:

- **Color harmony** (`src/lib/colors.ts`) – fashion neutrals (black, white, grey, denim, navy,
  camel, olive…) go with everything; other colors score by hue relationship
  (tonal, analogous, complementary vs. clashing), and more than two loud colors is penalized.
- **Style coherence** – how many pieces share a style, with a penalty for mixing formal-only and
  sport-only pieces.
- **Season** – layering in cold seasons, no coats in summer, no shorts with wool coats.

Results are diversified so you don't get ten versions of the same look.

## AI features (optional server keys)

The app talks to two small serverless functions in `api/` (Vercel-style; also served by
`npm run dev`). Keys live only on the server:

| Feature | Env var | Notes |
|---|---|---|
| AI stylist | `ANTHROPIC_API_KEY` | Claude Opus 5.5 with structured output (`server/stylist.ts`) |
| Stylist chat & photo auto-fill | `ANTHROPIC_API_KEY` | `server/chat.ts`, `server/describe.ts` |
| Live finds | `ANTHROPIC_API_KEY` | Claude Opus 5.5 with web search + web fetch (`server/finds.ts`) |
| Photoreal try-on | `FASHN_API_KEY` | FASHN try-on API (`server/tryon.ts`); optional `FASHN_MODEL` |

For local development put them in `.env.local`. Without keys everything still works: the stylist
falls back to the on-device profile and try-on to the on-device version.

## Publishing to the App Store

See **[docs/APP_STORE.md](docs/APP_STORE.md)** for the step-by-step guide (with or without a Mac) and **[appstore/listing.md](appstore/listing.md)** for the store listing, privacy answers and reviewer notes. Screenshots are in `appstore/screenshots/`.

## iPhone app

The iOS app is a native Capacitor wrapper around the same code (`ios/`). On a Mac with Xcode:

```bash
npm install
VITE_API_BASE=https://your-deployment.vercel.app npm run ios   # builds, syncs and opens Xcode
```

Then pick your iPhone or a simulator and press Run (set your signing team under
*Signing & Capabilities* the first time). `VITE_API_BASE` points the app at your deployed
backend for the AI features; leave it out to use the on-device features only. The web app is
also installable from Safari via *Share → Add to Home Screen*.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # scoring tests
npm run build    # static build in dist/
```

The shop catalog in `src/lib/data.ts` is demo data with fictional brands; swap it for a real
product feed to connect actual stores.
