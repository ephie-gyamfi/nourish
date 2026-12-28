# Changelog: Nourish
## 24 Dec 2026
- Version 1 built: Today, Pots, Cycle, Summary, Settings, backup, barcode scanning, Life Hub file.
- 13 automatic checks, run on every push.

## 27 Dec 2026
- Barcode scanner rebuilt (`scan.js`): reads soft, tilted and sideways barcodes, looks many times a second, and freezes as soon as it has the number so there's no need to hold still.
- It says when the picture is blurry, or when it can't see a barcode, and offers a photo instead.
- If a product isn't found, or has numbers missing, it says so and opens the form to add it by hand.
- Fixed: closing and quickly reopening a sheet could confuse the app.
