/* Optional helper: Claude turns natural speech into a dish name, foods and weights.
   The API key stays on this phone (localStorage), is never part of a backup, and is only ever sent to Anthropic.
   Plain fetch, because the app has no build step to bundle the SDK with. */
(function (root) {
  "use strict";
  const URL = "https://api.anthropic.com/v1/messages", MODEL = "claude-haiku-5-5";
  const PRICE = { in: 0.1, out: 0.5 }, CAP = 1; // US dollars per million tokens; most this app will spend in a month
  const NUT = ["k", "p", "c", "f", "fb"];
  const num = { type: "number" }, str = { type: "string" };
  const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
  const SCHEMA = obj({
    title: str, reply: str, meal: { type: "string", enum: ["", "Breakfast", "Lunch", "Dinner", "Snack", "Drink"] }, cooked_weight_g: num, portions: num,
    items: { type: "array", items: obj({ keep: { type: "integer" }, food: str, name: str, grams: num, weight_was_given: { type: "boolean" }, per100g: obj({ k: num, p: num, c: num, f: num, fb: num }), unclear: { type: "string", enum: ["", "food", "amount"] }, heard: str, options: { type: "array", items: obj({ text: str, grams: num }) } }) },
  });

  const RULES = `You turn what someone says into a food diary entry for a UK home cook. They are often dictating while cooking, so expect no punctuation, misheard words, false starts and corrections ("no wait, 300").

You get the entry so far (which may be empty) and what they just said. Return the whole updated entry.

Fields
- title: the dish name, in sentence case, e.g. "Carrot cake oats". When they say what they are making ("I'm making carrot cake oats"), that is the title, not an ingredient. Keep the current title unless they change it. Use "" if they only list foods and no dish is named.
- items: every food in the entry after this message. If they only named a dish, leave items empty; do not invent a recipe unless they ask you to.
- items.keep: the number of the existing item this is, so its nutrition is kept; -1 for a new food. Leave an item out to remove it.
- items.food: the exact name from the food list, when one is truly the same food in the same state (cooked or dry). Otherwise "".
- items.name: a short plain name, e.g. "Pear".
- items.grams: the weight in grams. Convert millilitres, spoons, cups, tins (drained) and counts using typical UK sizes, e.g. a pear is about 150 g without the core, a medium carrot about 70 g. If no amount was said, use a sensible one.
- items.weight_was_given: true only when they said a weight or volume.
- items.per100g: typical UK values per 100 g for that food in that state: k = kcal, p = protein, c = carbohydrate without fibre, f = fat, fb = fibre, all in grams except kcal.
- items.unclear: "food" when a word could be misheard or you can't tell which food they mean; "amount" when they used a measure with no fixed size (a dollop, a splash, a bit, a bowl) and a wrong guess would noticeably change the numbers; otherwise "". Still fill in your best guess. Don't mark ordinary foods with a sensible usual size, or anything in their own words list.
- items.heard: when unclear, the words they used, e.g. "a dollop of yoghurt"; otherwise "".
- items.options: when unclear, 2 to 4 likely meanings, most likely first; otherwise empty. For a food, text is the exact name from the food list where there is one, and grams is 0. For an amount, text is a short description such as "Small dollop" and grams is the total weight.
- cooked_weight_g: weight of the finished dish if they said it, otherwise the current value, otherwise 0.
- portions: how many portions it makes if they said so ("enough for five days" is 5), otherwise the current value, otherwise 0.
- meal: only if they said which meal it is, otherwise "".
- reply: one short, warm sentence in plain British English: what you understood, or the single most useful question if a main ingredient has no amount. Don't ask here about anything marked unclear; the app asks that itself. No health advice, no praise for eating less.

For a batch cook, ingredients go in raw or dry unless they say otherwise. For a meal that was eaten, assume cooked. A brand or shop product you don't recognise still gets a sensible estimate. If the message has nothing to do with food, return the entry unchanged and say so in reply.`;

  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) { throw new Error("This phone wouldn't save that."); } } };
  const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  function usage() { let u; try { u = JSON.parse(store.get("ai-use")); } catch (_) {} return u && u.month === month() ? u : { month: month(), usd: 0, calls: 0 }; }
  function charge(x) { const u = usage(), t = (x.input_tokens || 0) + (x.cache_creation_input_tokens || 0) + (x.cache_read_input_tokens || 0); u.usd += (t * PRICE.in + (x.output_tokens || 0) * PRICE.out) / 1e6; u.calls++; try { store.set("ai-use", JSON.stringify(u)); } catch (_) {} }

  function request(said, draft, foods, pot, words = []) {
    const list = foods.map((f) => f.n).join("\n");
    const now = { kind: pot ? "batch cook" : "meal eaten", title: draft.title || "", cooked_weight_g: +draft.cooked || 0, portions: +draft.serves || 0, items: draft.items.map((x, i) => ({ number: i, name: x.n || x.label, grams: Math.round(x.g) })) };
    const cooked = pot ? [] : foods.filter((f) => f.pot).map((f) => `${f.n}: ${Math.round(f.dp)} g`);
    return { model: MODEL, max_tokens: 6000, system: `${RULES}\n\nFood list\n${list}${cooked.length ? `\n\nTheir cooked batches, with their usual serving. If they name one of these, use it rather than a similar food, and use that serving if they say "some", "a portion" or no amount.\n${cooked.join("\n")}` : ""}${words.length ? `\n\nTheir own words, already explained. Use these without asking.\n${words.map((w) => `${w.label} = ${w.kind === "food" ? w.n : `${w.g} g`}`).join("\n")}` : ""}`, output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } }, messages: [{ role: "user", content: `Entry so far:\n${JSON.stringify(now)}\n\nThey just said:\n${said}` }] };
  }

  /* Never trust numbers blindly: keep them in range, and work calories out again if they don't match the rest. */
  function sane(x) {
    if (!x || NUT.some((k) => !Number.isFinite(x[k]) || x[k] < 0)) return null;
    const v = { k: Math.min(900, x.k), p: Math.min(100, x.p), c: Math.min(100, x.c), f: Math.min(100, x.f), fb: Math.min(100, x.fb) };
    if (v.p + v.c + v.f + v.fb > 106) return null;
    const sum = 4 * v.p + 4 * v.c + 9 * v.f + 2 * v.fb; if (v.k < sum * 0.8 - 8) v.k = Math.round(sum); // higher is allowed: alcohol
    return v;
  }
  function tidy(a, draft, foods) {
    if (!a || !Array.isArray(a.items)) throw new Error("unreadable");
    const items = [], used = new Set();
    const query = (x) => x.unclear === "food" || x.unclear === "amount" ? { ask: { label: String(x.heard || x.name || "that").trim().slice(0, 80), food: x.unclear === "food", amount: x.unclear === "amount", options: (Array.isArray(x.options) ? x.options : []).filter((o) => o && String(o.text || "").trim() && (x.unclear === "food" || (o.grams > 0 && o.grams <= 20000))).slice(0, 4).map((o) => ({ text: String(o.text).trim().slice(0, 80), grams: Math.round(o.grams * 10) / 10 || 0 })) } } : {};
    for (const x of a.items.slice(0, 60)) {
      const g = Number.isFinite(x.grams) && x.grams > 0 ? Math.min(20000, Math.round(x.grams * 10) / 10) : 0; if (!g) continue;
      const old = Number.isInteger(x.keep) && !used.has(x.keep) ? draft.items[x.keep] : null;
      if (old && old.n) { used.add(x.keep); items.push({ from: old, g, guess: x.weight_was_given ? false : g === old.g ? !!old.guess : true, ...query(x) }); continue; }
      const food = foods.find((f) => f.n === x.food), per = food ? null : sane(x.per100g), name = String(x.name || x.food || "").trim().slice(0, 80);
      if (food) items.push({ food, g, guess: !x.weight_was_given, ...query(x) });
      else if (name && per) items.push({ made: { id: "ai", n: name[0].toUpperCase() + name.slice(1), st: "", ...per }, g, guess: !x.weight_was_given, ...query(x) });
      else if (name) items.push({ label: name, g, ask: { label: name, food: true, amount: false } });
    }
    const pos = (v, hi) => (Number.isFinite(v) && v > 0 && v <= hi ? Math.round(v) : 0);
    return { title: String(a.title || "").trim().slice(0, 80), reply: String(a.reply || "").trim().slice(0, 240), meal: a.meal || "", cooked: pos(a.cooked_weight_g, 30000), serves: pos(a.portions, 50), items };
  }

  async function ask(said, draft, foods, pot, words) {
    const key = store.get("claude-key"); if (!key) throw new Error("no key");
    if (usage().usd >= CAP) throw new Error("You've reached this month's $1 limit for the smart helper.");
    const stop = new AbortController(), slow = setTimeout(() => stop.abort(), 30000);
    try {
      let r;
      for (let go = 0; go < 2; go++) {
        r = await fetch(URL, { method: "POST", credentials: "omit", signal: stop.signal, headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify(request(said, draft, foods, pot, words)) });
        if (r.status < 500 || go) break; await new Promise((ok) => setTimeout(ok, 1200));
      }
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 403) throw new Error("Claude didn't accept your key. Check it in Settings.");
      if (r.status === 429) throw new Error("Claude is busy or your limit is reached. Try again in a minute.");
      if (!r.ok) throw new Error(/credit/i.test((d.error || {}).message || "") ? "Your Claude account is out of credit." : "Claude couldn't answer just now.");
      if (d.usage) charge(d.usage);
      if (d.stop_reason !== "end_turn") throw new Error("Claude couldn't make sense of that one.");
      let a; try { a = JSON.parse(d.content.filter((b) => b.type === "text").map((b) => b.text).join("")); return tidy(a, draft, foods); } catch (_) { throw new Error("Claude couldn't make sense of that one."); }
    } catch (e) { if (e.name === "AbortError") throw new Error("Claude took too long."); if (e instanceof TypeError) throw new Error("I couldn't reach Claude."); throw e; } finally { clearTimeout(slow); }
  }

  const api = { ask, request, tidy, sane, usage, CAP, on: () => !!store.get("claude-key"), setKey: (k) => { k = k.trim(); if (!/^sk-ant-(?!admin)[\w-]{20,}$/.test(k)) throw new Error("That doesn't look like a Claude API key. It starts with sk-ant-api."); store.set("claude-key", k); }, dropKey: () => store.set("claude-key", null) };
  if (typeof module !== "undefined") module.exports = api; else root.AI = api;
})(this);
