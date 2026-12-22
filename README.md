# Hanger — your AI stylist

An AI clothing helper. The app opens on a conversation with a stylist that knows every
piece in your closet: ask what to wear, plan your week, send a photo of something you
saw, or ask what to buy next. It answers with real outfits from your clothes and buttons
that act: try it on, plan it, log it as worn, add it to your closet, or search stores.
Everything else (closet, outfits, shop, outfit board, packing) is still there, and the
assistant uses all of it.

## The assistant

- **Home screen: Stylist** (`src/views/Ask.tsx`, `src/lib/assistant.ts`). Claude gets the
  closet, recent wear, plans, a taste summary and a ranked shop list, and replies with
  outfits, picks and actions (`tryOn`, `wear`, `plan`, `search`, `addToCloset`, `go`).
  Ids are checked against the closet before anything is shown.
- **Works without AI too**: an on-device brain answers the common asks (what to wear,
  plan my week, what to buy, what haven't I worn, packing) when Claude isn't connected.
- **Recommender** (`src/lib/recommend.ts`): every piece is a feature vector (type, category,
  style, season, colour on the hue circle, price band). Your taste is a "like" and a
  "not for me" vector built from your closet, saved outfits and every view, try-on, store
  click, save, skip and buy, fading with a 30-day half-life. Picks are scored on affinity,
  new outfits unlocked, wardrobe gaps, price fit and near-duplicates, with a Thompson-sampling
  bandit per garment type for exploration and maximal-marginal-relevance for variety.
- **Commission links** (`server/affiliate.ts`, `api/go.ts`): every Shop button in the app goes
  through `/api/go`, which adds your affiliate ID. Set one or more on the server:
  `SKIMLINKS_ID` (one ID covers most fashion stores), `SOVRN_KEY`, `AMAZON_TAG`
  (+ `AMAZON_DOMAIN`). Store links from the AI shopper are signed (`LINK_SECRET`), so `/api/go`
  is not an open redirect. With no IDs set, links go to the store unchanged. A disclosure
  shows under Shop buttons once a programme is set up.

## Everything else it does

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
- **Outfit board** – "Style it" on any outfit, recommendation or shop item lays the pieces out flat.
  Tap a piece to swap it (from your wardrobe, wishlist or the shop), lock pieces and shuffle the
  rest, drag to arrange, and save it as an image. With a FASHN API key on the server, **On you**
  renders the outfit on a full-body photo.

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
| Chat & photo auto-fill, free | `GEMINI_API_KEY` | Google's free tier, used when there is no Anthropic key; no store search (`server/google.ts`) |
| Live finds | `ANTHROPIC_API_KEY` | Claude Opus 5.5 with web search + web fetch (`server/finds.ts`) |
| Photoreal try-on | `FASHN_API_KEY` | FASHN try-on API (`server/tryon.ts`); optional `FASHN_MODEL` |
| Commission links | `SKIMLINKS_ID`, `SOVRN_KEY`, `AMAZON_TAG`, `AMAZON_DOMAIN`, `LINK_SECRET` | `server/affiliate.ts`; all optional |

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
