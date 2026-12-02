# Nostr Business Card

Build a business card from your Nostr profile and save it to your phone's home screen.

- **Sign in** with a NIP-07 browser extension (Alby, nos2x, …) on a computer, or with [Amber](https://github.com/greenart7c3/Amber) on Android. Only your public key is requested. You can also paste an npub.
  - **Amber** uses NIP-55: the page opens a `nostrsigner:` link asking for `get_public_key` with no `callbackUrl`, so Amber copies the key to the clipboard. Back on the page, it reads the key from the clipboard automatically where the browser allows it (Chromium-based browsers, once clipboard permission is granted). Otherwise tap *Paste key from Amber*, or paste into the npub box, which signs in as soon as it holds a valid key. The clipboard is read only right after an Amber request, and anything that isn't a public key is ignored. (Amber's `callbackUrl` route depends on Android opening a browser tab, which fails silently on some phones.) The page still accepts `/?amber=<pubkey>` links.
  - **Nostr Connect** (NIP-46) works on any device, including iPhone. The page shows a `nostrconnect://` link (tap it to open a signer app on the same phone) and a QR code (scan it from a signer on another device). You can also paste a `bunker://` link from your signer. The page and signer talk over encrypted, short-lived messages on `relay.nsec.app`, `relay.damus.io` and `nos.lol`. The session is closed as soon as the public key arrives.
- **Profile** (name, picture, banner, about, NIP-05, lightning address, website) is read from public relays (`src/lib/nostr.ts`).
- **The QR code** links to `https://primal.net/p/<npub>`.
- **Each card has its own link**, `/card/<npub>?theme=<theme>`, with its own web app manifest and icon (your profile picture). Adding that page to the home screen gives you a shortcut that opens the card full screen.

## Run it

```bash
npm install
npm run dev
```

No configuration or credentials are needed.

## Adding to the home screen

- **Android (Chrome, Edge, Samsung Internet):** *Add to home screen* opens the browser's install prompt.
- **iPhone/iPad:** Safari has no API for this, so the button shows the steps instead (Share → Add to Home Screen).
- **Desktop:** the page shows a QR code to open the card on your phone.

Browsers only offer the install prompt over https (`localhost` is the exception). To try it on a phone during development, use a tunnel or deploy the app.

## Offline

A service worker (`public/sw.js`, scoped to `/card/`) saves each card you open: the page, its scripts, styles and fonts, the profile picture, the banner and the home-screen icon. The QR code is drawn in the browser, so it works offline too.

- **Online:** you get the latest version of the card. If the connection takes more than 3 seconds (weak signal at an event), the saved copy is shown instead.
- **Offline:** the saved copy shows straight away, with an "Offline" badge.
- **The service worker only runs in production builds** (`npm run build && npm start`), so it can't serve stale code during `npm run dev`.

On iPhone, a home-screen app keeps its storage separate from Safari. Open it once from the home screen while online, and it then works offline. To make clients fetch everything fresh after changing the caching rules, bump `VERSION` in `public/sw.js`.

## Structure

| Path | Purpose |
| --- | --- |
| `src/components/CardBuilder.tsx` | Sign-in, theme picker, link to your card |
| `src/components/NostrConnectLogin.tsx` | Nostr Connect sign-in: `nostrconnect://` link and QR, or a pasted `bunker://` link |
| `src/components/BusinessCard.tsx` | The card, with the Primal QR code |
| `src/components/HomeScreenInstall.tsx` | Install prompt, iOS steps, or a desktop QR code |
| `src/app/card/[npub]/page.tsx` | The shareable card page you save to the home screen |
| `src/app/card/[npub]/manifest.webmanifest` | Per-card web app manifest |
| `src/app/card/[npub]/app-icon` | Home-screen icon made from the profile picture |
| `src/components/OfflineSupport.tsx` | Registers the service worker and shows the offline badge |
| `public/sw.js` | Service worker that saves cards for offline use |
| `src/lib/nostr.ts` | Relay lookup and kind-0 profile parsing |
| `src/lib/safe-fetch.ts` | Fetches profile pictures for icons: https only, no private IPs, size and time limits |
