# Nourish

A private food diary for iPhone. Snap it, say it or scan it, and get calories, protein, carbs, fat and fibre. Everything stays on the phone.

**Status:** version 1 built 24 Dec 2026. First step for a new phone: `SETUP.md`.

## What it does
- **Today:** log by photo, voice (keyboard microphone) or barcode; streak; progress against the day's target; one-tap favourites; same as the day before
- **Pots:** cook once, weigh the finished pot, then weigh your portion
- **Cycle:** estimated phase, a target that follows it, and average eating by phase
- **Summary:** week and month averages, favourites, what's going well
- **Life Hub:** shares daily totals to a file the Life Hub reads
- Works offline. Day look (Blush) and evening look (Plum, from 19:00)

## Privacy
- No account, no analytics, no server. The diary is in the phone's own storage.
- One outside call: a scanned barcode number goes to Open Food Facts. The browser is told to block every other address, and a test checks it.
- This repository is public so GitHub can host it for free. **Never put personal targets, dates or diary files in it.** `.gitignore` and a test guard against the obvious slips.

## Run it on a laptop
    python3 -m http.server 8000     # then open http://localhost:8000
    node --test tests/*.test.js     # the checks

## Files
| File | Job |
|---|---|
| `foods.js` | Built-in foods, typical values per 100 g |
| `core.js` | Understanding text, sums, streak, cycle. No screen code |
| `scan.js` | Reading barcodes from the camera |
| `db.js` | Storage on the phone |
| `app.js`, `styles.css`, `index.html` | The screens |
| `sw.js`, `manifest.json` | Offline use and Home Screen install |
| `.github/workflows/deploy.yml` | Tests, then publishes on every push to `main` |

Nutrition data for scanned products: Open Food Facts (ODbL). Barcode reader: ZXing (Apache 2.0). Fonts: Fraunces and DM Sans (OFL).
