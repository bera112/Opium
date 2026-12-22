# App Store listing — Hanger

Everything App Store Connect asks for, ready to paste. Character limits are Apple's.

## App information

| Field | Value |
|---|---|
| Name (30) | **Hanger: Wardrobe & Outfits** (26). If the name is taken, try *Hanger – Outfit Planner*. |
| Subtitle (30) | Outfits from your own closet (28) |
| Bundle ID | `app.hanger.wardrobe` (change in Xcode before the first upload if you prefer your own domain) |
| SKU | `hanger-ios-1` |
| Primary category | Lifestyle |
| Secondary category | Shopping |
| Content rights | Does not contain third-party content you need rights to (clothing drawings are original; photos are the user's own) |
| Copyright | © 2026 *your name* |
| Version | 1.0.0 |

## URLs

Hosted with the web app (see `docs/APP_STORE.md`, step 2). Replace the domain with your deployment:

- Support URL: `https://YOUR-DOMAIN/support.html`
- Privacy policy URL: `https://YOUR-DOMAIN/privacy.html`
- Marketing URL (optional): `https://YOUR-DOMAIN/`

## Promotional text (170)

> Know what to wear every morning. Hanger builds outfits from the clothes you already own, lets you try them on, and tells you which new pieces are actually worth buying.

## Description (4000)

> Hanger turns the clothes you already own into outfits you'll actually wear.
>
> ADD YOUR WARDROBE IN MINUTES
> Snap a photo or add a whole batch at once. Backgrounds are removed automatically, and Hanger reads each photo and fills in the type, name, color, style and seasons for you to check. Or pick a type and color by hand: no photos needed.
>
> A NEW OUTFIT EVERY DAY
> "Today's outfit" picks a strong look from your closet for today's weather and favours pieces you haven't worn in a while. Plan the week ahead on a calendar and look back at what you wore. Every outfit is scored on color harmony, style and season, with a short reason why it works. Mix & match lets you swipe through each layer, lock the pieces you love and shuffle the rest.
>
> TRY IT ON FIRST
> Lay any outfit out flat, swap pieces with a tap, lock what you love and shuffle the rest. Save the board as an image to share.
>
> YOUR OWN STYLIST
> Ask things like "What should I wear to a garden wedding in May?" and get answers built from your own clothes. Hanger learns your style, your palette and the gaps in your wardrobe.
>
> SHOP SMARTER
> Before you buy, see how many new outfits a piece would unlock and which of your clothes it pairs with. Hanger warns you when you already own something similar, and can look out for new finds that suit you.
>
> PLAN AND PACK
> Pack for a trip with the fewest pieces that give you a different outfit every day, with a checklist and a day-by-day plan. Log what you wear, see cost per wear, and spot the pieces you never reach for. Mark things "in the wash" and suggestions skip them.
>
> PRIVATE BY DESIGN
> No account. Your wardrobe and photos stay on your device. AI features are optional and ask before anything is shared. No ads, no tracking.
>
> Also: light and dark themes, saved lookbook, outfit images to share, backups to move to a new phone.

## Keywords (100)

```
wardrobe,outfit,closet,stylist,fashion,clothes,style,planner,try on,packing,capsule,ootd,organizer
```
(98 characters. Apple already indexes the name and subtitle, so those words are left out where possible.)

## What's New (version 1.0.0)

> The first version of Hanger. Add your clothes, get a daily outfit, try looks on, ask the stylist, and shop smarter.

## Screenshots

In `appstore/screenshots/`, already at Apple's required sizes:

- iPhone 6.9" (1320 × 2868): `iphone-1-today.png` … `iphone-6-planner.png`
- iPad 13" (2064 × 2752): `ipad-1-today.png` … `ipad-6-planner.png`

Upload them in this order. Regenerate after UI changes with `node scripts/screenshots.cjs` (see the script header). The stylist answer (screenshot 4) and the weather (screenshot 1) are sample content.

## App Privacy (the "nutrition label")

App Store Connect → App Privacy → Get Started. Answer **Yes, we collect data**, then:

| Data type | Collected | Linked to the user | Used for tracking | Purpose |
|---|---|---|---|---|
| User Content → Photos or Videos | Yes (only when AI features or online backup are on) | No | No | App Functionality |
| User Content → Other User Content | Yes (clothing list, outfits and stylist questions, when AI features or online backup are on) | No | No | App Functionality |

Everything else: **not collected** (no contact info, identifiers, location, usage data, diagnostics, purchases). This matches `ios/App/App/PrivacyInfo.xcprivacy` and `public/privacy.html`.

If you ship without the AI server (no `VITE_API_BASE`) and without online backup (no `VITE_SUPABASE_URL`), you can instead answer **No, we do not collect data**.

## Age rating

Answer the questionnaire truthfully. For Hanger every content category is **None**. Other answers:

- Unrestricted web access: **No** (links open specific store and search pages).
- User-generated content shared with others / messaging between users: **No**.
- AI assistant or chatbot: **Yes** (the stylist chat). It only discusses the user's clothes.

The expected rating is 4+, or the lowest rating Apple offers for apps with an AI assistant.

## Pricing and availability

Free, all countries (or as you prefer). No in-app purchases.

## App Review information

**Sign-in required:** No.

**Notes for the reviewer** (paste this):

> Hanger needs no account. On first launch, choose "Explore with a sample closet" to start with 16 sample pieces.
>
> Things to try:
> 1. Closet tab: "Today's outfit" (Settings → Weather adds a city for weather-aware picks). Tap "Style it" to open it on the outfit board.
> 2. Outfits tab: Mix & match (swipe each row, Shuffle), Ideas, Planner (calendar) and Pack.
> The "+" in the tab bar adds clothes.
> 3. Stylist tab: ask a question in "Ask the stylist". The first time, Hanger asks permission before sending your clothing list to Anthropic (Claude). Tapping "Not now" keeps everything on the device.
> 4. Shop tab: each idea shows how many outfits it would add to your wardrobe. "Search stores" opens a web search; Hanger sells nothing.
> 5. Settings (gear, top right): theme, AI on/off, back up, delete all data, privacy policy.
>
> Camera and photo access are only used when you add a clothing photo or a photo for photoreal try-on. Notifications are local, for new web finds.

**Contact:** your name, phone and email (shown only to Apple).
