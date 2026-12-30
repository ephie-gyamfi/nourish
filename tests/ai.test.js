const test = require("node:test"), assert = require("node:assert");
const AI = require("../ai.js"), FOODS = require("../foods.js");
const per = (k, p, c, f, fb) => ({ k, p, c, f, fb }), item = (o) => ({ keep: -1, food: "", name: "", grams: 100, weight_was_given: true, per100g: per(50, 0, 12, 0, 1), ...o });
const reply = (items, o) => ({ title: "Carrot cake oats", reply: "Lovely.", meal: "", cooked_weight_g: 0, portions: 5, items, ...o });
const draft = { items: [{ n: "My oats", g: 200, k: 748 }, { n: "Raisins", g: 30, k: 90 }] };
test("known foods use the app's own numbers, new ones use the estimate", () => {
  const a = AI.tidy(reply([item({ food: "Pear", name: "Pear", grams: 150 }), item({ name: "dragon fruit" })]), { items: [] }, FOODS);
  assert.equal(a.items[0].food.k, 50); assert.equal(a.items[1].made.n, "Dragon fruit"); assert.equal(a.serves, 5); assert.equal(a.title, "Carrot cake oats");
});
test("changing a weight keeps the food's own numbers, and leaving one out removes it", () => { const a = AI.tidy(reply([item({ keep: 0, name: "Oats", grams: 300 })]), draft, FOODS); assert.equal(a.items.length, 1); assert.equal(a.items[0].from.n, "My oats"); assert.equal(a.items[0].g, 300); });
test("impossible numbers are refused", () => {
  assert.equal(AI.sane(per(100, 80, 80, 0, 0)), null); assert.equal(AI.sane(per(100, -1, 0, 0, 0)), null); assert.equal(AI.sane(per(10, 10, 10, 10, 0)).k, 170);
  const a = AI.tidy(reply([item({ name: "Odd", per100g: per(1, 90, 90, 0, 0) }), item({ name: "None", grams: 0 })]), { items: [] }, FOODS); assert.equal(a.items.length, 1); assert.equal(a.items[0].label, "Odd");
});
test("the request holds only what was said, the entry and food names", () => { const r = JSON.stringify(AI.request("a pear", draft, FOODS, true)); assert.ok(r.includes("a pear") && r.includes("My oats")); assert.ok(!/history|deficit|photo/.test(r)); });
test("a meal request lists batches with their portion size, a batch cook doesn't", () => { const fs = [{ n: "Cabbage stew", pot: "a", dp: 320.4 }, ...FOODS]; assert.ok(AI.request("stew", { items: [] }, fs, false).system.includes("Cabbage stew: 320 g")); assert.ok(!AI.request("stew", { items: [] }, fs, true).system.includes("cooked batches")); });
test("anything Claude marks as unclear is passed on as a question", () => {
  const a = AI.tidy(reply([item({ food: "Greek yoghurt, full fat", weight_was_given: false, unclear: "amount", heard: "a dollop of yoghurt", options: [{ text: "Small dollop", grams: 15 }, { text: "Silly", grams: -4 }] }), item({ food: "Pear", unclear: "", heard: "", options: [] })]), { items: [] }, FOODS);
  assert.deepEqual(a.items[0].ask, { label: "a dollop of yoghurt", food: false, amount: true, options: [{ text: "Small dollop", grams: 15 }] }); assert.equal(a.items[1].ask, undefined);
  assert.ok(AI.request("x", draft, FOODS, false, [{ kind: "amount", label: "a dollop of yoghurt", g: 30 }]).system.includes("a dollop of yoghurt = 30 g"));
});
