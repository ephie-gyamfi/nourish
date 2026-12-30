# Nourish

A private food diary for iPhone. Snap it, say it or scan it, and get calories, protein, carbs, fat and fibre. Everything stays on the phone.

**Status:** version 1 built 24 Dec 2026. First step for a new phone: `SETUP.md`.

## What it does
- **Today:** log by photo, voice (keyboard microphone) or barcode; streak in shades of pink by how much was logged; progress against the day's target, each nutrient turning green when it's on track, and the whole card when protein, fibre and calories are; one-tap favourites
- **Batches:** say what you're making, weigh it once it's cooked, then take what you want in grams (or portions)
- **Make a plate:** mix portions from several batches with any other food, as one meal. Calories and macros update as you change each amount
- **Copy for my PT:** a week or a day of meals, calories and macros as a message
- **Smart helper (optional):** Claude works out dish names, foods and amounts from everyday speech
- **Just to clarify:** asks what you meant by a food or measure it doesn't understand, and remembers the answer
- **Nothing lost:** asks before discarding an unfinished meal or recipe, and reopens it if the app was closed part-way
- **Cycle:** estimated phase, a target that follows it, and average eating by phase
- **Summary:** week and month averages, favourites, what's going well, and the month as a picture
- **Life Hub:** shares daily totals to a file the Life Hub reads
- Works offline. Day look (Blush) and evening look (Plum, from 19:00)

## Privacy
- No account, no analytics, no server. The diary is in the phone's own storage.
- Two outside addresses, and the browser is told to block every other one: scanned barcode numbers go to Open Food Facts and, only if the smart helper is on, what you say in the food box plus the names of your saved foods and batches (with your usual serving) and any words you've explained, goes to Anthropic.
- The Claude API key is typed in on the phone and stays there. It is never in this code or in a backup.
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
| `ai.js` | Asks Claude to understand everyday speech |
| `db.js` | Storage on the phone |
| `app.js`, `styles.css`, `index.html` | The screens |
| `sw.js`, `manifest.json` | Offline use and Home Screen install |
| `.github/workflows/deploy.yml` | Tests, then publishes on every push to `main` |

Nutrition data for scanned products: Open Food Facts (ODbL). Barcode reader: ZXing (Apache 2.0). Fonts: Fraunces and DM Sans (OFL).
