/* Nourish core: understanding what you type, the sums, and the cycle. No screen code here, so it can be tested. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const toUTC = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => new Date(toUTC(s) + n * DAY).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);

  /* ---- numbers said as words ---- */
  const ONES = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const T = Object.keys(TENS).join("|"), O = Object.keys(ONES).filter((w) => w !== "a" && w !== "an").join("|");
  function wordNumbers(s) {
    s = s.replace(new RegExp(`\\b(${O}|a)\\s+hundred(?:\\s+and)?(?:\\s+(${T}))?(?:[\\s-]+(${O}))?\\b`, "g"), (_, h, t, o) => String(ONES[h] * 100 + (TENS[t] || 0) + (ONES[o] || 0)));
    s = s.replace(new RegExp(`\\b(${T})(?:[\\s-]+(${O}))?\\b`, "g"), (_, t, o) => String(TENS[t] + (ONES[o] || 0)));
    return s.replace(new RegExp(`\\b(${O})\\b`, "g"), (_, o) => String(ONES[o])).replace(/\bhalf (?:an?|of an?)\b|½/g, "0.5 ");
  }
  const UNIT = { g: "g", gram: "g", grams: "g", gm: "g", kg: "kg", kilo: "kg", kilos: "kg", ml: "g", l: "kg", litre: "kg", litres: "kg", oz: "oz", tbsp: "tb", tablespoon: "tb", tablespoons: "tb", tsp: "ts", teaspoon: "ts", teaspoons: "ts", slice: "pc", slices: "pc", piece: "pc", pieces: "pc", square: "pc", squares: "pc", scoop: "pc", scoops: "pc", clove: "pc", cloves: "pc", tin: "tin", tins: "tin", can: "tin", cans: "tin", cup: "cup", cups: "cup", mug: "mug", mugs: "mug", glass: "cup", glasses: "cup", bowl: "dp", bowls: "dp", portion: "dp", portions: "dp", handful: "dp" };
  const COOKED = /\b(cooked|boiled|roast|roasted|baked|grilled|steamed|stewed)\b/, RAW = /\b(raw|dry|dried|uncooked)\b/;
  const STOP = new Set(["of", "the", "some", "my", "a", "an", "i", "had", "ate", "for", "breakfast", "lunch", "dinner", "about", "around", "plus", "then", "and", "with", "in", "on", "x", "have", "just", "small", "large", "medium", "big", "gram", "homemade"]);
  const singular = (w) => w.length > 3 ? w.replace(/oes$/, "o").replace(/ies$/, "y").replace(/([^s])s$/, "$1") : w;
  const tokens = (s) => s.toLowerCase().replace(/[^a-z0-9% ]/g, " ").replace(/%/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map(singular);

  function score(q, food, wanted) {
    let best = 0;
    for (const cand of [food.n, ...(food.a || [])]) {
      const c = [...new Set(tokens(cand).filter((w) => !COOKED.test(w) && !RAW.test(w)))];
      if (!c.length) continue;
      const hit = q.filter((w) => c.includes(w)).length;
      best = Math.max(best, (2 * hit) / (q.length + c.length));
    }
    if (best && food.st) best += food.st === wanted ? 0.06 : -0.06;
    if (best && food.own) best += 0.08;
    return best;
  }
  function search(text, foods, wanted = "c", limit = 12) {
    const all = [...new Set(tokens(text))], q = all.filter((w) => !COOKED.test(w) && !RAW.test(w));
    if (!q.length) return [];
    wanted = RAW.test(text) ? "r" : COOKED.test(text) ? "c" : wanted; // "raw egg" means raw, even while logging a meal
    const t = q.join(" "), said = tokens(text).join(" ");
    return foods.map((f) => { let s = score(q, f, wanted); if (s && (f.a || []).some((n) => tokens(n).join(" ") === said)) s += 0.1; // "baked beans" is a food, not beans that were baked
      if (s < 0.3 && t.length > 2 && f.n.toLowerCase().includes(t)) s = 0.4; return { f, s }; })
      .filter((x) => x.s > 0.25).sort((a, b) => b.s - a.s).slice(0, limit);
  }

  /* closest foods for a word that wasn't understood, allowing for spelling: "brocoli" -> Broccoli */
  function alike(a, b) {
    if (a === b) return 1;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    const s = 1 - row[b.length] / Math.max(a.length, b.length); return s >= 0.6 ? s : 0;
  }
  const plain = (s) => [...new Set(tokens(s).filter((w) => !COOKED.test(w) && !RAW.test(w)))];
  function suggest(text, foods, wanted = "c", limit = 4) {
    const q = plain(text); if (!q.length) return [];
    return foods.map((f) => {
      let s = 0;
      for (const cand of [f.n, ...(f.a || [])]) { const c = plain(cand); if (c.length) s = Math.max(s, (2 * q.reduce((t, w) => t + Math.max(...c.map((x) => alike(w, x))), 0)) / (q.length + c.length)); }
      return { f, s: s && s + (f.st ? (f.st === wanted ? 0.06 : -0.06) : 0) + (f.own ? 0.08 : 0) };
    }).filter((x) => x.s > 0.4).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.f);
  }

  /* measures with no fixed size: grams for a small, medium and generous one */
  const ODD = { pinch: [0.5, 1, 2], dash: [1, 3, 5], sprinkle: [2, 5, 10], sprinkling: [2, 5, 10], drizzle: [5, 10, 15], splash: [10, 20, 30], glug: [10, 15, 30], knob: [10, 15, 25], dollop: [15, 30, 45], sprig: [1, 2, 3], squeeze: [5, 10, 15], squirt: [5, 10, 15], ladle: [100, 150, 200], spoon: null };
  const SIZE = "(?:(?:small|little|big|large|medium|good|generous|nice|heaped|level|tiny|whole)\\s+)*", HOWMANY = "(?:(\\d+(?:\\.\\d+)?|an?|some)\\s+)?";
  const ODD1 = new RegExp(`(?:^|\\s)${HOWMANY}${SIZE}(${Object.keys(ODD).join("|")})(?:ful)?(?:e?s)?\\b(?:\\s+of\\b)?`);
  const ODD2 = new RegExp(`(?:^|\\s)${HOWMANY}${SIZE}([a-z]+)\\s+of\\s+(?=[a-z])`);
  const NOTODD = new Set(["kind", "sort", "type", "variety", "rest", "instead", "out", "full", "made", "all", "most", "half", "both", "one", "each", "because", "leftover", "couple", "top"]);
  /* "a big dollop of yoghurt" -> { word: "dollop", qty: 1, rest: "yoghurt" } */
  function measure(text, foods) {
    let m = text.match(ODD1), word = m && m[2];
    if (!m) {
      m = text.match(ODD2); if (!m || UNIT[m[2]] || NOTODD.has(m[2])) return null;
      word = singular(m[2].replace(/(ch|sh|x)es$/, "$1"));
      if (foods.some((f) => [f.n, ...(f.a || [])].some((n) => tokens(n).includes(word)))) return null; // "leg of lamb"
    }
    return { word, qty: +m[1] || 1, rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).trim() };
  }
  /* what an odd measure could mean, as choices with total grams */
  function amounts({ word, qty }, food) {
    const tb = (food && food.tb) || 15, dp = (food && food.dp) || 100, tidy = (g) => (g < 10 ? Math.max(0.5, Math.round(g * 2) / 2) : Math.round(g / 5) * 5);
    const xs = word === "spoon" ? [["Teaspoon", tb / 3], ["Dessertspoon", (tb * 2) / 3], ["Tablespoon", tb]] : ODD[word] ? [["Small", ODD[word][0]], ["Medium", ODD[word][1]], ["Generous", ODD[word][2]]] : [["A small amount", dp / 2], ["A usual portion", dp], ["A big portion", dp * 1.5]];
    return xs.map(([text, g]) => ({ text, grams: tidy(g * qty) }));
  }

  /* grams for an amount of a food. how = { qty, unit, hot, word } */
  function weight(food, { qty, unit, hot, word }) {
    if (unit === "g") return { grams: qty, guess: false }; if (unit === "kg") return { grams: qty * 1000, guess: false }; if (unit === "oz") return { grams: qty * 28.35, guess: false };
    if (unit === "odd") { const xs = amounts({ word, qty }, food); return { grams: (word === "spoon" ? xs[2] : xs[1]).grams, guess: true }; }
    const dp = food ? (hot && /milk|drink/i.test(food.n) ? 30 : food.dp || 100) : 100, tb = (food && food.tb) || 15; let grams;
    if (unit === "tb") grams = qty * tb; else if (unit === "ts") grams = (qty * tb) / 3;
    else if (unit === "cup") grams = qty * 240; else if (unit === "mug") grams = qty * 300;
    else if (unit === "tin") grams = qty * (food && food.pc >= 100 ? food.pc : 240);
    else if (unit === "pc") grams = qty * ((food && food.pc) || dp); else grams = (qty || 1) * dp;
    return { grams, guess: !(food && food.liquid && food.k < 2) };
  }

  /* words she has explained before: { kind: "food", key, n } or { kind: "amount", key, g } */
  const foodKey = (text, pot) => plain(text).join(" ") + (pot ? "|batch" : "");
  const amountKey = (word, food) => `${word}|${food.n}`;
  const MILD = new Set(["fresh", "organic", "leftover", "plain", "nice", "tasty", "hot", "cold", "warm", "whole", "sliced", "chopped", "diced", "grated", "mashed", "few", "couple", "extra", "more", "tiny", "little", "big"]);

  /* "100g cooked bulgur wheat and two eggs" -> [{ food, grams, guess }] ; pot = ingredients going in raw */
  function parse(text, foods, { pot = false, words = [] } = {}) {
    let s = " " + text.toLowerCase().replace(/(\d),(\d{3})\b/g, "$1$2").replace(/[’']/g, "") + " ";
    s = wordNumbers(s).replace(/\b(?:a )?couple(?: of)?\b/g, "2 ").replace(/(\d+(?:\.\d+)?)\s*(g|kg|ml|l|oz|tbsp|tsp)\b/g, "$1 $2");
    // "bulgur wheat, 100g" -> keep the amount with its food (only when that food has no amount yet)
    s = s.replace(/([a-z][a-z ]*?)\s*,\s*(\d+(?:\.\d+)? (?:g|kg|ml|l|oz|tbsp|tsp|grams?))(?=\s*(?:[,;\n.]|and\b|$))/g, "$1 $2");
    const chunks = s.split(/[\n;,+&]|\band\b|\bwith\b|\bplus\b|\bthen\b|\.\s/).map((x) => x.trim()).filter((x) => x && tokens(x).some((w) => /[a-z]/.test(w)));
    const hot = /\b(tea|coffee)\b/.test(s);
    const out = [];
    for (const raw of chunks) {
      const units = Object.keys(UNIT).sort((a, b) => b.length - a.length).join("|");
      let qty = null, unit = null, rest = raw, odd = null;
      let m = raw.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:x\\s*)?(${units})\\b`));
      if (m) { qty = +m[1]; unit = UNIT[m[2]]; rest = raw.replace(m[0], " "); if (m[2] === "clove" || m[2] === "cloves") rest += " garlic"; }
      else if ((odd = measure(raw, foods))) { qty = odd.qty; unit = "odd"; rest = odd.rest; }
      else if ((m = raw.match(/\b(\d+(?:\.\d+)?)\b(?!\s*%)/))) { qty = +m[1]; unit = "pc"; rest = raw.replace(m[0], " "); }
      else if ((m = raw.match(new RegExp(`\\ban?\\s+(${units})\\b`)))) { qty = 1; unit = UNIT[m[1]]; rest = raw.replace(m[0], " "); }
      const label = raw.trim();
      const wanted = RAW.test(rest) ? "r" : COOKED.test(rest) || unit === "tin" ? "c" : pot ? "r" : "c";
      let hits = search(rest, foods, wanted);
      if (unit === "tin") { const t = search("tinned " + rest, foods, wanted); if (hits[0] && t[0].s >= hits[0].s) hits = t; } // "a tin of tomatoes" is the tinned kind
      const key = foodKey(rest, pot), told = words.find((w) => w.kind === "food" && w.key === key), known = told && foods.find((f) => f.n === told.n);
      const food = known || (hits[0] && hits[0].s > 0.55 ? hits[0].f : null), how = { qty, unit, hot, ...(odd ? { word: odd.word } : {}) };
      let { grams, guess } = weight(food, how);
      const said = odd && food && words.find((w) => w.kind === "amount" && w.key === amountKey(odd.word, food)); if (said) { grams = said.g * qty; guess = false; }
      /* worth asking about: no food found, a word that fits nothing in the food it picked, or a measure with no fixed size */
      const mine = food && !known ? new Set([food.n, ...(food.a || [])].flatMap(plain)) : null;
      const unsure = !food || (!!mine && hits[0].s < 0.75 && plain(rest).some((w) => /[a-z]/.test(w) && !MILD.has(w) && !mine.has(w)));
      const vague = !!odd && !said && (!food || (() => { const xs = amounts(odd, food); return ((xs[2].grams - xs[0].grams) * food.k) / 100 >= 5; })()); // a pinch of cinnamon changes nothing, so don't ask
      const ask = unsure || vague ? { label: unsure ? rest.replace(/\s+/g, " ").trim() || label : label, food: unsure, amount: vague, how } : null;
      out.push({ label, food, grams: Math.round(grams * 10) / 10, guess, ask });
    }
    return out;
  }

  /* "I'm making carrot cake oats with 200g oats" -> { title: "Carrot cake oats", rest: "200g oats" } */
  function dish(text) {
    const t = text.trim().replace(/[’]/g, "'").replace(/^(?:(?:ok(?:ay)?|so|right|um+|uh+|oh|hi|hey)\b[\s,]*)+/i, "");
    const m = t.match(/^(?:(?:today|tonight|now)[\s,]+)?(?:(?:i'?m|i am|we'?re|we are|i was|i've been|i'?m going to|i want to|i'll|let'?s)\s+(?:just\s+|going to\s+|gonna\s+)?)?(?:making|make|cooking|baking|prepping|batch cooking)\s+(?:(?:a|an|some|my|the)\s+)?(?:(?:big\s+)?(?:batch|pot)\s+of\s+)?(?:(?:some|my)\s+)?([a-z][^\d,.:;\n]*?)(?:\s*[,.:;\n]\s*|\s+(?:with|using|out of|and it has|it has|and it's got|and i'm using|and i've got|so i've got)\s+|\s+(?=\d)|\s*$)([\s\S]*)$/i);
    if (!m) return { title: "", rest: text };
    const name = m[1].trim().replace(/\s+(?:today|tonight|for (?:the week|breakfast|lunch|dinner|meal prep))$/i, "");
    return { title: name[0].toUpperCase() + name.slice(1), rest: m[2].trim() };
  }

  /* "200g oats. It makes 5 portions" -> { n: 5, rest: "200g oats" } */
  const COUNT = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)";
  function serves(text) {
    const re = new RegExp(`(?:^|[\\s,.;]+)(?:and\\s+)?(?:(?:it|this|that|which)(?:'ll|\\s+will|\\s+should)?\\s+)?(?:(?:makes?|serves?|does|gives|split into|enough for|for)\\s+(?:about\\s+|me\\s+)?${COUNT}\\s+(?:portions?|servings?|days?|meals?|people)|(?:serves|feeds)\\s+${COUNT})\\b`, "i");
    const m = text.replace(/[’]/g, "'").match(re); if (!m) return { n: 0, rest: text };
    const w = (m[1] || m[2]).toLowerCase(), n = +w || { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }[w];
    return { n, rest: (text.slice(0, m.index) + ", " + text.slice(m.index + m[0].length)).replace(/^[\s,.;]+|[\s,.;]+$/g, "") };
  }

  /* "200g oats. It weighs 900g cooked" -> { g: 900, rest: "200g oats" } */
  function weighs(text) {
    const m = text.match(/(?:^|[\s,.;]+)(?:and\s+)?(?:(?:it|this|that|which|the (?:whole )?(?:pot|dish|batch|thing))(?:'s|’s)?\s+)?(?:weighs|weighed|(?:cooked|finished|total) weight(?: is| was)?|(?:comes|came) to)\s+(?:about\s+|around\s+)?(\d+(?:[.,]\d+)?)\s*(kg|kilos?|g|grams?)\b(?:\s+(?:cooked|in total|altogether|when cooked|once cooked))?/i);
    if (!m) return { g: 0, rest: text };
    const n = /^k/i.test(m[2]) ? parseFloat(m[1].replace(",", ".")) * 1000 : parseFloat(m[1].replace(/,(?=\d{3}$)/, "").replace(",", "."));
    return { g: Math.round(n), rest: (text.slice(0, m.index) + ", " + text.slice(m.index + m[0].length)).replace(/^[\s,.;]+|[\s,.;]+$/g, "") };
  }

  /* When a batch is corrected, how much its already-eaten grams change.
     Portions eaten stay the same number of portions; weighed plates stay the weight they were. */
  function potScale(was, now) {
    if (!was.unweighed && !now.unweighed) return 1;
    return was.serves && now.serves ? (now.cooked / now.serves) / (was.cooked / was.serves) : now.cooked / was.cooked;
  }

  /* ---- sums ---- */
  const KEYS = ["k", "p", "c", "f", "fb"];
  const zero = () => ({ k: 0, p: 0, c: 0, f: 0, fb: 0 });
  const forGrams = (food, g) => Object.fromEntries(KEYS.map((x) => [x, ((food[x] || 0) * g) / 100]));
  const sum = (xs) => xs.reduce((t, x) => { KEYS.forEach((k) => { t[k] += x[k] || 0; }); return t; }, zero());
  const per100 = (total, grams) => Object.fromEntries(KEYS.map((x) => [x, (total[x] * 100) / grams]));

  /* ---- streak: any logged day counts; today not being logged yet doesn't break it ---- */
  function streak(dates, today) {
    const set = new Set(dates); let d = set.has(today) ? today : addDays(today, -1), n = 0;
    while (set.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ---- goals: which parts of a day are on track ---- */
  const FLOOR = 1500; // the lowest target the app allows; a day under this isn't celebrated
  /* carbs and fat: her own from-to numbers, or worked out from the day's calories (40-55% carbs, 20-35% fat) */
  function ranges(target, s) {
    const of = (lo, hi, per) => (target ? [Math.round((target * lo) / per), Math.round((target * hi) / per)] : null);
    return { c: s.carbs || of(0.4, 0.55, 4), f: s.fat || of(0.2, 0.35, 9) };
  }
  function goals(t, target, s) {
    const r = ranges(target, s), x = Math.round, inside = (v, a) => !!a && x(v) >= a[0] && x(v) <= a[1];
    const g = { p: !!s.pmin && x(t.p) >= s.pmin, fb: x(t.fb) >= (s.fibre || 25), c: inside(t.c, r.c), f: inside(t.f, r.f), k: !!target && inside(t.k, [FLOOR, target]) };
    return { ...g, all: g.p && g.fb && g.k };
  }

  /* how much of a day was logged, 0 to 4. Three meals is a full day; a snack or drink adds a little to a one-meal day */
  function dayLevel(meals) {
    const m = new Set(meals), main = ["Breakfast", "Lunch", "Dinner"].filter((x) => m.has(x)).length;
    return !m.size ? 0 : main === 3 ? 4 : main === 2 ? 3 : main === 1 && (m.has("Snack") || m.has("Drink")) ? 2 : 1;
  }

  /* ---- cycle: same rules as the Life Hub ---- */
  function cycleOn(date, c) {
    const starts = [...(c.history || [])].filter((s) => s <= date).sort();
    if (!starts.length) return null;
    const start = starts[starts.length - 1], day = daysBetween(start, date) + 1;
    const nextStart = [...c.history].sort().find((s) => s > start);
    const known = nextStart ? daysBetween(start, nextStart) : null;
    const lo = known || c.min, hi = known || c.max, L = Math.round((lo + hi) / 2), ov = L - 14;
    let phase;
    if (day > hi) phase = "Period due"; else if (day <= 5) phase = "Period"; else if (day < ov - 2) phase = "Follicular"; else if (day <= ov + 1) phase = "Ovulation"; else phase = "Luteal";
    return { day, phase, length: L, ov, late: day > hi, lutealFrom: addDays(start, ov + 1), nextLo: addDays(start, lo), nextHi: addDays(start, hi) };
  }
  /* a message for the PT: days = [{ date, target, sum, meals: [{ meal, name, k }] }] */
  function ptText(days, one) {
    const n = (x) => Math.round(x || 0).toLocaleString("en-GB"), day = (d, o) => new Date(d + "T12:00").toLocaleDateString("en-GB", o).replace(",", "");
    const mac = (t) => `Protein ${n(t.p)}g · Carbs ${n(t.c)}g · Fat ${n(t.f)}g · Fibre ${n(t.fb)}g`, on = days.filter((d) => d.meals.length);
    const block = (d) => `*${day(d.date, { weekday: "short", day: "numeric", month: "short" })}*: ` + (d.meals.length ? `${n(d.sum.k)}${d.target ? ` of ${n(d.target)}` : ""} kcal\n${mac(d.sum)}\n${d.meals.map((m) => `• ${m.meal}: ${m.name} (${n(m.k)})`).join("\n")}` : "Not logged");
    if (!on.length) return "";
    if (one) return `Hey! Here's what I've eaten today 😊\n\n${block(on[0])}`;
    const av = sum(on.map((d) => d.sum)); KEYS.forEach((k) => { av[k] /= on.length; });
    const aims = on.map((d) => d.target).filter(Boolean), aim = aims.reduce((a, b) => a + b, 0) / aims.length, long = (d) => day(d, { weekday: "short", day: "numeric", month: "long" });
    return `Hey! Here's what I've eaten this last week 😊\n\n*${days.length > 1 ? `${long(days[0].date)} – ` : ""}${long(days[days.length - 1].date)}*\nDaily average: ${n(av.k)} kcal${aims.length ? ` (aiming for ${n(aim)}${new Set(aims).size > 1 ? " on average" : ""})` : ""}\n${mac(av)}\nLogged ${on.length} of ${days.length} day${days.length === 1 ? "" : "s"}\n\n${days.map(block).join("\n\n")}`;
  }
  function targetOn(date, s) {
    if (!s.deficit) return null;
    const c = s.cycleOn && s.cycle ? cycleOn(date, s.cycle) : null;
    return c && (c.phase === "Luteal" || c.phase === "Period due") ? s.maintenance : s.deficit;
  }
  const api = { iso, addDays, daysBetween, wordNumbers, search, suggest, measure, amounts, weight, foodKey, amountKey, dayLevel, ranges, goals, parse, dish, serves, weighs, potScale, ptText, KEYS, zero, forGrams, sum, per100, streak, cycleOn, targetOn };
  if (typeof module !== "undefined") module.exports = api; else root.Core = api;
})(this);
