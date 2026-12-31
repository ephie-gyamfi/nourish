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
- Check a serving: before saving a batch, type portions or grams to see its calories, protein, carbs, fat and fibre. A plate shows its total as you change each amount.
- Batches are served by grams, with quick amounts (60, 100, 150, 200g) you can change in Settings, or switch back to portions. A batch can be saved first and weighed later.
- Copy for my PT (Summary): the last 7 full days, or just today, as a message to paste.
- Make a plate is now on Today, not Batches, and replaces the "Add lunch" and "Same as the day before" buttons.
- Make a plate: mix portions from several batches with any other food, and log it as one meal. Batches can also be added from the normal meal screen.

## 30 Dec 2026
- Closing an unfinished meal or recipe asks before discarding it. The ✕ inside "Search foods" and similar screens now goes back to what you were doing.
- If the app is closed part-way through, it reopens where you left off.
- "Just to clarify" pop-ups for foods and measurements it doesn't understand: pick a suggestion, type your own, or add it from the packet. It remembers, and Settings lists what it has learned.
- Spelling slips such as "brocoli" get the right suggestion. "A couple of" means two. Salt added.
- Fibre goal in Settings. Protein, carbs, fat and fibre each turn green when on track. The whole card turns green when protein, fibre and calories are all on track (1,500 up to the day's target), with a small animation the first time.
- Carbs and fat ranges are worked out from the day's calorie target, or typed in under Settings.
- Streak days are shaded by how much was logged, and Summary > Month shows the month as a picture. Tap a day to open it.

## 31 Dec 2026
- Fixed: raw egg came up as boiled, because the list had no raw egg. Raw, boiled or poached, fried, scrambled, white and yolk are now separate. Eggs in a batch count as raw.
- Fixed: egg protein was too low. Boiled is now 14.1g per 100g (was 12.6), fried and scrambled 15g (was 13), from UK food composition figures.
- Fixed: in "Search foods", the words "raw" and "cooked" were ignored. They now decide which version comes first.
- Fixed: "baked beans" was logged as butter beans.
- 75 more foods: raw versions of common vegetables, more meat, fish, beans, nuts, seeds, berries, breads and milks. Berries and nuts are now separate foods, as their fibre and protein differ a lot.
- Meals already logged keep the numbers they were saved with.
