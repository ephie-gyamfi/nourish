# Changelog: Nourish
## 24 Dec 2026
- Version 1 built: Today, Pots, Cycle, Summary, Settings, backup, barcode scanning, Life Hub file.
- 13 automatic checks, run on every push.

## 27 Dec 2026
- Barcode scanner rebuilt (`scan.js`): reads soft, tilted and sideways barcodes, looks many times a second, and freezes as soon as it has the number so there's no need to hold still.
- It says when the picture is blurry, or when it can't see a barcode, and offers a photo instead.
- If a product isn't found, or has numbers missing, it says so and opens the form to add it by hand.
- Fixed: closing and quickly reopening a sheet could confuse the app.

## 28 Dec 2026
- "I'm making carrot cake oats" is now the dish name, not an ingredient.
- 47 more everyday foods, including pear, peach, plum, kiwi, cream cheese, wraps and spices.
- Batch cooking redone: say it all in one go, choose how many portions, then log a portion in a tap.
- Optional smart helper: Claude understands everyday speech and corrections like "make it 300g and take out the raisins".
- Saved batches can be edited (name, ingredients, portions, cooked weight). Meals already logged from the batch are corrected to match.
- The basic reader understands "it makes 5 portions". The microphone tip is gone.
- Fixed: in a batch, dry quinoa, couscous and noodles, and raw mince, lamb, goat, fish and prawns, were counted as cooked. A whole cabbage and tins of tomatoes now get sensible weights.
- Make a plate: mix portions from several batches with any other food, and log it as one meal. Batches can also be added from the normal meal screen.
