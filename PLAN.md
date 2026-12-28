# Plan: Nourish

## Aim
Make tracking home cooking so easy it actually happens, without the data leaving the phone.

## Decisions log
- 16 Dec 2026: web app first, native iPhone app later. Local only. Look: Blush, with Plum for evenings.
- 16 Dec: weigh the food for the numbers; photos are a diary, not an AI guess.
- 16 Dec: barcode lookup through Open Food Facts is allowed (read-only).
- 16 Dec: reminders by iPhone Shortcuts in version 1; smart ones need the native app.
- 18 Dec: separate phone app that feeds the Life Hub. The hub does the comparisons.
- 24 Dec: version 1 built. Hosted on GitHub Pages; personal numbers are typed in on the phone because the code is public.
- 24 Dec: hub link = one file in iCloud Drive/LifeHub (daily totals and meal names; no photos or cycle dates). Chosen over home Wi-Fi sync because it needs no open port on the laptop.
- 24 Dec: targets below 1,500 kcal are refused. Lower than that is a conversation for a GP or dietitian.
- 24 Dec: the calorie calculator waits until cut sizes are agreed with the PT. Targets are typed in for now.
- 24 Dec: built-in foods are typical values written for this app; a test checks each one's calories against its protein, carbs, fat and fibre. CoFID can replace them later.
- 27 Dec: own barcode matcher added, because ZXing alone read nothing once bars were slightly out of focus and sometimes misread text.
- 28 Dec: optional Claude helper (`claude-haiku-5-5`, the cheapest current model). Known foods keep the app's own numbers; Claude's nutrition figures are only used for foods not in the list, and are checked. Without a key, or offline, the basic reader still works.
- 28 Dec: batches can be split by portions, so weighing the finished dish is optional.
- 28 Dec: editing a batch corrects meals already logged from it. If it was split by portions, the number of portions eaten stays the same; if the dish was weighed, the grams on the plate stay the same.
- 28 Dec: "Make a plate" is the normal meal screen with batches first, so a mixed plate is one meal and each batch goes down by what was taken. A batch can't give more than it has left.
- 28 Dec: grams only work for a batch once its cooked weight is known, because food changes weight as it cooks. The app says so rather than guessing.
- 28 Dec: batches are served by grams by default (`SET.serveBy`, `SET.quick`), as weighing suits the user better. An unweighed batch asks for its weight; one already part-eaten asks what's left and works out the whole.
- 28 Dec: the PT message includes the daily calorie target, so a cycle-matched target can be seen changing, but never says why.

## Design rules
Fraunces for headings, DM Sans for text. Blush: background #FFF5F7, ink #3A1F2B, accent #C2316B. Plum: background #24122A, ink #FFF2F6, accent #F5A3C0. Encouraging, never scolding: no red warnings about food, no praise for eating less.

## Data (IndexedDB "nourish")
| Store | Holds |
|---|---|
| `logs` | meals: date, meal, items with grams and nutrition, optional photo id |
| `foods` | foods added from a label or barcode |
| `saved` | one-tap favourites |
| `pots` | ingredients, cooked weight, weight left, values per 100 g |
| `photos` | photos, shrunk to 1,000 px |
| `settings` | targets, cycle starts |

Each logged item keeps its own copy of the numbers, so correcting a food later never rewrites history.

## Hub file: `nourish-DATE-TIME.json`
`{app:"nourish", version:1, exported_at, days:{ "YYYY-MM-DD": {kcal, protein, carbs, fat, fibre, target, meals:[{meal,title,kcal}]}}}`

## Lexicon
| Term | Meaning |
|---|---|
| **Pot** | A batch you cooked, weighed once; portions come off it |
| **Per 100 g** | The standard column on a food label |
| **Dry / cooked** | Grains weigh about 2.5 to 3 times more cooked. Match the food to how you weighed it |
| **Guessed weight** | No grams were given, so a usual portion was used |
| **Typical recipe** | A home dish whose real numbers depend on your recipe; a pot is more accurate |
| **Maintenance** | Calories that keep weight steady |
| **Deficit** | Eating a bit below maintenance to lose fat |
| **Luteal phase** | The stretch between ovulation and a period; target moves to maintenance |
| **PWA** | Progressive web app: a web page that installs and works offline like an app |
| **Service worker** | The file that keeps a copy of the app for offline use |
| **IndexedDB** | The browser's built-in database, on the phone |
| **GitHub Pages / Actions** | Free web hosting / the robot that tests and publishes each change |
| **API key** | A private code that lets the app use Claude and bills your account |
| **CSP** | Content Security Policy: the list of addresses the app may contact |
| **CoFID** | The UK government's food composition data |
| **DPIA** | Data protection impact assessment |
