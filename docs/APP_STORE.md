# Publishing Hanger to the App Store

Vercel hosts the AI server and a web version. It can't publish to the App Store: Apple only accepts apps built with Xcode and uploaded to App Store Connect. You don't need your own Mac for that: GitHub can build and upload for you (Option B).

## What's already done in this project

- iOS app (Capacitor) named **Hanger**, bundle ID `app.hanger.wardrobe`, version 1.0.0, iPhone + iPad
- App icon (1024 px, no transparency), launch screen, dark mode, notch and home-indicator safe areas
- Info.plist: camera and photo usage text, `ITSAppUsesNonExemptEncryption = NO` (no export-compliance question on each upload), arm64, iPhone portrait-only and all iPad orientations
- Privacy manifest `ios/App/App/PrivacyInfo.xcprivacy` (no tracking; photos and user content for app functionality, not linked to identity)
- In-app AI consent before any data is sent to Anthropic or FASHN (guideline 5.1.2(i)), revocable in Settings
- Settings: theme, AI on/off, backup, **delete all data**, privacy policy, support, version
- Native touches: haptics, status bar following the theme, iOS share sheet for images and backups, in-app Safari for links, local notifications
- Privacy policy and support pages: `public/privacy.html`, `public/support.html`
- Store listing text, privacy-label answers and review notes: `appstore/listing.md`
- Screenshots at the required sizes: `appstore/screenshots/`
- GitHub Actions workflow that builds and uploads to TestFlight: `.github/workflows/ios-testflight.yml`

## Step 1: Apple Developer account

Enroll at <https://developer.apple.com/programs/> (US$99/year). It can take a day or two to be approved. Note your **Team ID** (Membership page).

## Step 2: Host the server, privacy policy and support pages

App Store Connect needs public URLs for the privacy policy and support pages, and the AI features need the server.

1. Push this repository to GitHub, then import it at <https://vercel.com/new>. The settings come from `vercel.json`.
2. In the Vercel project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` (and optionally `FASHN_API_KEY`, `APP_KEY`). See `.env.example`.
3. Set a monthly spend limit in the Anthropic console, so a burst of use can't run up your bill.
4. Your pages are now at `https://YOUR-PROJECT.vercel.app/privacy.html` and `/support.html`.

**Shipping without AI:** skip the keys. The app works fully on the device, and AI features stay hidden. You still need somewhere public for the two pages (Vercel's free plan is fine).

## Step 3: Create the app in App Store Connect

1. <https://appstoreconnect.apple.com> → Apps → **+** → New App.
2. Platform iOS. Name, primary language, bundle ID `app.hanger.wardrobe` (register it first under Certificates, Identifiers & Profiles → Identifiers if it isn't listed), SKU `hanger-ios-1`.

## Step 4: Build and upload

### Option A: with a Mac

```bash
npm install
VITE_API_BASE=https://YOUR-PROJECT.vercel.app npm run ios     # builds, syncs, opens Xcode
```

In Xcode: select the **App** target → Signing & Capabilities → choose your Team. Then Product → Archive → Distribute App → App Store Connect → Upload.

### Option B: no Mac (GitHub Actions)

1. App Store Connect → Users and Access → Integrations → **App Store Connect API** → generate a key with *App Manager* access. Download the `.p8` file (you can only download it once), and note the Key ID and Issuer ID.
2. In the GitHub repository → Settings → Secrets and variables → Actions, add:
   - Secrets: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `APPLE_TEAM_ID`, and `ASC_KEY_P8_BASE64` (the `.p8` file base64-encoded, e.g. `base64 -i AuthKey_XXXX.p8`)
   - Variables: `VITE_API_BASE` (your Vercel URL) and, if you set one, `VITE_APP_KEY`
3. Actions tab → **iOS → TestFlight** → Run workflow. In about 15 minutes the build appears in App Store Connect → TestFlight.

The build number comes from the workflow run number, so every run uploads a new build.

## Step 5: Test on your phone

Install **TestFlight** from the App Store and add yourself as an internal tester in App Store Connect → TestFlight. Check:

- [ ] First launch shows the introduction; both buttons work
- [ ] Adding a photo asks for camera/photo permission with the right text
- [ ] The first AI action shows the consent screen; "Not now" sends nothing
- [ ] Outfit board: swap, lock, shuffle, drag and save image work on the device
- [ ] Share an outfit image, then back up to Files
- [ ] Settings → Delete all my data empties the app
- [ ] Dark mode (iOS Settings → Display) looks right
- [ ] iPad: the layout uses the full width in portrait and landscape

## Step 6: Fill in the listing and submit

Use `appstore/listing.md` for every field: name, subtitle, description, keywords, URLs, categories, **App Privacy** answers, age rating and the reviewer notes. Upload the screenshots from `appstore/screenshots/`. Pick the build, then **Add for Review** → Submit.

Review usually takes 1–3 days. Common rejections, and what's already in place for each:

| Guideline | Risk | In place |
|---|---|---|
| 4.2 Minimum functionality | "just a website" | Native share, haptics, notifications, camera, offline use, outfit board |
| 5.1.1 Data collection | no privacy policy or deletion | Policy linked in the app and the listing; Delete all my data in Settings |
| 5.1.2 AI data sharing | sharing without consent | Consent screen before the first AI request; toggle in Settings |
| 2.1 Completeness | broken features during review | AI features hide cleanly when the server is down; give reviewers the sample-closet path |
| 2.3 Accurate metadata | fake products | Shop shows "ideas" with typical prices and a store search, not fake listings |

## Updating later

Bump `MARKETING_VERSION` in Xcode (or `ios/App/App.xcodeproj/project.pbxproj`) and the `VERSION` constant in `src/components/AppScreens.tsx`, rebuild, upload, and submit the new version.
