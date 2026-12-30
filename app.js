/* Nourish: screens. */
"use strict";
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n0 = (x) => Math.round(x || 0).toLocaleString("en-GB");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => Core.iso(new Date());
const nice = (d, o = { weekday: "long", day: "numeric", month: "long" }) => new Date(d + "T12:00").toLocaleDateString("en-GB", o);
const num = (v) => { const x = parseFloat(String(v).replace(",", ".")); return Number.isFinite(x) ? x : null; };
const MEALS = ["Breakfast", "Lunch", "Dinner", "Snack", "Drink"];
const OFF = "https://world.openfoodfacts.org/api/v2/product/";
let A = { logs: [], foods: [], saved: [], pots: [] }, SET = null, VIEW = "today", DAY = today(), LASTDAY = today(), RANGE = "week", SH = null, STREAM = null;

const ic = (d, s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = { cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', mic: '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>', scan: '<path d="M4 5v14M7 5v14M11 5v14M14 5v14M17 5v14M20 5v14"/>', moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', cog: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', plus: '<path d="M12 5v14M5 12h14"/>', heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', pot: '<path d="M5 9h14v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM3 9h18M9 5h6"/>', chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>' };

let toastT;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); toast(e.message || "That didn't work, try again"); } };

/* ---------- theme ---------- */
function theme() {
  let o = null; try { o = JSON.parse(localStorage.getItem("theme") || "null"); } catch (_) {}
  const h = new Date().getHours(), auto = h >= 19 || h < 6 ? "plum" : "blush";
  const t = o && o.day === today() && o.auto === auto ? o.t : auto;
  document.documentElement.dataset.theme = t; $('meta[name="theme-color"]').content = t === "plum" ? "#24122A" : "#FFF5F7"; return { t, auto };
}
function flip() { const { t, auto } = theme(); try { localStorage.setItem("theme", JSON.stringify({ day: today(), auto, t: t === "plum" ? "blush" : "plum" })); } catch (_) {} render(); }

/* ---------- reading the data ---------- */
const fibreGoal = () => SET.fibre || 25;
/* what was already on track the last time each day was shown, so only new wins are animated */
const SEEN = {};
const mealsOn = (d) => MEALS.filter((m) => A.logs.some((l) => l.date === d && l.meal === m));
const levelOf = (d) => Core.dayLevel(mealsOn(d));
const LEVELS = ["Nothing logged", "One thing", "Meal + snack or drink", "Two meals", "Three meals"];
const said = (d) => { const m = mealsOn(d); return m.length ? `, logged ${m.join(", ").toLowerCase()}` : ", nothing logged"; };
const itemSum = (l) => Core.sum(l.items);
const dayLogs = (d) => A.logs.filter((l) => l.date === d).sort((a, b) => a.at - b.at);
const dayTotal = (d) => Core.sum(dayLogs(d).map(itemSum));
const loggedDays = () => [...new Set(A.logs.map((l) => l.date))].sort();
const livePots = () => A.pots.filter((p) => p.left > 5 && !p.done).sort((a, b) => b.at - a.at);
/* Batches are served by grams unless Settings says portions. Grams need the cooked weight. */
const gramsMode = () => SET.serveBy !== "p";
const quickG = () => SET.quick || [60, 100, 150, 200];
const byGrams = (p) => !p.unweighed && (gramsMode() || !p.serves);
const canServe = (p) => !p.unweighed || p.serves > 0;
const needsWeight = (p) => !!p.unweighed && (gramsMode() || !p.serves);
const allFoods = (cooking) => [...A.foods.map((f) => ({ ...f, own: 1 })), ...(cooking ? [] : livePots().filter(canServe)).map((p) => ({ id: "pot:" + p.id, n: p.name, st: "", ...p.per, dp: startWith(p), own: 1, pot: p.id, serves: p.serves })), ...FOODS];
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 17 ? "Snack" : h < 21 ? "Dinner" : "Snack"; };
const title = (l) => l.title || l.items.map((i) => i.n.replace(/, (cooked|dry|raw|tinned, drained)$/, "")).join(", ");
const grams = (l) => l.items.reduce((t, i) => t + i.g, 0);
const mk = (food, g) => ({ n: food.n, g, ...Core.forGrams(food, g), fid: food.id, ...(food.pot ? { pot: food.pot } : {}) });
/* a food added to a plate; a whole portion of a batch isn't a guess */
const add = (food, g, guess) => ({ ...mk(food, g), guess: guess && !(food.pot && g === food.dp), est: food.est });
async function reload() { for (const s of ["logs", "foods", "saved", "pots"]) A[s] = await DB.all(s); }
const saveSet = async () => DB.put("settings", SET);

/* ---------- screens ---------- */
const NAV = [["today", "Today", "heart"], ["pots", "Batches", "pot"], ["cycle", "Cycle", "moon"], ["summary", "Summary", "chart"]];
function render() {
  theme();
  $("#nav").innerHTML = SET ? NAV.map(([id, t, i]) => `<button data-nav="${id}" ${VIEW === id ? 'aria-current="page"' : ""}>${ic(I[i], 21)}${t}</button>`).join("") : "";
  $("#nav").hidden = !SET; $("#nav").style.display = SET ? "" : "none";
  $("#view").innerHTML = !SET ? welcome() : { today: vToday, pots: vPots, cycle: vCycle, summary: vSummary }[VIEW]();
  loadPhotos();
}
async function loadPhotos() { for (const im of document.querySelectorAll("img[data-photo]")) { const p = await DB.get("photos", im.dataset.photo); if (p) im.src = p.src; else im.remove(); } }
const macros = (t, hit = {}, fresh = {}) => `<div class="four">${[["p", "Protein"], ["c", "Carbs"], ["f", "Fat"], ["fb", "Fibre"]].map(([k, name], i) => `<div class="${hit[k] ? "hit" : ""} ${fresh[k] ? "fresh" : ""}" style="--i:${i}"><span>${name}</span><strong>${n0(t[k])}g${hit[k] ? ' <b class="tick" role="img" aria-label="on track">✓</b>' : ""}</strong></div>`).join("")}</div>`;

const hint = (k, i, s) => { const r = Core.ranges(s.deficit, {})[k]; return r ? `about ${r[i]}` : "worked out"; };
function setFields(s) {
  const c = s.cycle || {};
  return `<div class="two"><label>Deficit days (kcal)<input name="deficit" inputmode="numeric" value="${s.deficit || ""}" placeholder="e.g. 2000"></label><label>Maintenance (kcal)<input name="maintenance" inputmode="numeric" value="${s.maintenance || ""}" placeholder="e.g. 2400"></label>
  <label>Protein, from (g)<input name="pmin" inputmode="numeric" value="${s.pmin || ""}" placeholder="e.g. 80"></label><label>Protein, to (g)<input name="pmax" inputmode="numeric" value="${s.pmax || ""}" placeholder="e.g. 110"></label></div>
  <label>Fibre goal (g)<input name="fibre" inputmode="numeric" value="${s.fibre || 25}"></label>
  <div class="two"><label>Carbs, from (g)<input name="carbmin" inputmode="numeric" value="${(s.carbs || [])[0] || ""}" placeholder="${hint("c", 0, s)}"></label><label>Carbs, to (g)<input name="carbmax" inputmode="numeric" value="${(s.carbs || [])[1] || ""}" placeholder="${hint("c", 1, s)}"></label>
  <label>Fat, from (g)<input name="fatmin" inputmode="numeric" value="${(s.fat || [])[0] || ""}" placeholder="${hint("f", 0, s)}"></label><label>Fat, to (g)<input name="fatmax" inputmode="numeric" value="${(s.fat || [])[1] || ""}" placeholder="${hint("f", 1, s)}"></label></div>
  <span class="xs muted">Leave carbs and fat empty and I'll work them out from each day's calorie target.</span>
  <label class="switch">Match my target to my cycle<input type="checkbox" name="cycleOn" ${s.cycleOn ? "checked" : ""}></label>
  <div class="two"><label>Shortest cycle (days)<input name="cmin" inputmode="numeric" value="${c.min || ""}" placeholder="e.g. 26"></label><label>Longest cycle (days)<input name="cmax" inputmode="numeric" value="${c.max || ""}" placeholder="e.g. 30"></label></div>
  ${(c.history || []).length ? "" : `<label>First day of my last period<input name="last" type="date" max="${today()}"></label>`}
  <p class="err" id="set-err" role="alert"></p>`;
}
function readFields(root, old) {
  const v = (k) => { const e = $(`[name=${k}]`, root); return e ? e.value.trim() : ""; }, s = structuredClone(old);
  const need = (k, lo, hi, what) => { const x = num(v(k)); if (x === null) return null; if (x < lo || x > hi) throw new Error(`${what} should be between ${n0(lo)} and ${n0(hi)}.`); return Math.round(x); };
  s.deficit = need("deficit", 1500, 5000, "Deficit calories"); s.maintenance = need("maintenance", 1500, 6000, "Maintenance calories");
  if (!s.deficit !== !s.maintenance) throw new Error("Add both calorie numbers, or leave both empty.");
  if (s.deficit > s.maintenance) throw new Error("Maintenance should be higher than deficit.");
  s.pmin = need("pmin", 20, 300, "Protein"); s.pmax = need("pmax", 20, 300, "Protein"); if (s.pmin && s.pmax && s.pmin > s.pmax) throw new Error("Protein 'from' should be lower than 'to'.");
  s.fibre = need("fibre", 5, 80, "Fibre") || 25;
  for (const [k, what] of [["carb", "Carbs"], ["fat", "Fat"]]) {
    const a = need(k + "min", 10, 700, what), b = need(k + "max", 10, 700, what), key = k === "carb" ? "carbs" : "fat";
    if (!a !== !b) throw new Error(`Add both ${what.toLowerCase()} numbers, or leave both empty.`); if (a > b) throw new Error(`${what} 'from' should be lower than 'to'.`);
    if (a) s[key] = [a, b]; else delete s[key];
  }
  s.cycleOn = $("[name=cycleOn]", root).checked;
  const lo = need("cmin", 18, 60, "Cycle length"), hi = need("cmax", 18, 60, "Cycle length"); if (lo && hi && lo > hi) throw new Error("Shortest cycle should be lower than longest.");
  s.cycle = { ...(s.cycle || {}), history: (s.cycle || {}).history || [], min: lo || hi || 28, max: hi || lo || 28 };
  if (v("last")) { if (v("last") > today()) throw new Error("That period date is in the future."); s.cycle.history = [v("last")]; }
  if (s.cycleOn && !s.cycle.history.length) throw new Error("Add the first day of your last period, or switch cycle matching off.");
  return s;
}
const welcome = () => `<div class="col" style="gap:8px;padding-top:12px"><h1>Hey gorgeous,<br><em>let's set you up.</em></h1><p class="muted">One minute, once. This stays on your phone, and you can change it any time.</p></div>
  <form class="card" id="welcome">${setFields({ cycleOn: true })}<button class="btn">Start logging</button><button type="button" class="btn plain" data-do="restore">I have a backup file</button></form>`;

function vToday() {
  const t = today(), logs = dayLogs(DAY), tot = dayTotal(DAY), target = Core.targetOn(DAY, SET), days = loggedDays(), st = Core.streak(days, t);
  const strip = Array.from({ length: 7 }, (_, i) => Core.addDays(DAY > Core.addDays(t, -7) ? t : DAY, i - 6));
  const cy = SET.cycleOn ? Core.cycleOn(DAY, SET.cycle) : null, g = Core.goals(tot, target, SET), met = g.all, was = SEEN[DAY], fresh = was ? Object.fromEntries(Object.keys(g).map((k) => [k, g[k] && !was[k]])) : {}, pct = target ? Math.min(100, (tot.k / target) * 100) : 0, pLeft = SET.pmin ? SET.pmin - Math.round(tot.p) : 0, fLeft = fibreGoal() - Math.round(tot.fb);
  SEEN[DAY] = { ...g, pct };
  const left = target ? target - tot.k : 0;
  const hello = DAY !== t ? `<h1>${nice(DAY, { weekday: "long" })}<br><em>${logs.length ? "looking back." : "nothing logged."}</em></h1>` : `<h1>Hey gorgeous,<br><em>${logs.length ? "look at you go." : "what's first?"}</em></h1>`;
  const top = topSaved();
  return `<div class="row between" style="align-items:flex-start"><div class="col"><span class="sm muted">${nice(DAY)}</span>${hello}</div><div class="row"><button class="round" data-do="flip" aria-label="Switch between day and evening look">${ic(document.documentElement.dataset.theme === "plum" ? I.sun : I.moon, 20)}</button><button class="round" data-do="settings" aria-label="Settings">${ic(I.cog, 20)}</button></div></div>
  <section class="card" style="padding:16px 18px"><div class="row between base"><h3>${st ? `${st}-day streak` : "Start a streak"}</h3><span class="xs muted">Consistency over perfection</span></div>
  <div class="week">${strip.map((d) => `<button class="l${levelOf(d)} ${d === DAY ? "sel" : ""}" data-day="${d}" aria-label="${nice(d)}${said(d)}"><i></i>${nice(d, { weekday: "narrow" })}</button>`).join("")}</div>
  <div class="row between"><button class="btn plain" style="width:auto;padding:0" data-day="${Core.addDays(DAY, -1)}">← Day before</button>${DAY !== t ? `<button class="btn plain" style="width:auto;padding:0" data-day="${t}">Back to today</button>` : ""}</div></section>
  <section class="card ${met ? "met" : ""} ${fresh.all ? "fresh" : ""}" id="logged">${fresh.all ? `<span class="sparks" aria-hidden="true">${"<i></i>".repeat(9)}</span>` : ""}<div class="row between base"><span class="sm muted" style="font-weight:600">${DAY === t ? "Logged today" : "Logged"}</span><span class="big">${n0(tot.k)} <span class="sm muted" style="font-family:'DM Sans'">${target ? `of ${n0(target)} ` : ""}kcal</span></span></div>
  ${target ? `<div class="bar"><b style="width:${pct}%;--from:${was ? was.pct : pct}%"></b></div>` : ""}${macros(tot, g, fresh)}
  <span class="sm muted">${[target ? (left > 0 ? `About ${n0(left)} kcal to go` : "You've reached today's target. If you're hungry, eat.") : "", met ? "Protein, fibre and calories all on track\u00a0✓" : pLeft > 0 ? `${n0(pLeft)}g protein to go` : SET.pmin ? "Protein done ✓" : "", met ? "" : fLeft > 0 ? `${n0(fLeft)}g fibre to go` : "Fibre done ✓"].filter(Boolean).join(" · ")}</span></section>
  <div class="three"><button class="act main" data-do="snap">${ic(I.cam)}Snap</button><button class="act" data-do="say">${ic(I.mic)}Say it</button><button class="act" data-do="scan">${ic(I.scan)}Scan</button></div>
  ${top.length ? `<div class="chips" aria-label="One-tap favourites">${top.map((s) => `<button class="chip" data-quick="${s.id}">+ ${esc(s.name)}</button>`).join("")}</div>` : ""}
  ${cy ? `<div class="note"><strong class="sm">Day ${cy.day} · ${cy.phase === "Period due" ? "period due" : cy.phase.toLowerCase()}</strong><span class="sm">${phaseTip(cy.phase)}</span></div>` : ""}
  <section class="col" style="gap:10px"><h2>${DAY === t ? "Today's plate" : "On your plate"}</h2><button class="btn" data-do="plate">Make a plate</button>${logs.map((l) => `<button class="item" data-log="${l.id}">${l.photo ? `<img data-photo="${l.photo}" alt="">` : ""}<span class="grow"><span class="xs muted">${esc(l.meal)}</span><strong>${esc(title(l))}</strong></span><span class="sm muted" style="white-space:nowrap">${n0(grams(l))}g · ${n0(itemSum(l).k)}</span></button>`).join("")}
  </section>
  ${livePots().length ? `<section class="col" style="gap:10px"><h2>Your batches</h2><div class="two">${livePots().slice(0, 4).map(potCard).join("")}</div></section>` : ""}`;
}
const phaseTip = (p) => ({ Period: "Be gentle with yourself. Beans, greens and lean meat are good sources of iron.", Follicular: "A good stretch for steady meals and stronger gym sessions.", Ovulation: "Keep protein in every meal, and keep water nearby.", Luteal: "Cravings often show up now, so your target is maintenance. Greek yoghurt with 2 squares of dark chocolate is a lovely planned treat.", "Period due": "Your period could start any day. Log it on the Cycle tab when it does." }[p]);
function topSaved() { const c = {}; A.logs.forEach((l) => { if (l.saved) c[l.saved] = (c[l.saved] || 0) + 1; }); return [...A.saved].sort((a, b) => (c[b.id] || 0) - (c[a.id] || 0)).slice(0, 8); }
const potCard = (p) => { const live = p.left > 5 && !p.done; return `<button class="pot" data-pot="${p.id}"><strong>${esc(p.name)}</strong><span class="xs">${!live ? "All gone" : needsWeight(p) ? "Add its cooked weight" : byGrams(p) ? `${n0(p.left)}g left · ${n0(p.per.k)} kcal per 100g` : `${shares(p)} portion${shares(p) === 1 ? "" : "s"} left · ${n0((p.per.k * p.cooked) / 100 / p.serves)} kcal each`}</span></button>`; };

function vPots() {
  const live = livePots(), old = A.pots.filter((p) => !live.includes(p)).sort((a, b) => b.at - a.at);
  return `<h1>Batch cooking<br><em>your meal prep.</em></h1><div class="card"><p class="sm">Say what you're making and what goes in. When you eat some, add it from Make a plate on Today.</p><button class="btn" data-do="newpot">New batch</button></div>
  ${live.length ? `<h2>On the go</h2><div class="two">${live.map(potCard).join("")}</div>` : ""}${old.length ? `<h2>Cook again</h2><div class="two">${old.slice(0, 20).map(potCard).join("")}</div>` : ""}
  <h2>One-tap favourites</h2>${A.saved.length ? A.saved.map((s) => `<button class="item" data-saved="${s.id}"><span class="grow"><strong>${esc(s.name)}</strong><span class="xs muted">${esc(s.items.map((i) => `${i.n} ${n0(i.g)}g`).join(", "))}</span></span><span class="sm muted">${n0(Core.sum(s.items).k)}</span></button>`).join("") : `<p class="muted sm">When you log a meal, tick "Save as a favourite" and it appears here and on Today.</p>`}`;
}

const PH = [["Period", "#E0607E"], ["Follicular", "#B08898"], ["Ovulation", "#C99AD6"], ["Luteal", "var(--accent)"]];
function vCycle() {
  const c = SET.cycleOn ? Core.cycleOn(today(), SET.cycle) : null;
  if (!c) return `<h1>Your cycle &amp;<br><em>your plate</em></h1><div class="card"><p>Turn on cycle matching to see your phase and how your eating changes through the month.</p><button class="btn" data-do="settings">Set it up</button></div>`;
  const w = [5, Math.max(1, c.ov - 8), 4, Math.max(1, c.length - c.ov - 1)], starts = SET.cycle.history.length;
  const by = {}; loggedDays().filter((d) => d < today()).forEach((d) => { const x = Core.cycleOn(d, SET.cycle); if (!x || x.phase === "Period due") return; (by[x.phase] = by[x.phase] || []).push(dayTotal(d)); });
  const avg = PH.map(([p, col]) => { const xs = by[p] || []; return { p, col, n: xs.length, k: xs.length ? Core.sum(xs).k / xs.length : 0 }; }), mx = Math.max(1, ...avg.map((x) => x.k));
  const s = (d) => nice(d, { day: "numeric", month: "short" });
  return `<div class="col"><span class="sm muted">Day ${c.day} of about ${c.length}</span><h1>Your cycle &amp;<br><em>your plate</em></h1></div>
  <section class="card"><div class="phase">${PH.map(([p, col], i) => `<span style="flex:${w[i]};background:${col}"></span>`).join("")}<b style="left:${Math.min(98, ((c.day - 0.5) / c.length) * 100)}%"></b></div>
  <div class="row between xs muted">${PH.map(([p]) => `<span ${p === c.phase ? 'style="color:var(--ink);font-weight:600"' : ""}>${p}${p === c.phase ? " · now" : ""}</span>`).join("")}</div>
  <p class="sm">${c.late ? "Your period is later than your usual range." : `Next period around <strong>${s(c.nextLo)} – ${s(c.nextHi)}</strong>`}${c.phase === "Period" || c.phase === "Follicular" || c.phase === "Ovulation" ? ` · luteal phase from about ${s(c.lutealFrom)}` : ""}</p><p class="xs muted">These are estimates from your dates. Don't use them for contraception.</p>
  <button class="btn alt" data-do="period">Log period start</button></section>
  <div class="note"><strong class="sm">This week's gentle plan</strong><span class="sm">${phaseTip(c.phase)}</span></div>
  <section class="card"><div class="row between base"><h2>Your patterns</h2><span class="xs muted">${starts >= 4 ? "Average a day" : `Early look · clearer after 3 cycles`}</span></div>
  ${avg.some((x) => x.n) ? `<div class="cols" style="grid-template-columns:repeat(4,1fr)">${avg.map((x) => `<div><b>${x.n ? n0(x.k) : "–"}</b><i style="height:${x.n ? 10 + (x.k / mx) * 70 : 3}px;background:${x.col}"></i><span class="muted">${x.p}</span></div>`).join("")}</div>` : `<p class="muted sm">Your first pattern shows up once you've logged a full day.</p>`}</section>
  ${SET.cycle.history.length ? `<details class="card"><summary style="font-weight:600;min-height:28px">Period starts logged</summary>${[...SET.cycle.history].sort().reverse().map((d) => `<div class="row between"><span>${nice(d, { day: "numeric", month: "long", year: "numeric" })}</span><button class="btn plain" style="width:auto" data-unperiod="${d}">Remove</button></div>`).join("")}</details>` : ""}`;
}

/* the month as a picture: the deeper the pink, the more of that day was logged */
function monthPicture(from, end) {
  const ds = Array.from({ length: Core.daysBetween(from, end) + 1 }, (_, i) => Core.addDays(from, i)), gap = (new Date(from + "T12:00").getDay() + 6) % 7, lv = ds.map(levelOf), n = (f) => lv.filter(f).length, full = n((x) => x === 4), part = n((x) => x > 0 && x < 4);
  return `<section class="card" id="month"><div class="row between base"><h2>Your month in pink</h2><span class="xs muted">Tap a day to see it</span></div>
  <div class="month"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>${ds.map((d, i) => `<button class="l${lv[i]}" data-goto="${d}" ${i ? "" : `style="grid-column-start:${gap + 1}"`} aria-label="${nice(d)}${said(d)}">${+d.slice(8)}</button>`).join("")}</div>
  <p class="sm">${full} full day${full === 1 ? "" : "s"} · ${part} partly logged · ${n((x) => !x)} not logged</p>
  <div class="key">${[1, 2, 3, 4].map((l) => `<span><i class="l${l}"></i>${LEVELS[l]}</span>`).join("")}</div></section>`;
}
function vSummary() {
  const span = RANGE === "week" ? 7 : 30, end = today(), from = Core.addDays(end, 1 - span);
  const days = loggedDays().filter((d) => d >= from && d <= end), tots = days.map(dayTotal), N = days.length || 1, av = Core.sum(tots); Core.KEYS.forEach((k) => { av[k] /= N; });
  const logs = A.logs.filter((l) => l.date >= from && l.date <= end), fav = {}; logs.forEach((l) => { const t = title(l); fav[t] = (fav[t] || 0) + 1; });
  const favs = Object.entries(fav).filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const e = [av.p * 4, av.c * 4, av.f * 9], fibre = tots.filter((t) => Math.round(t.fb) >= fibreGoal()).length, prot = SET.pmin ? tots.filter((t) => t.p >= SET.pmin).length : 0;
  const good = [], more = [];
  if (days.length >= 2) {
    if (fibre >= N / 2) good.push(`Fibre reached ${fibreGoal()}g on ${fibre} of ${N} days.`); else more.push("Fibre: beans, lentils, veg or berries all help.");
    if (SET.pmin) { if (prot >= N / 2) good.push(`Protein on track on ${prot} of ${N} days.`); else more.push("Protein: try eggs, Greek yoghurt or an extra bit of chicken earlier in the day."); }
    if (!good.length) good.push(`You logged ${days.length} days. That's the habit building.`);
    if (!more.length) more.push("More of the same. Try one new veg this week.");
  }
  const s = (d) => nice(d, { day: "numeric", month: "short" }), dot = (c) => `<i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:5px"></i>`;
  return `<div class="seg"><button data-range="week" aria-pressed="${RANGE === "week"}">Week</button><button data-range="month" aria-pressed="${RANGE === "month"}">Month</button></div>
  <div class="col"><span class="sm muted">${s(from)} – ${s(end)}</span><h1>${days.length ? `You showed up<br><em>${days.length} of ${span} days.</em>` : `Nothing here yet,<br><em>and that's fine.</em>`}</h1></div>
  ${RANGE === "month" && days.length ? monthPicture(from, end) : ""}
  ${days.length ? `<section class="card"><div class="row between base"><span class="sm muted" style="font-weight:600">Average on logged days</span><span class="big">${n0(av.k)} <span class="sm muted" style="font-family:'DM Sans'">kcal</span></span></div>
  <div class="split"><span style="flex:${e[0] || 1};background:var(--accent)"></span><span style="flex:${e[1] || 1};background:var(--mid)"></span><span style="flex:${e[2] || 1};background:var(--deep)"></span></div>
  <div class="four"><div><span>${dot("var(--accent)")}Protein</span><strong>${n0(av.p)}g</strong></div><div><span>${dot("var(--mid)")}Carbs</span><strong>${n0(av.c)}g</strong></div><div><span>${dot("var(--deep)")}Fat</span><strong>${n0(av.f)}g</strong></div><div><span>Fibre</span><strong>${n0(av.fb)}g</strong></div></div></section>` : ""}
  ${favs.length ? `<h2>Your favourites</h2><section class="card" style="gap:0;padding:6px 16px">${favs.map(([t, c]) => `<div class="row between" style="padding:10px 0"><strong>${esc(t)}</strong><span class="muted sm">${c} times</span></div>`).join("")}</section>` : ""}
  ${good.length ? `<div class="two"><div class="note"><strong class="sm">Going well</strong><span class="sm">${good.join(" ")}</span></div><div class="card" style="padding:14px;gap:4px"><strong class="sm">A bit more of</strong><span class="sm">${more.join(" ")}</span></div></div>` : ""}
  <section class="card"><h3>For my PT</h3><p class="sm muted">Your meals, calories and macros as a message, ready to paste.</p><button class="btn" data-do="pt">Copy for my PT</button></section>
  <section class="card"><h3>Life Hub</h3><p class="sm muted">Sends your daily totals and meal names. Photos and cycle dates stay on your phone.</p><button class="btn" data-do="hub">Send to Life Hub</button>${SET.sent ? `<span class="xs muted">Last shared ${nice(SET.sent, { day: "numeric", month: "long" })}</span>` : ""}</section>`;
}

/* ---------- the sheet ---------- */
const sheet = $("#sheet");
function openSheet(s) { if (isEntry(s) && s.was === undefined) s.was = snap(s); SH = s; drawSheet(); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function closeSheet() { stopCam(); SH = null; saveDraft(); if (sheet.open) sheet.close(); render(); }
sheet.addEventListener("cancel", (e) => { if (e.target !== sheet) return; e.preventDefault(); leave(); });
sheet.addEventListener("close", () => { if (sheet.open) return; if (SH && dirty(root())) { sheet.showModal(); return leave(); } stopCam(); SH = null; }); // ignore a late "close" if a new sheet is already up

/* ---------- never losing what she's in the middle of ---------- */
const isEntry = (s) => s.kind === "log" || s.kind === "pot";
const snap = (s) => JSON.stringify([(s.text || "").trim(), s.title || "", s.items.map((i) => [i.n || i.label, i.g]), String(s.cooked ?? ""), String(s.serves ?? ""), !!s.photoSrc, s.photo || "", s.id ? s.meal : ""]);
const BLANK = snap({ items: [] });
const dirty = (s) => !!s && isEntry(s) && snap(s) !== s.was;
const root = () => { let s = SH; while (s && s.back) s = s.back; return s; };
const sure = async (title, text, yes) => { const r = await pop({ title, text, options: ["Keep going"], main: true, acts: [["go", yes]] }); return !!r && r.act === "go"; };
/* the ✕: from inside "Search foods" and the like it goes back to the meal or recipe; from there it asks before throwing work away */
const leave = guard(async () => {
  if (!SH || asker.open) return; keep(); const sh = SH, b = sh.back;
  if (sh.typed && !(await sure("Discard this food?", "You haven't saved the numbers from its label yet.", "Discard it"))) return;
  if (b && isEntry(b) && (dirty(b) || b.items.length || b.text)) { stopCam(); return openSheet(b); }
  const pot = sh.kind === "pot", old = sh.id || sh.edit;
  if (dirty(sh) && !(await sure(old ? "Discard your changes?" : `Discard this ${pot ? "recipe" : "meal"}?`, old ? "They haven't been saved yet." : `${sh.title ? `${sh.title} hasn't` : "It hasn't"} been saved yet. If you discard it, you'll have to start again.`, old ? "Discard changes" : "Discard it"))) return;
  if (SH === sh) closeSheet();
});
/* a copy of the unfinished meal or recipe is kept on the phone, in case the app is closed part-way */
let draftT;
async function saveDraft() { clearTimeout(draftT); if (!SET) return; try { const s = root(); if (dirty(s)) { const { wait, err, ...x } = s; await DB.put("settings", { id: "draft", sheet: x }); } else await DB.del("settings", "draft"); } catch (e) { console.error(e); } }
const draftSoon = () => { clearTimeout(draftT); draftT = setTimeout(saveDraft, 400); };
async function resume() {
  const d = await DB.get("settings", "draft"), s = d && d.sheet; if (!s || !Array.isArray(s.items)) return;
  if ((s.id && !A.logs.some((l) => l.id === s.id)) || (s.edit && !A.pots.some((p) => p.id === s.edit))) return DB.del("settings", "draft");
  openSheet({ ...s, reply: `Here's where you left off${s.kind === "log" && s.date !== today() ? `. This one is for ${nice(s.date)}` : ""}.` });
}

/* ---------- a small pop-up with choices ---------- */
const asker = $("#ask");
/* gives back { i } for a choice, { text } for something typed, { act } for a plain button, or null if it was closed */
function pop({ title, text, options = [], main, acts = [], input, numeric, remember }) {
  return new Promise((ok) => {
    let out = null; const done = (x) => { const r = $("#ask-keep", asker); out = x && r ? { ...x, keep: r.checked } : x; asker.close(); };
    asker.innerHTML = `<div class="sheet"><h2 id="ask-title">${esc(title)}</h2><p>${esc(text)}</p>${options.map((o, i) => `<button class="btn ${main ? "" : "alt"}" data-ans="${i}">${esc(o)}</button>`).join("")}${input ? `<form class="row"><input id="ask-in" ${numeric ? 'inputmode="decimal"' : 'autocapitalize="off"'} placeholder="${esc(input)}" aria-label="${esc(input)}"><button class="btn" style="width:auto">Use</button></form>` : ""}${remember ? '<label class="switch">Remember this for next time<input type="checkbox" id="ask-keep" checked></label>' : ""}${acts.map(([a, t]) => `<button class="btn plain" data-act="${a}">${esc(t)}</button>`).join("")}</div>`;
    asker.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.ans) done({ i: +b.dataset.ans }); else if (b.dataset.act) done({ act: b.dataset.act }); };
    asker.onsubmit = (e) => { e.preventDefault(); const v = $("#ask-in").value.trim(); if (v) done({ text: v }); };
    asker.onclose = () => ok(out);
    asker.showModal();
  });
}

/* ---------- "just to clarify" ---------- */
const learned = () => SET.words || [];
async function learn(w) { SET.words = [...learned().filter((x) => x.kind !== w.kind || x.key !== w.key), w].slice(-200); await saveSet(); }
const learnFood = (ask, food, pot) => food.pot ? null : learn({ kind: "food", key: Core.foodKey(ask.label, pot), label: ask.label, n: food.n });
/* swap in the food she meant, with the amount she said; an unclear amount is asked about next */
function settle(sh, i, food) {
  const it = sh.items[i], a = it.ask, w = a.how ? Core.weight(food, a.how) : { grams: it.g, guess: !!it.guess }, known = a.amount && a.how && learned().find((x) => x.kind === "amount" && x.key === Core.amountKey(a.how.word, food));
  sh.items[i] = { ...add(food, Math.round((known ? known.g * a.how.qty : w.grams) * 10) / 10, known ? false : w.guess), ...(a.amount && !known ? { ask: { ...a, food: false, label: a.how ? `${a.how.qty === 1 ? "a" : a.how.qty} ${a.how.word}${a.how.qty > 1 ? "s" : ""} of ${food.n}` : a.label } } : {}) };
}
async function clarify(sh) {
  const pot = sh.kind === "pot"; let i;
  while (SH === sh && (i = sh.items.findIndex((x) => x.ask)) >= 0) {
    const it = sh.items[i], ask = it.ask, foods = allFoods(pot);
    if (ask.food) {
      const near = ask.options && ask.options.length ? ask.options.map((o) => o.text) : Core.suggest(ask.tried || ask.label, foods, pot ? "r" : "c").map((f) => f.n), opts = [...new Set([...(it.n && !ask.tried ? [it.n] : []), ...near])].slice(0, 4);
      const r = await pop({ title: "Just to clarify", text: ask.tried && !opts.length ? `I don't know “${ask.tried}” either. Try another name, or add it from its packet.` : opts.length ? `When you say “${ask.label}”, do you mean…` : `I don't know “${ask.label}”. What is it?`, options: opts, input: opts.length ? "Something else" : "Another name for it", remember: true, acts: [["label", "Add it from its packet"], ["remove", "Leave it out"], ["skip", "Decide later"]] });
      if (SH !== sh) return;
      if (!r || r.act === "skip") { if (it.n && ask.amount) ask.food = false; else { if (!it.n) it.later = ask; delete it.ask; } }
      else if (r.act === "remove") sh.items.splice(i, 1);
      else if (r.act === "label") return openSheet({ kind: "label", back: sh, i, q: ask.tried || ask.label, keep: r.keep });
      else {
        const text = r.text || opts[r.i], low = text.toLowerCase(), hit = Core.search(text, foods, pot ? "r" : "c", 1)[0], food = foods.find((f) => f.n.toLowerCase() === low) || (r.text && hit && hit.s >= 0.95 ? hit.f : null);
        if (food) { settle(sh, i, food); if (r.keep) await learnFood(ask, food, pot); }
        else if (r.i !== undefined && it.n === text) { if (ask.amount) ask.food = false; else delete it.ask; }
        else if (AI.on()) { delete it.ask; if (r.keep) await learn({ kind: "food", key: Core.foodKey(ask.label, pot), label: ask.label, n: text }); sh.text = `By "${ask.label}" I meant ${text}.`; await addText(); if (SH !== sh) return; if (sh.err) { drawSheet(); return; } }
        else { ask.tried = text; delete ask.options; }
      }
    } else {
      const food = foods.find((f) => f.n === it.n), m = ask.how || Core.measure(ask.label.toLowerCase(), foods), opts = ask.options && ask.options.length ? ask.options : Core.amounts(m && m.word ? m : { word: "", qty: 1 }, food);
      const r = await pop({ title: "Just to clarify", text: `${ask.bad ? "I need that as a number of grams. " : ""}How much is “${ask.label}”?`, options: opts.map((o) => `${o.text}, about ${o.grams}g`), input: "Or type the grams", numeric: true, remember: true, acts: [["skip", `Not sure, go with ${Math.round(it.g * 10) / 10}g`]] });
      if (SH !== sh) return;
      if (!r || r.act) delete it.ask;
      else {
        const g = r.text ? num(r.text) : opts[r.i].grams; if (!(g > 0 && g <= 20000)) { ask.bad = true; continue; }
        Object.assign(it, rescale(it, g), { guess: false }); delete it.ask;
        if (r.keep) { const one = m && m.word && it.n; await learn({ kind: "amount", key: one ? Core.amountKey(m.word, it) : ask.label.toLowerCase(), label: one ? `a ${m.word} of ${it.n}` : ask.label, g: Math.round((one ? g / m.qty : g) * 100) / 100 }); }
      }
    }
    drawSheet();
  }
}
const head = (t) => `<div class="row between"><h2>${t}</h2><button class="x" data-do="close" aria-label="${SH.back && isEntry(SH.back) ? "Back" : "Close"}">✕</button></div>`;
function drawSheet() { sheet.innerHTML = `<div class="sheet">${{ log: sLog, pot: sPot, portion: sPortion, pick: sPick, label: sLabel, scan: sScan, settings: sSettings, saved: sSaved, period: sPeriod, pt: sPt }[SH.kind]()}</div>`; loadPhotos(); draftSoon(); }
const newLog = (x = {}) => ({ kind: "log", items: [], text: "", meal: mealNow(), date: DAY, was: BLANK, ...x });

const PARTS = [[0.5, "½"], [1, "1"], [1.5, "1½"], [2, "2"]];
const onePart = (p) => p.cooked / p.serves;
const partNum = (p, g) => Math.round((g / onePart(p)) * 100) / 100;
const partsOf = (p, g) => { const n = partNum(p, g); return `${n} portion${n === 1 ? "" : "s"}`; };
const lineHTML = (it, i) => {
  const p = SH.kind === "log" && it.pot && A.pots.find((x) => x.id === it.pot); if (!p || !canServe(p)) return plainLine(it, i);
  return `<div class="line"><button class="name" data-pick="${i}" aria-label="Change ${esc(it.n)}">${esc(it.n)}<small>${n0(it.k)} kcal · ${n0(it.p)}g protein</small></button>${p.unweighed ? `<div class="g por"><input inputmode="decimal" data-q="${i}" value="${partNum(p, it.g)}" aria-label="Portions of ${esc(it.n)}"></div>` : `<div class="g"><input inputmode="decimal" data-g="${i}" value="${Math.round(it.g * 10) / 10}" aria-label="Grams of ${esc(it.n)}"></div>`}<button class="del" data-rm="${i}" aria-label="Remove ${esc(it.n)}">✕</button><div class="chips wrap">${byGrams(p) ? gramChips(it.g, i) : PARTS.map(([x, t]) => `<button class="chip" data-part="${x}" data-i="${i}" aria-pressed="${Math.abs(it.g - x * onePart(p)) < 1}" aria-label="${t} portion${x > 1 ? "s" : ""} of ${esc(it.n)}">${t}</button>`).join("")}</div></div>`;
};
const gramChips = (g, i) => quickG().map((x) => `<button class="chip" data-gq="${x}" ${i === undefined ? "" : `data-i="${i}"`} aria-pressed="${num(g) === x}">${x}g</button>`).join("");
const potChips = () => { const ps = livePots(); return ps.length ? `<h3>From your batches</h3><div class="chips wrap">${ps.map((p) => { const on = SH.items.some((i) => i.pot === p.id); return `<button class="chip" data-from="${p.id}" aria-pressed="${on}">${on ? "✓ " : "+ "}${esc(p.name)}</button>`; }).join("")}</div>` : ""; };
const plainLine = (it, i) => it.n ? `<div class="line"><button class="name" data-pick="${i}" aria-label="Change ${esc(it.n)}">${esc(it.n)}<small>${n0(it.k)} kcal · ${n0(it.p)}g protein${it.guess ? ' · <span class="flag">guessed weight</span>' : it.ai ? ' · <span class="flag">estimate</span>' : it.est ? ' · <span class="flag">typical recipe</span>' : ""}</small></button><div class="g"><input inputmode="decimal" data-g="${i}" value="${Math.round(it.g * 10) / 10}" aria-label="Grams of ${esc(it.n)}"></div><button class="del" data-rm="${i}" aria-label="Remove ${esc(it.n)}">✕</button></div>`
  : `<div class="line miss"><button class="name" data-pick="${i}">${esc(it.label)}<small class="flag">Not sure what this is. Tap to choose.</small></button><div class="g"><input inputmode="decimal" data-g="${i}" value="${it.g}" aria-label="Grams"></div><button class="del" data-rm="${i}" aria-label="Remove">✕</button></div>`;
const totalHTML = (name = "Total") => { const t = Core.sum(SH.items); return `<div id="tot" class="col" style="gap:10px"><div class="row between base"><span class="muted sm" id="totname">${name}</span><span class="big">${n0(t.k)} <span class="sm muted">kcal</span></span></div>${macros(t)}</div>`; };
const example = (pot) => SH.plate ? "Two chicken thighs and some broccoli" : SH.items.length || SH.title ? (AI.on() ? "Add or change anything: 'make it 300g oats and take out the raisins'" : "Add more: 'and a tablespoon of honey'") : pot ? "I'm making carrot cake oats with 200g oats, 2 grated carrots and 300ml milk. " + (gramsMode() ? "It weighs 900g cooked" : "It makes 5 portions") : "I had 150g bulgur wheat, two chicken thighs and some broccoli";
const textBox = (pot) => `${SH.reply ? `<div class="note" role="status"><span>${esc(SH.reply)}</span></div>` : ""}<label>${SH.plate ? "Anything else on the plate?" : SH.items.length || SH.title ? "Anything to add or change?" : pot ? "Tell me what you're making" : "Tell me what you had"}<textarea id="text" rows="4" placeholder="${esc(example(pot))}">${esc(SH.text)}</textarea></label>${AI.on() ? "" : '<span class="xs muted">For everyday speech, <button class="inline" data-do="smart">turn on the smart helper</button>.</span>'}<button class="btn ${SH.items.length ? "alt" : ""}" data-do="work" ${SH.wait ? "disabled" : ""}>${SH.wait ? "Working it out…" : SH.items.length ? "Update" : "Work it out"}</button>`;
function sLog() {
  const src = SH.photoSrc ? `src="${SH.photoSrc}"` : SH.photo ? `data-photo="${SH.photo}"` : "";
  return `${head(SH.id ? "Edit meal" : SH.plate ? "Make a plate" : "Log a meal")}${src ? `<img class="hero" ${src} alt="Your meal">` : ""}
  <div class="chips wrap">${MEALS.map((m) => `<button class="chip" data-meal="${m}" aria-pressed="${SH.meal === m}">${m}</button>`).join("")}</div>
  ${potChips()}${SH.plate && SH.items.length ? `${SH.items.map(lineHTML).join("")}<div class="card plate">${totalHTML("Whole plate")}</div>` : ""}
  ${textBox(false)}${SH.err ? `<p class="err" role="alert">${esc(SH.err)}</p>` : ""}
  ${SH.plate ? "" : SH.items.map(lineHTML).join("")}<div class="two"><button class="btn alt" data-do="pickNew">Search foods</button><button class="btn alt" data-do="${src ? "unphoto" : "addphoto"}">${src ? "Remove photo" : "Add photo"}</button></div>
  ${SH.items.length ? `${SH.plate ? "" : totalHTML()}${SH.id || SH.saved ? "" : `<label class="switch">Save as a favourite<input type="checkbox" id="fav" ${SH.fav ? "checked" : ""}></label>`}<label>Name (optional)<input id="title" value="${esc(SH.title || "")}" placeholder="e.g. Carrot cake porridge"></label><button class="btn" data-do="savelog">${SH.id ? "Save changes" : "Log it"}</button>` : ""}
  ${SH.id ? `<button class="btn alt" data-do="again">Log this again today</button><button class="btn plain" data-do="dellog">Delete</button>` : ""}`;
}
/* "what would my serving be?", worked out before the batch is saved */
const asIs = (x) => x === null || x === undefined ? "" : Math.round(x * 100) / 100;
function serving() {
  const w = num(SH.cooked), s = num(SH.serves), y = SH.try || (gramsMode() ? { by: "g", v: "100" } : { by: "p", v: "1" }), v = num(y.v), whole = y.by === "p" ? s : w;
  const share = v > 0 && whole > 0 ? v / whole : null;
  return { share, p: y.by === "p" ? y.v : share && s > 0 ? asIs(share * s) : "", g: y.by === "g" ? y.v : share && w > 0 ? Math.round(share * w) : "",
    msg: share > 1.001 ? "That's more than the whole batch." : share || !(v > 0) ? "" : y.by === "p" ? "Fill in how many portions it makes, and I'll work this out." : "Fill in the cooked weight above and I can work out grams. Food changes weight as it cooks, so I'd only be guessing without it." };
}
const servingOut = () => { const x = serving(); if (!x.share) return `<p class="sm muted" id="try">${x.msg}</p>`; const t = Core.sum(SH.items); Core.KEYS.forEach((k) => { t[k] *= x.share; }); return `<div id="try" class="col" style="gap:10px"><div class="row between base"><span class="muted sm">This serving</span><span class="big">${n0(t.k)} <span class="sm muted">kcal</span></span></div>${macros(t)}${x.msg ? `<p class="err">${x.msg}</p>` : ""}</div>`; };
const servingHTML = () => { const x = serving(); return `<h3>Check a serving</h3><div class="${gramsMode() && !SH.serves ? "" : "two"}">${gramsMode() && !SH.serves ? "" : `<label>Portions<input id="tryp" inputmode="decimal" value="${esc(x.p)}" placeholder="e.g. 1"></label>`}<label>Grams<input id="tryg" inputmode="decimal" value="${esc(x.g)}" placeholder="e.g. 60"></label></div>${servingOut()}`; };
function refresh(t) {
  const tot = $("#tot", sheet); if (tot) tot.outerHTML = totalHTML($("#totname", sheet).textContent);
  if (!$("#try", sheet)) return; const x = serving(); if (t.id !== "tryp" && $("#tryp")) $("#tryp").value = x.p; if (t.id !== "tryg") $("#tryg").value = x.g; $("#try").outerHTML = servingOut();
}
function splitHTML() {
  const g = gramsMode(), w = `<label>Cooked weight (g)<input id="cooked" inputmode="numeric" value="${esc(SH.cooked || "")}" placeholder="e.g. 900"></label>`, s = `<label>${g ? "Portions (optional)" : "Portions it makes"}<input id="serves" inputmode="decimal" value="${esc(SH.serves || "")}" placeholder="e.g. 5"></label>`;
  return g ? `<h3>Finished weight</h3>${SH.serves ? `<div class="two">${w}${s}</div>` : w}<span class="xs muted">Weigh it once it's cooked, without the pot. You can save now and add this later.</span>` : `<h3>How will you split it?</h3><div class="two">${s}${w.replace("Cooked", "Or cooked")}</div><span class="xs muted">Portions is easiest. Weigh the finished dish if you like to serve by grams.</span>`;
}
function sPot() {
  const started = SH.items.length || SH.title;
  return `${head(SH.edit ? "Edit batch" : "Batch cook")}${started ? `<label>Dish name<input id="title" value="${esc(SH.title || "")}" placeholder="e.g. Carrot cake oats"></label>` : ""}${SH.items.length ? `<h3>What's in it</h3>${SH.items.map(lineHTML).join("")}` : ""}${SH.err ? `<p class="err" role="alert">${esc(SH.err)}</p>` : ""}${textBox(true)}<button class="btn plain" data-do="pickNew">Search foods instead</button>
  ${SH.items.length ? `${splitHTML()}${totalHTML("Whole batch")}${servingHTML()}${SH.edit && A.logs.some((l) => l.items.some((i) => i.fid === "pot:" + SH.edit)) ? '<p class="sm muted">Meals you\'ve already logged from this batch will be corrected too.</p>' : ""}<button class="btn" data-do="savepot">${SH.edit ? "Save changes" : "Save batch"}</button>` : ""}`;
}
const shares = (p) => Math.round((p.left / p.cooked) * p.serves * 10) / 10;
const leftOf = (p) => !byGrams(p) ? `${shares(p)} of ${p.serves} portions left` : `${n0(p.left)}g left of ${n0(p.cooked)}g`;
function sPortion() {
  const p = A.pots.find((x) => x.id === SH.pot), live = p.left > 5 && !p.done, g = byGrams(p);
  const weigh = live && needsWeight(p) ? `<label>${p.left < p.cooked - 1 ? "What's left weighs (g)" : "Cooked weight (g)"}<input id="weigh" inputmode="numeric" placeholder="e.g. 900"></label><span class="xs muted">Weigh it without the pot. Then you can serve by grams.</span><button class="btn" data-do="weigh">Save weight</button>` : "";
  const serve = live && canServe(p) ? `<p class="muted sm">${leftOf(p)}</p>${SH.back ? "" : `<div class="chips wrap">${MEALS.slice(0, 4).map((m) => `<button class="chip" data-meal="${m}" aria-pressed="${SH.meal === m}">${m}</button>`).join("")}</div>`}<div class="chips wrap">${g ? gramChips(SH.g) : PARTS.map(([x, t]) => `<button class="chip" data-share="${x}" aria-pressed="${Math.abs(SH.g - x * onePart(p)) < 1}">${t} portion${x > 1 ? "s" : ""}</button>`).join("")}</div><div class="${g || p.unweighed ? "" : "two"}">${g ? "" : `<label>Portions<input id="por" inputmode="decimal" value="${partNum(p, num(SH.g) || 0)}"></label>`}<label ${p.unweighed ? "hidden" : ""}>${g ? "How much are you having? (g)" : "Or grams"}<input id="portion" inputmode="decimal" value="${SH.g}"></label></div><div id="ptot">${macrosFor(p, SH.g)}</div>${SH.back ? '<button class="btn" data-do="toplate">Add to my plate</button>' : '<button class="btn" data-do="logpot">Log it</button><button class="btn alt" data-do="toplate">Add more to this plate</button>'}` : "";
  return `${head(esc(p.name))}${weigh}${weigh && serve ? "<h3>Or go by portions for now</h3>" : ""}${serve}${SH.back ? '<button class="btn plain" data-do="back">Back to my plate</button>' : `${live ? '<button class="btn plain" data-do="potdone">All gone</button>' : macros(p.per) + '<p class="xs muted">Per 100g</p>'}
  <button class="btn alt" data-do="editpot">Edit this batch</button><button class="btn alt" data-do="recook">Cook this again</button><button class="btn plain" data-do="delpot">Delete batch</button><span class="xs muted">If you delete it, meals you've already logged stay in your diary.</span>`}`;
}
const macrosFor = (p, g) => { const t = Core.forGrams(p.per, num(g) || 0); return `<p class="big" style="margin-bottom:8px">${n0(t.k)} <span class="sm muted">kcal</span></p>${macros(t)}`; };
function sPick() { return `${head("Choose a food")}<input id="q" type="search" placeholder="Search" value="${esc(SH.q)}" aria-label="Search foods" autocapitalize="off"><div id="hits" class="col" style="gap:8px">${hits()}</div><button class="btn alt" data-do="label">Add a food from its label</button><button class="btn plain" data-do="back">Back</button>`; }
const hits = () => { const all = allFoods(SH.back.kind === "pot"), xs = SH.q.trim() ? Core.search(SH.q, all, SH.back.kind === "pot" ? "r" : "c", 20).map((x) => x.f) : all.slice(0, 20); SH.hits = xs; return xs.map((f, i) => `<button class="item" data-hit="${i}"><span class="grow"><strong>${esc(f.n)}</strong><span class="xs muted">${n0(f.k)} kcal · ${n0(f.p)}g protein per 100g${f.est ? " · typical recipe" : ""}</span></span></button>`).join("") || '<p class="muted sm">No match. Add it from its label below.</p>'; };
function sLabel() { const f = SH.food || {}, v = (k) => (f[k] === undefined ? "" : Math.round(f[k] * 10) / 10); return `${head(SH.title || "Add from a label")}${SH.note ? `<div class="note" role="alert"><strong>${esc(SH.note)}</strong><span class="sm">${esc(SH.msg)}</span></div>` : `<p class="sm muted">${esc(SH.msg || "Use the 'per 100g' column on the packet.")}</p>`}<form id="label" class="col" style="gap:12px"><label>Name<input name="n" value="${esc(f.n || SH.q || "")}" required maxlength="80"></label><div class="two"><label>Calories (kcal)<input name="k" inputmode="decimal" value="${v("k")}" required></label><label>Protein (g)<input name="p" inputmode="decimal" value="${v("p")}" required></label><label>Carbohydrate (g)<input name="c" inputmode="decimal" value="${v("c")}" required></label><label>Fat (g)<input name="f" inputmode="decimal" value="${v("f")}" required></label><label>Fibre (g)<input name="fb" inputmode="decimal" value="${v("fb")}"></label></div><p class="err" id="label-err" role="alert"></p><button class="btn">Save food</button></form>`; }
function sScan() { return `${head("Scan a barcode")}<div class="cam" id="cambox"><video id="vid" playsinline muted autoplay></video><canvas id="still" hidden></canvas><i class="frame"></i></div><p class="scan-msg" id="scan-msg" role="status">Starting the camera…</p><button class="btn alt" data-do="codephoto">Take a photo of the barcode instead</button><form id="code" class="row"><input name="code" inputmode="numeric" placeholder="Or type the number" aria-label="Barcode number"><button class="btn" style="width:auto">Find</button></form><p class="xs muted">Only the barcode number is sent, to Open Food Facts, to look up the product.</p>`; }
function sSaved() { const s = A.saved.find((x) => x.id === SH.id); return `${head(esc(s.name))}${macros(Core.sum(s.items))}<p class="sm muted">${esc(s.items.map((i) => `${i.n} ${n0(i.g)}g`).join(", "))}</p><button class="btn" data-do="usesaved">Log it</button><button class="btn plain" data-do="delsaved">Remove favourite</button>`; }
/* the last 7 full days (never before the first ever entry), or just today */
function ptMessage(range) {
  const t = today(), first = loggedDays()[0], ds = range === "today" ? [t] : Array.from({ length: 7 }, (_, i) => Core.addDays(t, i - 7)).filter((d) => first && d >= first);
  return Core.ptText(ds.map((d) => ({ date: d, target: Core.targetOn(d, SET), sum: dayTotal(d), meals: dayLogs(d).sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.at - b.at).map((l) => ({ meal: l.meal, name: title(l), k: itemSum(l).k })) })), range === "today");
}
function sPt() { const x = ptMessage(SH.range); return `${head("Copy for my PT")}<div class="seg"><button data-pt="week" aria-pressed="${SH.range === "week"}">Last 7 days</button><button data-pt="today" aria-pressed="${SH.range === "today"}">Just today</button></div>${x ? `<label>Change anything you like first<textarea id="pttext" rows="16">${esc(x)}</textarea></label><button class="btn" data-do="copypt">Copy</button><span class="xs muted">Your cycle, photos and period dates are never included. In WhatsApp, the stars turn into bold.</span>` : `<p class="muted">${SH.range === "today" ? "Nothing logged today yet." : "There's no full day logged yet. Today isn't counted until it's finished."}</p>`}`; }
function sPeriod() { return `${head("Log period start")}<label>First day<input id="pdate" type="date" value="${today()}" max="${today()}"></label><p class="err" id="p-err" role="alert"></p><button class="btn" data-do="saveperiod">Save</button>`; }
const smartBox = () => { const u = AI.usage(); return AI.on() ? `<p class="sm">On. You can talk to Nourish the way you'd talk to a person.</p><p class="sm muted">This month: ${n0(u.calls)} request${u.calls === 1 ? "" : "s"}, ${u.usd < 0.01 ? "less than 1 cent" : `about $${u.usd.toFixed(2)}`}. It pauses at $${AI.CAP} a month.</p><button class="btn plain" data-do="dropkey">Remove my key from this phone</button>` : `<p class="sm muted">Claude can work out dish names, foods and amounts from everyday speech. Paste an API key from platform.claude.com. It stays on this phone and isn't included in backups. What you say in the food box, the names of your saved foods and batches (with your usual serving), and words you've explained, go to Anthropic. Your photos, targets, cycle and diary don't.</p><label>Claude API key<input id="aikey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-..."></label><button class="btn alt" data-do="savekey">Turn on</button>`; };
function sSettings() { return `${head("Settings")}<form id="settings" class="col" style="gap:12px">${setFields(SET)}<button class="btn">Save</button></form><h3 id="dishup">Dishing up</h3><p class="sm muted">How you take food from your batches.</p><div class="seg"><button data-by="g" aria-pressed="${gramsMode()}">Grams</button><button data-by="p" aria-pressed="${!gramsMode()}">Portions</button></div>${gramsMode() ? `<form id="quick" class="col" style="gap:12px"><label>Quick amounts (g)<input name="quick" value="${quickG().join(", ")}" placeholder="60, 100, 150, 200"></label><p class="err" id="quick-err" role="alert"></p><button class="btn alt">Save amounts</button></form>` : ""}<h3 id="smart">Smart helper</h3>${smartBox()}${learned().length ? `<h3 id="words">Words I've learned</h3><p class="sm muted">What you meant, so I don't ask twice. Remove one and I'll ask again.</p>${learned().map((w, i) => `<div class="row between"><span class="sm">“${esc(w.label)}” is ${esc(w.kind === "food" ? w.n : `${w.g}g`)}</span><button class="btn plain" style="width:auto" data-forget="${i}">Remove</button></div>`).join("")}` : ""}<h3>Backup</h3><p class="sm muted">Your diary lives only on this phone. Save a backup to Files now and then, and before you delete the app or change phones.</p><button class="btn alt" data-do="backup">Save a backup</button><button class="btn plain" data-do="restore">Restore from a backup</button><p class="xs muted">${n0(A.logs.length)} meals logged${SET.backup ? ` · last backup ${nice(SET.backup, { day: "numeric", month: "long" })}` : " · no backup yet"}</p>`; }

/* ---------- actions ---------- */
function keep() { if (!SH) return; const g = (id) => $("#" + id, sheet); if (g("text")) SH.text = g("text").value; if (g("title")) SH.title = g("title").value.trim(); if (g("cooked")) SH.cooked = g("cooked").value; if (g("serves")) SH.serves = g("serves").value; if (g("fav")) SH.fav = g("fav").checked; }
async function addText() {
  const t = SH.text.trim(), sh = SH, pot = SH.kind === "pot"; if (!t || SH.wait) return;
  const exact = !pot && A.saved.find((s) => s.name.toLowerCase() === t.toLowerCase().replace(/^my /, "").replace(/[.!]$/, ""));
  if (exact) { SH.items.push(...structuredClone(exact.items)); SH.saved = exact.id; SH.title = SH.title || exact.name; SH.text = SH.err = SH.reply = ""; return; }
  let sorry = "";
  if (AI.on()) {
    SH.wait = true; SH.err = ""; drawSheet();
    try {
      const a = await AI.ask(t, SH, allFoods(pot), pot, learned());
      sh.items = a.items.map((x) => x.from ? { ...x.from, ...rescale(x.from, x.g), guess: x.guess, ...(x.ask ? { ask: x.ask } : {}) } : x.label ? { label: x.label, g: x.g, ask: x.ask } : { ...add(x.food || x.made, x.g, x.guess), ...(x.made ? { ai: true } : {}), ...(x.ask ? { ask: x.ask } : {}) });
      if (a.title) sh.title = a.title; if (a.meal && !pot) sh.meal = a.meal; if (a.cooked) sh.cooked = a.cooked; if (a.serves) sh.serves = a.serves;
      sh.reply = a.reply; sh.text = sh.err = ""; return;
    } catch (e) { if (sh.items.length) { sh.err = `${e.message} Your words are still here, so you can try again.`; return; } sorry = `${e.message} I've used the basic reader instead.`; } finally { sh.wait = false; }
    if (SH !== sh) return;
  }
  sh.reply = "";
  const heavy = pot ? Core.weighs(t) : { g: 0, rest: t }; if (heavy.g) sh.cooked = heavy.g;
  const many = pot ? Core.serves(heavy.rest) : { n: 0, rest: t }; if (many.n > 0 && many.n <= 50) sh.serves = many.n;
  const d = pot || !sh.title ? Core.dish(many.rest) : { title: "", rest: many.rest }, got = d.rest ? Core.parse(d.rest, allFoods(pot), { pot, words: learned() }) : [];
  if (d.title) sh.title = d.title;
  if (!got.length && !d.title && !many.n && !heavy.g) { sh.err = `${sorry} I couldn't find a food in that. Try 'chicken thighs 150g'.`.trim(); return; }
  got.forEach((x) => sh.items.push({ ...(x.food ? add(x.food, x.grams, x.guess) : { label: x.label, g: x.grams }), ...(x.ask ? { ask: x.ask } : {}) }));
  sh.text = ""; sh.err = sorry; if (many.n) sh.reply = `Split into ${many.n} portion${many.n === 1 ? "" : "s"}.`;
  if (heavy.g) sh.reply = `Cooked weight: ${n0(heavy.g)}g.`;
  if (!got.length && d.title) sh.reply = `${d.title}, lovely. What's going in it?`;
}
/* same food, new weight */
function rescale(it, g) { const per = it.base || (it.g ? Core.per100(it, it.g) : null); return per ? { base: per, g, ...Core.forGrams(per, g) } : { g }; }
const clean = (items) => items.map(({ n, g, k, p, c, f, fb, fid, pot }) => ({ n, g, k, p, c, f, fb, fid, ...(pot ? { pot } : {}) }));
async function ready() {
  const sh = SH; if (sh.wait) return false;
  if (SH.text.trim()) { await addText(); if (SH !== sh) return false; drawSheet(); await clarify(sh); if (SH !== sh) return false; if (!SH.err) toast("Check these, then save"); return false; }
  if (SH.items.some((i) => i.ask || !i.n)) { SH.items.forEach((i) => { if (!i.n && !i.ask) i.ask = i.later || { label: i.label, food: true, amount: false }; }); await clarify(sh); if (SH !== sh) return false; }
  if (SH.items.some((i) => !i.n)) { SH.err = "Tap the dashed food to choose what it is, or remove it."; drawSheet(); return false; }
  if (!SH.items.length || SH.items.some((i) => !(i.g > 0))) { SH.err = "Every food needs a weight above 0g."; drawSheet(); return false; } return true;
}
/* weights taken from (or given back to) pots when a meal is saved, changed or deleted */
function potOps(before, after) {
  const d = {}; before.forEach((i) => { if (i.pot) d[i.pot] = (d[i.pot] || 0) + i.g; }); after.forEach((i) => { if (i.pot) d[i.pot] = (d[i.pot] || 0) - i.g; });
  return Object.entries(d).filter(([, v]) => v).map(([id, v]) => [A.pots.find((p) => p.id === id), v]).filter(([p]) => p).map(([p, v]) => ["put", "pots", { ...p, left: Math.min(p.cooked, Math.max(0, p.left + v)) }]);
}
async function saveLog(o) {
  const old = o.id ? A.logs.find((l) => l.id === o.id) : null, items = clean(o.items), ops = potOps(old ? old.items : [], items);
  const log = { id: o.id || uid(), date: o.date, meal: o.meal, at: old ? old.at : Date.now(), items, title: o.title || "", ...(o.saved ? { saved: o.saved } : {}) };
  if (o.photoSrc) { log.photo = uid(); ops.push(["put", "photos", { id: log.photo, src: o.photoSrc }]); } else if (o.photo) log.photo = o.photo;
  if (old && old.photo && old.photo !== log.photo) ops.push(["del", "photos", old.photo]);
  if (o.fav) { const s = { id: uid(), name: o.title || title(log), items: items.map(({ pot, ...i }) => i) }; ops.push(["put", "saved", s]); log.saved = s.id; }
  ops.push(["put", "logs", log]); await DB.batch(ops); await reload();
}
/* a batch can't give more than it has left */
function enough(items, id) {
  const old = id ? A.logs.find((l) => l.id === id).items : [], tot = (xs, p) => xs.reduce((t, i) => t + (i.pot === p.id ? i.g : 0), 0);
  const p = A.pots.find((x) => tot(items, x) > x.left + tot(old, x) + 1); if (!p) return true;
  const has = p.left + tot(old, p); SH.err = `You only have ${!byGrams(p) ? partsOf(p, has) : `${n0(has)}g`} of ${p.name} left.`; drawSheet(); return false;
}
const useSaved = async (id) => { const s = A.saved.find((x) => x.id === id); await saveLog({ items: s.items, title: s.name, saved: id, date: DAY, meal: /tea|coffee|latte/i.test(s.name) ? "Drink" : mealNow() }); render(); toast(`${s.name} logged`); };

const DO = {
  flip, close: () => leave(),
  settings: () => openSheet({ kind: "settings" }),
  say: () => { openSheet(newLog()); $("#text", sheet).focus(); },
  snap: () => { $("#cam").value = ""; $("#cam").click(); },
  addphoto: () => { keep(); $("#lib").value = ""; $("#lib").click(); },
  unphoto: () => { keep(); SH.photo = SH.photoSrc = null; drawSheet(); },
  scan: () => { openSheet({ kind: "scan", back: newLog() }); startCam(); },
  codephoto: () => { stopCam(); $("#codepic").value = ""; $("#codepic").click(); },
  work: async () => { keep(); const sh = SH; if (!SH.text.trim()) SH.err = "Say or type something first."; else await addText(); if (SH === sh) { drawSheet(); await clarify(sh); } },
  smart: () => { keep(); openSheet({ kind: "settings", back: SH }); $("#smart", sheet).scrollIntoView(); },
  savekey: () => { AI.setKey($("#aikey").value); if (SH.back) openSheet(SH.back); else drawSheet(); toast("Smart helper is on"); },
  dropkey: () => { if (!confirm("Remove your key from this phone?")) return; AI.dropKey(); drawSheet(); },
  pickNew: () => { keep(); openSheet({ kind: "pick", back: SH, i: null, q: "" }); $("#q", sheet).focus(); },
  back: () => openSheet(SH.back),
  label: () => openSheet({ kind: "label", back: SH.back, i: SH.i, q: SH.q }),
  savelog: async () => { keep(); if (!(await ready()) || !enough(SH.items, SH.id)) return; const edit = !!SH.id; await saveLog(SH); closeSheet(); toast(edit ? "Saved" : "Logged. Look at you."); },
  dellog: async () => { if (!confirm("Delete this meal?")) return; const l = A.logs.find((x) => x.id === SH.id); await DB.batch([...potOps(l.items, []), ...(l.photo ? [["del", "photos", l.photo]] : []), ["del", "logs", l.id]]); await reload(); closeSheet(); toast("Deleted"); },
  again: async () => { keep(); if (!(await ready()) || !enough(SH.items)) return; await saveLog({ items: SH.items, title: SH.title, saved: SH.saved, date: today(), meal: mealNow() }); DAY = today(); closeSheet(); toast("Logged again"); },
  plate: () => openSheet(newLog({ plate: true })),
  toplate: () => { const f = allFoods().find((x) => x.pot === SH.pot), g = num($("#portion").value); if (!(g > 0)) return toast("Add how much you're having"); if (SH.back) { SH.back.items.push(add(f, g)); return openSheet(SH.back); } openSheet(newLog({ plate: true, meal: SH.meal, items: [add(f, g)] })); },
  newpot: () => { openSheet({ kind: "pot", items: [], text: "", was: BLANK }); $("#text", sheet).focus(); },
  recook: () => { const p = A.pots.find((x) => x.id === SH.pot); openSheet({ kind: "pot", items: structuredClone(p.items), text: "", title: p.name, serves: p.serves || "" }); },
  editpot: () => { const p = A.pots.find((x) => x.id === SH.pot); openSheet({ kind: "pot", edit: p.id, items: structuredClone(p.items), text: "", title: p.name, serves: p.serves || "", cooked: p.unweighed ? "" : p.cooked }); },
  weigh: async () => {
    const v = $("#weigh").value, { pot, back, meal } = SH; if (!(num(v) >= 50 && num(v) <= 30000)) return toast("Add the weight in grams, like 900");
    const o = A.pots.find((x) => x.id === pot); DO.editpot(); SH.cooked = String(Math.round((num(v) * o.cooked) / o.left)); drawSheet(); await DO.savepot(); if (SH) return;
    const p = A.pots.find((x) => x.id === pot); if (!back) return openSheet({ kind: "portion", pot, g: startWith(p), meal });
    const f = allFoods().find((x) => x.pot === pot); back.items.push(add(f, f.dp)); openSheet(back);
  },
  savepot: async () => {
    keep(); if (!(await ready())) return; if (!SH.title) { SH.err = "Give it a name first."; return drawSheet(); }
    const items = clean(SH.items), raw = items.reduce((t, i) => t + i.g, 0), typed = num(SH.cooked), serves = num(SH.serves), bad = (m) => { SH.err = m; drawSheet(); };
    if (String(SH.serves || "").trim() && !(serves > 0 && serves <= 50)) return bad("Portions should be between 1 and 50.");
    if (String(SH.cooked || "").trim() && !(typed >= 50 && typed <= 30000)) return bad("The cooked weight should be in grams, like 1900.");
    if (!typed && !serves && !gramsMode()) return bad("How many portions does it make? Or weigh it once it's cooked.");
    const w = typed || raw, was = SH.edit && A.pots.find((p) => p.id === SH.edit), p = { id: was ? was.id : uid(), name: SH.title, items: items.map(({ pot, ...i }) => i), cooked: w, left: w, per: Core.per100(Core.sum(items), w), at: was ? was.at : Date.now(), ...(was && was.done ? { done: true } : {}), ...(serves ? { serves } : {}), ...(typed ? {} : { unweighed: true }) };
    if (was) {
      const by = Core.potScale(was, p), used = (was.cooked - was.left) * by;
      if (used > w + 1) return bad(!byGrams(p) && p.serves ? `You've already logged ${Math.round((used / w) * p.serves * 10) / 10} portions of this, so it can't make fewer than that.` : `You've already logged ${n0(used)}g of this, so it can't weigh less than that.`);
      p.left = Math.max(0, w - used);
      const fid = "pot:" + p.id, fix = (x, name) => ({ ...x, [name]: x[name] === was.name ? p.name : x[name], items: x.items.map((i) => i.fid === fid ? { ...i, n: p.name, g: Math.round(i.g * by * 10) / 10, ...Core.forGrams(p.per, i.g * by) } : i) }), has = (x) => x.items.some((i) => i.fid === fid), meals = A.logs.filter(has);
      await DB.batch([["put", "pots", p], ...meals.map((l) => ["put", "logs", fix(l, "title")]), ...A.saved.filter(has).map((s) => ["put", "saved", fix(s, "name")])]);
      await reload(); closeSheet(); return toast(meals.length ? `Saved. ${meals.length} logged meal${meals.length === 1 ? "" : "s"} corrected.` : "Saved");
    }
    await DB.put("pots", p);
    await reload(); closeSheet(); toast(needsWeight(p) ? "Saved. Add its weight once it's cooked." : "Saved. It's ready for your plate.");
  },
  logpot: async () => { const p = A.pots.find((x) => x.id === SH.pot), g = num($("#portion").value); if (!(g > 0)) return toast("Add how much you're having"); if (g > p.left + 1) return toast(!byGrams(p) ? `Only ${shares(p)} portions left` : `Only ${n0(p.left)}g left`); await saveLog({ items: [{ ...mk({ n: p.name, id: "pot:" + p.id, pot: p.id, ...p.per }, g) }], date: DAY, meal: SH.meal, title: p.name }); closeSheet(); toast("Logged. Look at you."); },
  potdone: async () => { const p = A.pots.find((x) => x.id === SH.pot); await DB.put("pots", { ...p, done: true }); await reload(); closeSheet(); },
  delpot: async () => { if (!confirm("Delete this batch?")) return; await DB.del("pots", SH.pot); await reload(); closeSheet(); },
  usesaved: async () => { const id = SH.id; closeSheet(); await useSaved(id); },
  delsaved: async () => { await DB.del("saved", SH.id); await reload(); closeSheet(); },
  pt: () => openSheet({ kind: "pt", range: "week" }),
  copypt: async () => { const e = $("#pttext"); try { await navigator.clipboard.writeText(e.value); } catch (_) { e.focus(); e.setSelectionRange(0, e.value.length); if (!document.execCommand("copy")) return toast("Press and hold the text to copy it"); } toast("Copied. Paste it to your PT."); },
  period: () => openSheet({ kind: "period" }),
  saveperiod: async () => { const d = $("#pdate").value, h = SET.cycle.history; if (!d || d > today()) return void ($("#p-err").textContent = "Pick today or an earlier date."); if (h.some((x) => Math.abs(Core.daysBetween(x, d)) < 14 && x !== d)) return void ($("#p-err").textContent = "There's already a start within two weeks of that. Remove it first if it was wrong."); SET.cycle.history = [...new Set([...h, d])].sort(); await saveSet(); closeSheet(); toast("Logged. Be gentle with yourself."); },
  hub: async () => {
    const days = {}; loggedDays().forEach((d) => { const t = dayTotal(d); days[d] = { kcal: Math.round(t.k), protein: Math.round(t.p), carbs: Math.round(t.c), fat: Math.round(t.f), fibre: Math.round(t.fb), target: Core.targetOn(d, SET), meals: dayLogs(d).map((l) => ({ meal: l.meal, title: title(l).slice(0, 120), kcal: Math.round(itemSum(l).k) })) }; });
    if (!Object.keys(days).length) return toast("Log a meal first");
    if (await shareFile(`nourish-${stamp()}.json`, { app: "nourish", version: 1, exported_at: new Date().toISOString(), days })) { SET.sent = today(); await saveSet(); render(); }
  },
  backup: async () => { const d = { app: "nourish-backup", version: 1, made: new Date().toISOString() }; for (const s of DB.STORES) d[s] = await DB.all(s); d.settings = d.settings.filter((x) => x.id === "main"); if (await shareFile(`backup-of-nourish-${stamp()}.json`, d)) { SET.backup = today(); await saveSet(); drawSheet(); } },
  restore: () => { $("#restore").value = ""; $("#restore").click(); },
};
const stamp = () => { const d = new Date(); return Core.iso(d) + "-" + [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join(""); };
async function shareFile(name, data) {
  const body = JSON.stringify(data), tries = [new File([body], name, { type: "application/json" }), new File([body], name.replace(/json$/, "txt"), { type: "text/plain" })];
  for (const file of tries) if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === "AbortError") return false; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(tries[0]); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}

/* ---------- photos ---------- */
function shrink(file) {
  return new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const s = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = im.width * s; c.height = im.height * s; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.72)); }; im.onerror = () => no(new Error("Couldn't open that photo")); im.src = u; });
}
const gotPhoto = guard(async (e) => { const f = e.target.files[0]; if (!f) return; const src = await shrink(f); if (SH && SH.kind === "log") { SH.photoSrc = src; drawSheet(); } else openSheet(newLog({ photoSrc: src })); });
$("#cam").onchange = gotPhoto; $("#lib").onchange = gotPhoto;
$("#restore").onchange = guard(async (e) => {
  const f = e.target.files[0]; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch (_) { throw new Error("That file isn't a Nourish backup"); }
  if (d.app !== "nourish-backup" || !DB.STORES.every((s) => Array.isArray(d[s]) && d[s].every((x) => x && x.id)) || !d.settings.length) throw new Error("That file isn't a Nourish backup");
  if (A.logs.length && !confirm("This replaces everything in the app with the backup. Carry on?")) return;
  await DB.replaceAll(d); SET = await DB.get("settings", "main"); await reload(); closeSheet(); toast("Backup restored");
});

/* ---------- barcode ---------- */
const loadZX = () => window.ZXing ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/zxing.min.js"; s.onload = ok; s.onerror = () => no(new Error("Scanner couldn't load")); document.head.append(s); });
const say = (m, cls = "") => { const p = $("#scan-msg"); if (p && p.textContent !== m) p.textContent = m; if (p) p.className = "scan-msg " + cls; };
const AIM = "Fit the barcode inside the box.";
const pixels = (src, x, y, w, h, wide) => { const c = pixels.c || (pixels.c = document.createElement("canvas")); c.width = Math.round(wide); c.height = Math.max(1, Math.round((wide * h) / w)); const k = c.getContext("2d", { willReadFrequently: true }); k.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return [Scan.grey(k.getImageData(0, 0, c.width, c.height).data), c.width, c.height]; };

async function startCam() {
  const mine = SH; let stream;
  try {
    await loadZX(); if (SH !== mine) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const vid = $("#vid"); if (SH !== mine || !vid) return stream.getTracks().forEach((t) => t.stop());
    stopCam(); STREAM = stream; vid.srcObject = stream;
    /* zooming in lets the phone stay far enough back to focus */
    const track = stream.getVideoTracks()[0], can = track.getCapabilities ? track.getCapabilities() : {};
    if (can.focusMode && can.focusMode.includes("continuous")) track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
    if (can.zoom && can.zoom.max >= 2) track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(() => {});
    await vid.play(); say(AIM); watch(mine, stream, vid);
  } catch (e) {
    if (stream && STREAM !== stream) stream.getTracks().forEach((t) => t.stop());
    if (SH === mine && !mine.busy) say("The camera isn't available. Allow it when your phone asks, take a photo instead, or type the number.", "warn");
  }
}
function watch(mine, stream, vid) {
  const began = Date.now(), recent = []; let turn = 0, last = null;
  const tick = () => {
    if (SH !== mine || STREAM !== stream || mine.busy) return;
    try {
      const vw = vid.videoWidth, vh = vid.videoHeight;
      if (vw && vid.readyState >= 2) {
        /* the part of the picture inside the box on screen (the video is cropped to 4:3, the box is 88% by 56% of that) */
        const sw = Math.min(vw, (vh * 4) / 3), sh = (sw * 3) / 4, w = sw * 0.92, h = sh * 0.6, x = (vw - w) / 2, y = (vh - h) / 2;
        let hit = null; turn++;
        const g = pixels(vid, x, y, w, h, Math.min(1000, w)); hit = Scan.read(...g);
        if (!hit && turn % 3 === 0) { const all = pixels(vid, (vw - sw) / 2, (vh - sh) / 2, sw, sh, Math.min(1000, sw)), t = Scan.decode(Scan.turn(...all), all[2], all[1]); if (t) hit = { code: t, sure: 0.5 }; }
        /* believed straight away if both readers agree, otherwise it has to come out the same twice */
        if (hit && hit.sure < 1 && hit.code !== last) { last = hit.code; hit = null; }
        if (hit) return caught(mine, vid, hit.code);
        recent.push(Scan.look(...g).state); if (recent.length > 8) recent.shift();
        const n = (k) => recent.filter((r) => r === k).length, secs = (Date.now() - began) / 1000;
        if (recent.length === 8 && turn % 4 === 0) {
          if (n("blurry") >= 5) say(secs > 8 ? "Still blurry. Try more light, or take a photo instead." : "It's blurry. Move the phone back a little.", "warn");
          else if (n("none") >= 6) say(secs > 12 ? "I can't see a barcode. Fit it inside the box, or take a photo instead." : AIM, secs > 12 ? "warn" : "");
          else say(secs > 10 ? "I can see it but can't read it. Flatten the packet, avoid glare, or take a photo instead." : "Nearly. Fill the box with the barcode.");
        }
      }
    } catch (e) { console.error(e); }
    setTimeout(tick, 50);
  };
  tick();
}
/* got it: freeze the picture, let go of the camera, and look it up. No need to hold still any more. */
function caught(mine, vid, code) {
  const c = $("#still"); if (c) { c.width = vid.videoWidth; c.height = vid.videoHeight; c.getContext("2d").drawImage(vid, 0, 0); c.hidden = false; $("#cambox").classList.add("got"); }
  stopCam(); lookup(code, true);
}
function stopCam() { if (STREAM) { STREAM.getTracks().forEach((t) => t.stop()); STREAM = null; } }

/* a normal photo focuses better than live video, so it's the fallback */
const picture = (file) => new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error("Couldn't open that photo")); }; im.src = u; });
function readPhoto(im) {
  const W = im.naturalWidth, H = im.naturalHeight;
  for (const f of [1, 0.6, 0.35]) for (const oy of f === 1 ? [0.5] : [0.5, 0.25, 0.75]) {
    const w = W * f, h = Math.min(H, w * 0.75) * (f === 1 ? H / Math.min(H, W * 0.75) : 1), y = Math.max(0, Math.min(H - h, H * oy - h / 2)), g = pixels(im, (W - w) / 2, y, w, h, Math.min(1400, w));
    const hit = Scan.read(...g) || Scan.read(Scan.turn(...g), g[2], g[1]); if (hit) return hit.code;
  }
  return null;
}
$("#codepic").onchange = guard(async (e) => {
  const f = e.target.files[0], mine = SH; if (!f || !mine || mine.kind !== "scan") return; say("Reading your photo…");
  await loadZX(); const im = await picture(f); await new Promise((r) => setTimeout(r, 30)); if (SH !== mine) return;
  const code = readPhoto(im); if (code) return lookup(code, true);
  await startCam(); if (SH === mine) toast("Couldn't read that photo. Get the whole barcode in, sharp and flat.");
});
$("#codepic").addEventListener("cancel", () => { if (SH && SH.kind === "scan" && !STREAM) startCam(); });

const lookup = guard(async (code, scanned) => {
  code = String(code).replace(/\D/g, ""); if (code.length < 8 || code.length > 14) return say("Barcodes have 8 to 14 numbers.", "warn");
  if (code.length !== 8 && !Scan.validCode(code)) return say("That number doesn't look right. Check each digit.", "warn");
  const sh = SH; if (sh.busy) return; sh.busy = true; stopCam(); say(scanned ? "Got it. You can put the phone down while I look it up…" : "Looking it up…", "good");
  const known = A.foods.find((f) => f.code === code), back = sh.back, done = (x) => { if (SH === sh) openSheet(x); };
  if (known) { back.items.push({ ...mk(known, known.dp || 100), guess: true }); toast(`${known.n} added`); return done(back); }
  let food = null, title = "Add it yourself", note = "", msg = `Barcode ${code}. Copy the 'per 100g' numbers from the packet once, and I'll know it next time.`;
  const stop = new AbortController(), slow = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch(`${OFF}${code}.json?fields=product_name,brands,nutriments,serving_quantity`, { credentials: "omit", signal: stop.signal });
    if (!r.ok && r.status !== 404) throw new Error("busy");
    const d = r.ok ? await r.json() : null, x = d && d.status !== 0 && d.product;
    if (!x) note = "Sorry, we couldn't find this one.";
    else {
      const u = x.nutriments || {}, v = (k) => num(u[k + "_100g"]) ?? undefined;
      food = { n: [x.product_name, String(x.brands || "").split(",")[0]].filter(Boolean).join(" · ").slice(0, 80) || undefined, k: v("energy-kcal"), p: v("proteins"), c: v("carbohydrates"), f: v("fat"), fb: v("fiber"), dp: num(x.serving_quantity) || 100 };
      if ([food.k, food.p, food.c, food.f].some((y) => y === undefined)) note = food.n ? "Found it, but some numbers are missing." : "Sorry, we couldn't find the details for this one.";
      else { title = "Check the label"; msg = "Found it. Open Food Facts is written by volunteers, so check these against the packet."; }
    }
  } catch (_) { note = navigator.onLine === false ? "You're offline, so I can't look it up." : "The food database didn't answer."; }
  finally { clearTimeout(slow); }
  done({ kind: "label", back, i: null, food: food || {}, code, note, msg, title });
});

/* ---------- events ---------- */
document.addEventListener("click", guard(async (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
  if (d.do) { if (b.dataset.busy) return; b.dataset.busy = 1; try { await DO[d.do](); } finally { delete b.dataset.busy; } return; }
  if (d.nav) { VIEW = d.nav; if (VIEW === "today") DAY = today(); render(); return scrollTo(0, 0); }
  if (d.day) { DAY = d.day; return render(); }
  if (d.goto) { DAY = d.goto; VIEW = "today"; render(); return scrollTo(0, 0); }
  if (d.forget) { SET.words = learned().filter((_, i) => i !== +d.forget); await saveSet(); drawSheet(); $("#words").scrollIntoView(); return; }
  if (d.range) { RANGE = d.range; return render(); }
  if (d.quick) { b.disabled = true; return useSaved(d.quick); }
  if (d.log) { const l = A.logs.find((x) => x.id === d.log); return openSheet({ kind: "log", text: "", ...structuredClone(l) }); }
  if (d.pot) return openSheet({ kind: "portion", pot: d.pot, g: startWith(A.pots.find((p) => p.id === d.pot)), meal: mealNow() });
  if (d.share) { const p = A.pots.find((x) => x.id === SH.pot); SH.g = Math.round(((+d.share * p.cooked) / p.serves) * 10) / 10; return drawSheet(); }
  if (d.from) { keep(); const i = SH.items.findIndex((x) => x.pot === d.from); if (i < 0 && needsWeight(A.pots.find((p) => p.id === d.from))) return openSheet({ kind: "portion", pot: d.from, g: startWith(A.pots.find((p) => p.id === d.from)), meal: SH.meal, back: SH }); if (i < 0) { const f = allFoods().find((x) => x.pot === d.from); SH.items.push(add(f, f.dp, true)); } else SH.items.splice(i, 1); SH.err = ""; return drawSheet(); }
  if (d.gq) { keep(); if (d.i === undefined) SH.g = +d.gq; else { const it = SH.items[+d.i], p = A.pots.find((x) => x.id === it.pot); SH.items[+d.i] = mk({ n: it.n, id: it.fid, pot: p.id, ...p.per }, +d.gq); } SH.err = ""; return drawSheet(); }
  if (d.by) { SET.serveBy = d.by; await saveSet(); drawSheet(); $("#dishup").scrollIntoView(); return; }
  if (d.pt) { SH.range = d.pt; return drawSheet(); }
  if (d.part) { keep(); const it = SH.items[+d.i], p = A.pots.find((x) => x.id === it.pot); SH.items[+d.i] = mk({ n: it.n, id: it.fid, pot: p.id, ...p.per }, Math.round(+d.part * onePart(p) * 10) / 10); SH.err = ""; return drawSheet(); }
  if (d.saved) return openSheet({ kind: "saved", id: d.saved });
  if (d.meal) { keep(); SH.meal = d.meal; if ($("#portion")) SH.g = $("#portion").value; return drawSheet(); }
  if (d.pick) { keep(); const i = +d.pick, it = SH.items[i]; openSheet({ kind: "pick", back: SH, i, q: it.n ? "" : it.label.replace(/[\d.]+\s*(g|kg|ml|l)?\b/g, "").trim() }); return $("#q", sheet).focus(); }
  if (d.rm) { keep(); SH.items.splice(+d.rm, 1); return drawSheet(); }
  if (d.hit) return choose(SH.hits[+d.hit]);
  if (d.unperiod) { if (!confirm("Remove this date?")) return; SET.cycle.history = SET.cycle.history.filter((x) => x !== d.unperiod); await saveSet(); render(); }
}));
/* start from what was taken last time from this batch, or an earlier pot of the same dish */
const lastTaken = (p) => { for (const l of [...A.logs].sort((a, b) => b.at - a.at)) for (const i of l.items) { const q = i.pot && A.pots.find((x) => x.id === i.pot); if (q && !q.unweighed && q.name === p.name) return i.g; } return 0; };
const startWith = (p) => Math.round(Math.min(byGrams(p) ? lastTaken(p) || 100 : p.serves ? p.cooked / p.serves : 100, p.left) * 10) / 10;
async function choose(food) { const { back, i, keep: k } = SH, old = i === null || i === undefined ? null : back.items[i], a = old && old.ask;
  if (a && a.food) { settle(back, i, food); if (k) await learnFood(a, food, back.kind === "pot"); }
  else if (i === null || i === undefined) back.items.push(add(food, food.dp || 100, true)); else back.items[i] = add(food, food.pot ? food.dp : back.items[i].g); back.err = ""; openSheet(back); if (a) await clarify(back); }
sheet.addEventListener("input", (e) => {
  const t = e.target; if (t.closest("#label")) SH.typed = true; keep(); draftSoon();
  if (t.dataset.g) { const it = SH.items[+t.dataset.g], g = Math.max(0, num(t.value) || 0), r = it.g ? g / it.g : null; const f = allFoods().find((x) => x.id === it.fid) || A.pots.filter((p) => "pot:" + p.id === it.fid).map((p) => p.per)[0];
    if (it.n) { if (!it.base) it.base = f ? Core.forGrams(f, 100) : it.g ? Core.per100(it, it.g) : null; if (it.base) Object.assign(it, Core.forGrams(it.base, g)); else if (r) Core.KEYS.forEach((k) => { it[k] *= r; }); }
    it.g = g; it.guess = false; const s = $("small", t.closest(".line")); if (it.n) s.textContent = `${n0(it.k)} kcal · ${n0(it.p)}g protein`; }
  if (t.dataset.q) { const i = +t.dataset.q, it = SH.items[i], p = A.pots.find((x) => x.id === it.pot); SH.items[i] = mk({ n: it.n, id: it.fid, pot: p.id, ...p.per }, Math.round(Math.max(0, num(t.value) || 0) * onePart(p) * 10) / 10); $("small", t.closest(".line")).textContent = `${n0(SH.items[i].k)} kcal · ${n0(SH.items[i].p)}g protein`; }
  if (t.dataset.g || t.dataset.q) { const it = SH.items[+(t.dataset.g || t.dataset.q)], p = it.pot && A.pots.find((x) => x.id === it.pot); t.closest(".line").querySelectorAll("[data-gq]").forEach((b) => b.setAttribute("aria-pressed", it.g === +b.dataset.gq)); if (p && p.serves) t.closest(".line").querySelectorAll("[data-part]").forEach((b) => b.setAttribute("aria-pressed", Math.abs(it.g - b.dataset.part * onePart(p)) < 1)); refresh(t); }
  if (t.id === "serves" || t.id === "cooked") { SH[t.id] = t.value; refresh(t); }
  if (t.id === "tryp" || t.id === "tryg") { SH.try = { by: t.id === "tryp" ? "p" : "g", v: t.value }; refresh(t); }
  if (t.id === "q") { SH.q = t.value; $("#hits").innerHTML = hits(); }
  if (t.id === "portion" || t.id === "por") {
    const p = A.pots.find((x) => x.id === SH.pot); SH.g = t.id === "por" ? Math.round((num(t.value) || 0) * onePart(p) * 10) / 10 : t.value;
    if (t.id === "por") $("#portion").value = SH.g; else if ($("#por")) $("#por").value = partNum(p, num(SH.g) || 0);
    sheet.querySelectorAll("[data-gq]").forEach((b) => b.setAttribute("aria-pressed", num(SH.g) === +b.dataset.gq));
    sheet.querySelectorAll("[data-share]").forEach((b) => b.setAttribute("aria-pressed", Math.abs((num(SH.g) || 0) - b.dataset.share * onePart(p)) < 1)); $("#ptot").innerHTML = macrosFor(p, SH.g);
  }
});
document.addEventListener("submit", guard(async (e) => {
  e.preventDefault(); const f = e.target;
  if (f.id === "welcome" || f.id === "settings") { try { SET = { ...readFields(f, SET || { id: "main" }) }; } catch (err) { $("#set-err", f).textContent = err.message; return; } await saveSet(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); if (sheet.open && SH && SH.back) openSheet(SH.back); else if (sheet.open) closeSheet(); else render(); return toast("Saved"); }
  if (f.id === "quick") { const xs = [...new Set(new FormData(f).get("quick").split(/[^\d]+/).filter(Boolean).map(Number))].sort((a, b) => a - b); if (!xs.length || xs.length > 6 || xs.some((x) => x < 1 || x > 2000)) return void ($("#quick-err").textContent = "Add between 1 and 6 amounts, like 60, 100, 150."); SET.quick = xs; await saveSet(); drawSheet(); $("#dishup").scrollIntoView(); return toast("Saved"); }
  if (f.id === "code") return lookup(new FormData(f).get("code"));
  if (f.id === "label") {
    const v = Object.fromEntries(new FormData(f)), x = { id: uid(), n: v.n.trim(), st: "", dp: (SH.food && SH.food.dp) || 100, ...(SH.code ? { code: SH.code } : {}) }, err = (m) => { $("#label-err").textContent = m; };
    for (const [k, hi, what] of [["k", 900, "Calories"], ["p", 100, "Protein"], ["c", 100, "Carbohydrate"], ["f", 100, "Fat"], ["fb", 100, "Fibre"]]) { const y = v[k] === "" && k === "fb" ? 0 : num(v[k]); if (y === null || y < 0 || y > hi) return err(`${what} per 100g should be between 0 and ${hi}.`); x[k] = y; }
    if (!x.n) return err("Give it a name."); if (x.p + x.c + x.f > 105) return err("Those add up to more than 100g. Check you're using the 'per 100g' column.");
    await DB.put("foods", x); A.foods = await DB.all("foods"); await choose({ ...x, own: 1 });
  }
}));
/* a new day started while the app was open */
document.addEventListener("visibilitychange", () => { if (document.hidden && SH) { keep(); saveDraft(); } if (!document.hidden && SH && SH.kind === "scan" && !SH.busy && STREAM && STREAM.getVideoTracks()[0].readyState === "ended") { stopCam(); startCam(); } if (document.hidden || sheet.open || !SET) return; const t = today(); if (t !== LASTDAY) { if (DAY === LASTDAY) DAY = t; LASTDAY = t; } render(); });

(async () => {
  try { await DB.open(); SET = (await DB.get("settings", "main")) || null; await reload(); render(); if (SET) await resume(); } catch (e) { console.error(e); $("#view").innerHTML = '<div class="card"><h2>Nourish can\'t open its storage</h2><p>Private browsing blocks it. Open the app from your Home Screen, or in a normal Safari tab.</p></div>'; }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
