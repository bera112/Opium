# Opium — shop & style from your wardrobe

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

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # scoring tests
npm run build    # static build in dist/
```

The shop catalog in `src/lib/data.ts` is demo data with fictional brands; swap it for a real
product feed to connect actual stores.
