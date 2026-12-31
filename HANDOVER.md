# Handover: Nourish

**Where it's up to (30 Dec 2026):** version 1 is live and on the iPhone. The 30 Dec changes (see `CHANGELOG.md`) are tested in a phone-sized Chrome and with a stand-in for Claude, but not yet on a real iPhone or with a real key.
**31 Dec 2026:** egg fix, 75 more foods and search fixes are done, tested and pushed. Not yet checked on the real iPhone.
**Next step:** the open checks in `ROADMAP.md`.

## Paste this into a new chat
> I'm building Nourish, a local-first food diary for my iPhone, in `~/Codework/nourish`. Read README, PLAN, ROADMAP and HANDOVER first. Follow the decisions log and design rules, keep my data on my phone, keep personal details out of this public repository, and ask clarifying questions as multiple-choice pop-ups. Update the docs at the end.

## Working agreements
- Keep README, PLAN (with lexicon), ROADMAP, HANDOVER and CHANGELOG up to date.
- No build step and no framework. Vanilla JS.
- Run `node --test tests/*.test.js` before every push.

## Good to know
- `pop()` in `app.js` is the one pop-up for choices. `leave()` is what every ✕ does; `clarify()` works through each item's `ask`.
- Design canvas: https://claude.ai/artifact/NvUwWKUSKUwwaCJYm93rus (private; board 1 is the chosen look, 5 is evening).
- `core.js` cycle rules must match `cycle()` in the Life Hub's `web/app.js`.
- Hub side: `life-hub/services/food_feed.py` reads the file, `life-hub/web/food.js` draws it. Originals are in `life-hub/archive/before-nourish/`.
- Storage changes: raise the version in `db.js` and add an upgrade step. Never clear stores.
- After a deploy, the phone shows the new version the second time the app is opened.
- `ai.js` calls the Claude API straight from the phone with the user's own key (localStorage `claude-key`). It sends the entry so far plus the new words, and gets the whole entry back. It stops at $1 a month, by its own estimate. Any page on the same github.io address shares that storage, so don't host untrusted code there.
- iPhone Safari has no built-in barcode reader. `scan.js` matches the stripes against blurred digit shapes, and ZXing (`vendor/`) covers 8-digit codes and odd angles. When both agree the code is accepted at once; otherwise it must be seen twice.
