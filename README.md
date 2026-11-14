# SOC Analyst Training

**Open the app: https://benjaminbrociner.github.io/soc-training/**

Free practice for entry-level SOC (Security Operations Center) analysts: a quiz of 452 questions and a spaced-repetition glossary of 172 illustrated cards.
It runs entirely in the browser, works offline once installed, and has no accounts, tracking or third-party requests.

## What's inside

**Quiz: 452 questions.** Every answer comes with an explanation. Choose practice mode (answer shown after each question) or exam mode (score at the end).

| Topic | Questions | Sections |
|---|---|---|
| Security operations | 218 | SOC fundamentals, attack and incident scenarios, Windows event logs, phishing and email analysis, malware and MITRE ATT&CK, incident response and forensics, threat intel and vulnerabilities, web attacks and web logs, identity / Active Directory / cloud |
| Networking | 110 | OSI model basics, one section per layer (1 to 7), applied networking and crypto |
| Linux command line | 84 | Pick the right command, read the command (basics and investigation) |
| Windows & PowerShell | 40 | Read the command (basics and investigation) |

**Glossary: 172 cards.** Each card has a definition, why it matters to an analyst, and an illustration. It covers security tools and concepts (67), IT infrastructure (59), security roles (31) and IT roles (15). Cards you miss come back sooner; cards you know come back later.

## Install it on a phone
Open the link above on the phone, then:
- **Android (Chrome):** tap the Settings icon (top right), then **Install on this device**. If that button isn't shown, use Chrome's ⋮ menu, then **Add to Home screen** or **Install app**.
- **iPhone / iPad (Safari):** tap **Share**, then **Add to Home Screen**.

Once installed it opens full screen like an app and works without internet. Pictures are saved for offline use the first time each one is viewed.

## Your progress
- Progress is saved on each device, in that browser only. Nothing is sent anywhere.
- To move progress to another device: Settings, then **Export** on the old device, and **Import** on the new one.
- **iPhone:** Safari can erase a website's saved progress if the site isn't opened for 7 days. Installing it to the Home Screen prevents this. The Home Screen app and Safari keep separate progress.

## Updating the app (maintainer)
1. Edit the files in this repository:
   - Questions and glossary cards are the JSON inside `<script type="application/json" id="app-data">` in `index.html`.
   - Pictures are `img/<deck>-<rank>.webp` (1200×670).
2. **Raise `VERSION` in `sw.js` by one** (it is now `soc-training-v2`, so the next is `soc-training-v3`). Without this, phones that installed the app keep showing the old version.
3. Commit and push to `main`. The site updates about a minute later, and installed apps update the next time they are opened online.

To use it on a computer without internet, download the repository (Code, then Download ZIP) and open `index.html`. Everything works except installing and offline mode, which need the web address.

## Files
| File | What it is |
|---|---|
| `index.html` | Page, styles and the question/card data |
| `app.js` | All app logic |
| `sw.js` | Service worker (offline cache and updates) |
| `manifest.webmanifest`, `icons/` | Home-screen install details and icons |
| `fonts/` | IBM Plex fonts, stored here instead of loaded from Google |
| `img/` | Glossary illustrations |
