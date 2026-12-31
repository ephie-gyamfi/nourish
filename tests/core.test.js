const test = require("node:test"), assert = require("node:assert");
const C = require("../core.js"), FOODS = require("../foods.js");
const got = (t, o) => C.parse(t, FOODS, o).map((x) => [x.food && x.food.n, x.grams]);
test("every built-in food's calories match its protein, carbs, fat and fibre", () => {
  for (const f of FOODS) { if (f.alc) continue; const e = 4 * f.p + 4 * f.c + 9 * f.f + 2 * f.fb; assert.ok(Math.abs(e - f.k) <= Math.max(6, f.k * 0.06), `${f.n}: listed ${f.k}, worked out ${e.toFixed(0)}`); }
});
test("no duplicate foods", () => assert.equal(new Set(FOODS.map((f) => f.id)).size, FOODS.length));
test("everyday phrases", () => {
  assert.deepEqual(got("cooked bulgur wheat 100g"), [["Bulgur wheat, cooked", 100]]);
  assert.deepEqual(got("150 grams of chicken thighs and two eggs"), [["Chicken thigh, skinless, cooked", 150], ["Egg, boiled or poached", 104]]);
  assert.deepEqual(got("one hundred and fifty grams of greek yoghurt"), [["Greek yoghurt, full fat", 150]]);
  assert.deepEqual(got("25g dry buckwheat, 25g dry oats"), [["Buckwheat, dry", 25], ["Porridge oats, dry", 25]]);
  assert.deepEqual(got("tea with milk and one sugar"), [["Tea, black", 250], ["Semi-skimmed milk", 30], ["Sugar", 4]]);
  assert.deepEqual(got("a tablespoon of olive oil"), [["Olive oil", 14]]);
  assert.deepEqual(got("2 slices of sourdough"), [["Sourdough bread", 100]]);
  assert.deepEqual(got("1.2kg chicken thighs, 300g bulgur", { pot: true }), [["Chicken thigh, skinless, raw", 1200], ["Bulgur wheat, dry", 300]]);
  assert.deepEqual(got("fried plantain 120g"), [["Plantain, fried", 120]]);
});
test("a trailing amount after a comma belongs to the food before it", () => assert.deepEqual(got("cooked bulgur wheat, 100g, chicken thighs, 150g"), [["Bulgur wheat, cooked", 100], ["Chicken thigh, skinless, cooked", 150]]));
test("unknown food is flagged, not guessed", () => assert.equal(got("200g zorgle")[0][0], null));
test("missing weights are marked as guesses", () => { assert.equal(C.parse("chicken thighs", FOODS)[0].guess, true); assert.equal(C.parse("100g chicken thighs", FOODS)[0].guess, false); });
test("pot sums", () => { const t = C.sum([{ k: 900, p: 90 }, { k: 100, p: 10 }]); assert.equal(C.per100(t, 2000).k, 50); });
test("streak", () => { assert.equal(C.streak(["2026-01-01", "2026-01-02", "2026-01-03"], "2026-01-04"), 3); assert.equal(C.streak(["2026-01-01", "2026-01-03"], "2026-01-03"), 1); assert.equal(C.streak([], "2026-01-03"), 0); });
test("clock change doesn't break day counts", () => assert.equal(C.daysBetween("2026-03-28", "2026-03-30"), 2));
test("cycle phases and targets", () => {
  const s = { deficit: 2000, maintenance: 2400, cycleOn: true, cycle: { min: 28, max: 28, history: ["2026-01-01"] } };
  const ph = (d) => C.cycleOn(C.addDays("2026-01-01", d - 1), s.cycle).phase;
  assert.deepEqual([1, 5, 6, 12, 15, 16, 28, 29].map(ph), ["Period", "Period", "Follicular", "Ovulation", "Ovulation", "Luteal", "Luteal", "Period due"]);
  assert.equal(C.targetOn("2026-01-10", s), 2000); assert.equal(C.targetOn("2026-01-20", s), 2400);
  assert.equal(C.cycleOn("2025-12-01", s.cycle), null);
});
test("a dish name is a title, not an ingredient", () => {
  for (const t of ["I'm making carrot cake oats", "oh, I'm making carrot cake oats", "Okay so I\u2019m making some carrot cake oats today", "making a batch of carrot cake oats"]) assert.deepEqual(C.dish(t), { title: "Carrot cake oats", rest: "" }, t);
  assert.deepEqual(C.dish("I'm making leek stew with 500g leeks and 1 onion"), { title: "Leek stew", rest: "500g leeks and 1 onion" });
  assert.deepEqual(C.dish("I'm making leek stew 500g leeks"), { title: "Leek stew", rest: "500g leeks" });
  for (const t of ["cooked bulgur wheat 100g", "I had two eggs", "200g zorgle"]) assert.equal(C.dish(t).title, "", t);
});
test("simple fruit", () => { assert.deepEqual(got("pear"), [["Pear", 150]]); assert.deepEqual(got("two pears"), [["Pear", 300]]); assert.deepEqual(got("a pear and a banana"), [["Pear", 150], ["Banana", 110]]); });
test("how many portions it makes is not a food", () => {
  assert.deepEqual(C.serves("200g oats and 300ml milk. It makes 5 portions"), { n: 5, rest: "200g oats and 300ml milk" });
  assert.deepEqual(C.serves("200g oats, enough for five days"), { n: 5, rest: "200g oats" });
  assert.deepEqual(C.serves("it makes 4 portions with 200g oats"), { n: 4, rest: "with 200g oats" });
  for (const t of ["two eggs", "200g oats", "2 portions of rice"]) assert.deepEqual(C.serves(t), { n: 0, rest: t }, t);
});
test("correcting a batch keeps portions as portions and weighed plates as weights", () => {
  const u = (cooked, serves) => ({ cooked, serves, unweighed: true });
  assert.equal(C.potScale(u(800, 1), u(800, 5)), 0.2); assert.equal(C.potScale(u(800, 4), u(1000, 4)), 1.25);
  assert.equal(C.potScale({ cooked: 1900 }, { cooked: 1500 }), 1); assert.equal(C.potScale(u(800, 4), { cooked: 1200 }), 1.5);
});
test("things go into a batch dry or raw, and are eaten cooked", () => {
  const pot = (t) => C.parse(t, FOODS, { pot: true }).map((x) => [x.food && x.food.n, x.grams]);
  for (const [t, n] of [["quinoa", "Quinoa"], ["couscous", "Couscous"], ["noodles", "Noodles"], ["rice", "White rice"], ["pasta", "Pasta"], ["lentils", "Lentils"]]) { assert.deepEqual(pot("300g " + t), [[n + ", dry", 300]]); assert.deepEqual(got("150g " + t), [[n + ", cooked", 150]]); }
  for (const [t, n] of [["beef mince", "Beef mince (5% fat)"], ["turkey mince", "Turkey mince"], ["goat", "Goat"], ["lamb", "Lamb"], ["salmon", "Salmon"], ["chicken thighs", "Chicken thigh, skinless"]]) { assert.deepEqual(pot("500g " + t), [[n + ", raw", 500]]); assert.deepEqual(got("150g " + t), [[n + ", cooked", 150]]); }
  assert.deepEqual(pot("1 cabbage, 2 tins of tomatoes and a tin of coconut milk"), [["Cabbage", 900], ["Chopped tomatoes, tinned", 800], ["Coconut milk, tinned", 400]]);
});
test("an unknown tin does not break it", () => assert.equal(C.parse("a tin of zorgle", FOODS)[0].food, null));
test("the cooked weight is not a food", () => {
  assert.deepEqual(C.weighs("200g oats and 300ml milk. It weighs 900g cooked"), { g: 900, rest: "200g oats and 300ml milk" });
  assert.deepEqual(C.weighs("it weighs 1.4kg"), { g: 1400, rest: "" }); assert.equal(C.weighs("the pot weighs 1,200 grams").g, 1200);
  for (const t of ["200g oats", "150g cooked rice"]) assert.deepEqual(C.weighs(t), { g: 0, rest: t }, t);
});
test("PT message: averages skip missed days, and nothing private is in it", () => {
  const s = (k) => ({ k, p: 100, c: 200, f: 60, fb: 25 }), d = (date, k, target) => ({ date, target, sum: s(k), meals: [{ meal: "Lunch", name: "Stew", k }] });
  const t = C.ptText([d("2026-12-21", 1800, 2000), { date: "2026-12-22", target: 2000, sum: s(0), meals: [] }, d("2026-12-23", 2200, 2400)]);
  assert.ok(t.includes("Daily average: 2,000 kcal (aiming for 2,200 on average)"), t); assert.ok(t.includes("Logged 2 of 3 days")); assert.ok(t.includes("*Tue 22 Dec*: Not logged")); assert.ok(t.includes("*Mon 21 Dec*: 1,800 of 2,000 kcal")); assert.ok(t.includes("• Lunch: Stew (1,800)"));
  assert.equal(C.ptText([]), ""); assert.ok(C.ptText([d("2026-12-21", 900, null)], true).includes("*Mon 21 Dec*: 900 kcal"));
});
test("measures with no fixed size are asked about, ordinary ones aren't", () => {
  const ask = (t) => C.parse(t, FOODS).map((x) => (x.ask ? (x.ask.food ? "food " : "") + (x.ask.amount ? "amount" : "") : "").trim());
  assert.deepEqual(ask("a dollop of greek yoghurt"), ["amount"]); assert.deepEqual(ask("3 spoons of sugar"), ["amount"]); assert.deepEqual(ask("lots of broccoli"), ["amount"]);
  for (const t of ["150g bulgur wheat, two chicken thighs and some broccoli", "a tablespoon of olive oil", "a couple of eggs", "a pinch of salt", "a pinch of cinnamon", "jollof rice 200g", "black coffee", "spicy chicken thighs 150g", "2 slices of sourdough"]) assert.ok(ask(t).every((x) => !x), `${t}: ${ask(t)}`);
  assert.deepEqual(C.amounts({ word: "spoon", qty: 2 }, FOODS.find((f) => f.n === "Sugar")).map((x) => x.text), ["Teaspoon", "Dessertspoon", "Tablespoon"]);
});
test("words that aren't understood get likely suggestions, even when misspelled", () => {
  const top = (t) => (C.suggest(t, FOODS)[0] || {}).n;
  assert.equal(top("brocoli"), "Broccoli, cooked"); assert.equal(top("chiken thighs"), "Chicken thigh, skinless, cooked"); assert.equal(top("zorgle"), undefined);
  for (const t of ["200g zorgle", "zorgle chicken 100g"]) assert.equal(C.parse(t, FOODS)[0].ask.food, true, t);
});
test("words explained once are remembered", () => {
  const words = [{ kind: "food", key: C.foodKey("zorgle"), n: "Bulgur wheat, cooked" }, { kind: "amount", key: "dollop|Greek yoghurt, full fat", g: 40 }];
  const [z] = C.parse("200g zorgle", FOODS, { words }), [y] = C.parse("2 dollops of greek yoghurt", FOODS, { words });
  assert.equal(z.food.n, "Bulgur wheat, cooked"); assert.equal(z.ask, null); assert.equal(y.grams, 80); assert.equal(y.guess, false); assert.equal(y.ask, null);
  assert.equal(C.parse("200g zorgle", FOODS, { words, pot: true })[0].food, null);
});
test("how much of a day was logged", () => {
  const L = C.dayLevel; assert.equal(L([]), 0); assert.equal(L(["Dinner"]), 1); assert.equal(L(["Drink", "Drink"]), 1); assert.equal(L(["Lunch", "Drink"]), 2); assert.equal(L(["Lunch", "Dinner"]), 3); assert.equal(L(["Breakfast", "Lunch", "Dinner"]), 4);
});
test("each goal goes green by itself; the whole day needs protein, fibre and calories", () => {
  const s = { pmin: 80, pmax: 110, fibre: 25 }, day = (o) => C.goals({ k: 1900, p: 90, c: 220, f: 60, fb: 26, ...o }, 2000, s);
  assert.deepEqual(C.ranges(2000, s), { c: [200, 275], f: [44, 78] }); assert.deepEqual(C.ranges(2000, { carbs: [100, 150] }).c, [100, 150]);
  assert.deepEqual(day({}), { p: true, fb: true, c: true, f: true, k: true, all: true });
  assert.equal(day({ k: 2000 }).all, true); assert.equal(day({ k: 2001 }).all, false); assert.equal(day({ k: 1500 }).all, true); assert.equal(day({ k: 1499 }).all, false);
  assert.equal(day({ c: 300, f: 90 }).all, true); assert.equal(day({ c: 300 }).c, false); assert.equal(day({ c: 10 }).c, false);
  assert.equal(day({ fb: 20 }).all, false); assert.equal(day({ fb: 20 }).p, true); assert.equal(C.goals({ k: 1900, p: 90, c: 0, f: 0, fb: 30 }, null, s).all, false);
});
test("raw, boiled and other eggs are different foods", () => {
  const pot = (t) => C.parse(t, FOODS, { pot: true })[0].food.n, top = (t, w) => C.search(t, FOODS, w)[0].f.n;
  for (const [t, n] of [["raw egg", "Egg, raw"], ["two eggs", "Egg, boiled or poached"], ["2 poached eggs", "Egg, boiled or poached"], ["a fried egg", "Egg, fried in oil"], ["scrambled eggs", "Egg, scrambled, no milk or butter"], ["egg white", "Egg white"], ["2 egg yolks", "Egg yolk"]]) assert.equal(got(t)[0][0], n, t);
  assert.equal(got("baked beans 200g")[0][0], "Baked beans"); assert.equal(got("egg fried rice")[0][0], "Egg fried rice");
  assert.equal(pot("3 eggs"), "Egg, raw"); assert.equal(pot("3 boiled eggs"), "Egg, boiled or poached");
  assert.equal(top("raw egg", "c"), "Egg, raw"); assert.equal(top("boiled egg", "r"), "Egg, boiled or poached"); // the Search foods screen
});
test("every food is the top match for its own first name", () => {
  for (const f of FOODS) { const w = f.st || "c", hit = C.search(f.a[0], FOODS, w)[0].f; assert.ok(hit === f || hit.a.includes(f.a[0]), `${f.a[0]}: got ${hit.n}`); }
});
