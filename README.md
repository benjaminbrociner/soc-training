# SOC Analyst Training

Quiz (452 questions) and spaced-repetition glossary (172 illustrated cards) for entry-level SOC analysts.
Runs entirely in the browser: no server code, no accounts, no tracking, no third-party requests.

## Use it on a computer
Double-click `index.html`. Everything works except installing and offline mode, which need a web address.

## Put it on students' phones (Android and iPhone)
Phones cannot reliably open an HTML file from storage, so host this folder as a static website.
Free and simple: **GitHub Pages**.

1. Create a GitHub repository and upload everything in this folder (keep the folder structure).
2. In the repository: Settings, then Pages, then "Deploy from a branch", choose `main` and `/ (root)`.
3. After a minute the site is at `https://<your-user>.github.io/<repo>/`. Share that link (or a QR code of it).

Netlify Drop, Cloudflare Pages or any school web server work the same way: upload the folder as it is.
It must be served over **https** for install and offline mode to work.

Students then:
- **Android (Chrome):** open the link, then Settings (top-right icon), then *Install on this device*. Or use Chrome's menu, then *Add to Home screen*.
- **iPhone/iPad (Safari or Chrome):** open the link, tap **Share**, then **Add to Home Screen**.

Once installed it opens full screen and works offline. Pictures are saved for offline use as they are viewed.

## Good to know
- Progress is stored on each device (localStorage). Students can move it with Settings, then Export / Import.
- On iPhone, Safari can delete a website's saved data if it is not opened for 7 days. Installed home-screen apps are exempt, so tell iPhone students to install it.
- On iPhone the home-screen app and Safari keep **separate** progress.

## Updating content
Questions and cards are the JSON inside `<script id="app-data">` in `index.html`.
Pictures are `img/<deck>-<rank>.webp` (1200x670).
After any change, bump `VERSION` in `sw.js` (for example `soc-training-v2`) so installed copies update on their next online launch.

## Files
| File | What it is |
|---|---|
| `index.html` | Page, styles and the question/card data |
| `app.js` | All app logic |
| `sw.js` | Service worker (offline cache) |
| `manifest.webmanifest`, `icons/` | Home-screen install metadata and icons |
| `fonts/` | IBM Plex, self-hosted (no Google Fonts request) |
| `img/` | Glossary illustrations |
