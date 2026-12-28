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
const itemSum = (l) => Core.sum(l.items);
const dayLogs = (d) => A.logs.filter((l) => l.date === d).sort((a, b) => a.at - b.at);
const dayTotal = (d) => Core.sum(dayLogs(d).map(itemSum));
const loggedDays = () => [...new Set(A.logs.map((l) => l.date))].sort();
const livePots = () => A.pots.filter((p) => p.left > 5 && !p.done).sort((a, b) => b.at - a.at);
const allFoods = () => [...A.foods.map((f) => ({ ...f, own: 1 })), ...livePots().map((p) => ({ id: "pot:" + p.id, n: p.name, st: "", ...p.per, dp: 350, own: 1, pot: p.id })), ...FOODS];
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 17 ? "Snack" : h < 21 ? "Dinner" : "Snack"; };
const title = (l) => l.title || l.items.map((i) => i.n.replace(/, (cooked|dry|raw|tinned, drained)$/, "")).join(", ");
const grams = (l) => l.items.reduce((t, i) => t + i.g, 0);
const mk = (food, g) => ({ n: food.n, g, ...Core.forGrams(food, g), fid: food.id, ...(food.pot ? { pot: food.pot } : {}) });
async function reload() { for (const s of ["logs", "foods", "saved", "pots"]) A[s] = await DB.all(s); }
const saveSet = async () => DB.put("settings", SET);

/* ---------- screens ---------- */
const NAV = [["today", "Today", "heart"], ["pots", "Pots", "pot"], ["cycle", "Cycle", "moon"], ["summary", "Summary", "chart"]];
function render() {
  theme();
  $("#nav").innerHTML = SET ? NAV.map(([id, t, i]) => `<button data-nav="${id}" ${VIEW === id ? 'aria-current="page"' : ""}>${ic(I[i], 21)}${t}</button>`).join("") : "";
  $("#nav").hidden = !SET; $("#nav").style.display = SET ? "" : "none";
  $("#view").innerHTML = !SET ? welcome() : { today: vToday, pots: vPots, cycle: vCycle, summary: vSummary }[VIEW]();
  loadPhotos();
}
async function loadPhotos() { for (const im of document.querySelectorAll("img[data-photo]")) { const p = await DB.get("photos", im.dataset.photo); if (p) im.src = p.src; else im.remove(); } }
const macros = (t) => `<div class="four"><div><span>Protein</span><strong>${n0(t.p)}g</strong></div><div><span>Carbs</span><strong>${n0(t.c)}g</strong></div><div><span>Fat</span><strong>${n0(t.f)}g</strong></div><div><span>Fibre</span><strong>${n0(t.fb)}g</strong></div></div>`;

function setFields(s) {
  const c = s.cycle || {};
  return `<div class="two"><label>Deficit days (kcal)<input name="deficit" inputmode="numeric" value="${s.deficit || ""}" placeholder="e.g. 2000"></label><label>Maintenance (kcal)<input name="maintenance" inputmode="numeric" value="${s.maintenance || ""}" placeholder="e.g. 2400"></label>
  <label>Protein, from (g)<input name="pmin" inputmode="numeric" value="${s.pmin || ""}" placeholder="e.g. 80"></label><label>Protein, to (g)<input name="pmax" inputmode="numeric" value="${s.pmax || ""}" placeholder="e.g. 110"></label></div>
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
  const cy = SET.cycleOn ? Core.cycleOn(DAY, SET.cycle) : null;
  const left = target ? target - tot.k : 0;
  const hello = DAY !== t ? `<h1>${nice(DAY, { weekday: "long" })}<br><em>${logs.length ? "looking back." : "nothing logged."}</em></h1>` : `<h1>Hey gorgeous,<br><em>${logs.length ? "look at you go." : "what's first?"}</em></h1>`;
  const top = topSaved();
  return `<div class="row between" style="align-items:flex-start"><div class="col"><span class="sm muted">${nice(DAY)}</span>${hello}</div><div class="row"><button class="round" data-do="flip" aria-label="Switch between day and evening look">${ic(document.documentElement.dataset.theme === "plum" ? I.sun : I.moon, 20)}</button><button class="round" data-do="settings" aria-label="Settings">${ic(I.cog, 20)}</button></div></div>
  <section class="card" style="padding:16px 18px"><div class="row between base"><h3>${st ? `${st}-day streak` : "Start a streak"}</h3><span class="xs muted">Consistency over perfection</span></div>
  <div class="week">${strip.map((d) => `<button class="${days.includes(d) ? "on" : ""} ${d === DAY ? "sel" : ""}" data-day="${d}" aria-label="${nice(d)}${days.includes(d) ? ", logged" : ""}"><i></i>${nice(d, { weekday: "narrow" })}</button>`).join("")}</div>
  <div class="row between"><button class="btn plain" style="width:auto;padding:0" data-day="${Core.addDays(DAY, -1)}">← Day before</button>${DAY !== t ? `<button class="btn plain" style="width:auto;padding:0" data-day="${t}">Back to today</button>` : ""}</div></section>
  <section class="card"><div class="row between base"><span class="sm muted" style="font-weight:600">${DAY === t ? "Logged today" : "Logged"}</span><span class="big">${n0(tot.k)} <span class="sm muted" style="font-family:'DM Sans'">${target ? `of ${n0(target)} ` : ""}kcal</span></span></div>
  ${target ? `<div class="bar"><b style="width:${Math.min(100, (tot.k / target) * 100)}%"></b></div>` : ""}${macros(tot)}
  <span class="sm muted">${[target ? (left > 0 ? `About ${n0(left)} kcal to go` : "You've reached today's target. If you're hungry, eat.") : "", SET.pmin && tot.p < SET.pmin ? `${n0(SET.pmin - tot.p)}g protein to go` : SET.pmin ? "Protein done ✓" : ""].filter(Boolean).join(" · ")}</span></section>
  <div class="three"><button class="act main" data-do="snap">${ic(I.cam)}Snap</button><button class="act" data-do="say">${ic(I.mic)}Say it</button><button class="act" data-do="scan">${ic(I.scan)}Scan</button></div>
  ${top.length ? `<div class="chips" aria-label="One-tap favourites">${top.map((s) => `<button class="chip" data-quick="${s.id}">+ ${esc(s.name)}</button>`).join("")}</div>` : ""}
  ${cy ? `<div class="note"><strong class="sm">Day ${cy.day} · ${cy.phase === "Period due" ? "period due" : cy.phase.toLowerCase()}</strong><span class="sm">${phaseTip(cy.phase)}</span></div>` : ""}
  <section class="col" style="gap:10px"><h2>${DAY === t ? "Today's plate" : "On your plate"}</h2>${logs.map((l) => `<button class="item" data-log="${l.id}">${l.photo ? `<img data-photo="${l.photo}" alt="">` : ""}<span class="grow"><span class="xs muted">${esc(l.meal)}</span><strong>${esc(title(l))}</strong></span><span class="sm muted" style="white-space:nowrap">${n0(grams(l))}g · ${n0(itemSum(l).k)}</span></button>`).join("")}
  <button class="dash" data-do="say">${ic(I.plus, 18)}Add ${DAY === t ? mealNow().toLowerCase() : "something"}</button>${!logs.length && dayLogs(Core.addDays(DAY, -1)).length ? `<button class="btn plain" data-do="same">Same as the day before</button>` : ""}</section>
  ${livePots().length ? `<section class="col" style="gap:10px"><h2>Your pots</h2><div class="two">${livePots().slice(0, 4).map(potCard).join("")}</div></section>` : ""}`;
}
const phaseTip = (p) => ({ Period: "Be gentle with yourself. Beans, greens and lean meat are good sources of iron.", Follicular: "A good stretch for steady meals and stronger gym sessions.", Ovulation: "Keep protein in every meal, and keep water nearby.", Luteal: "Cravings often show up now, so your target is maintenance. Greek yoghurt with 2 squares of dark chocolate is a lovely planned treat.", "Period due": "Your period could start any day. Log it on the Cycle tab when it does." }[p]);
function topSaved() { const c = {}; A.logs.forEach((l) => { if (l.saved) c[l.saved] = (c[l.saved] || 0) + 1; }); return [...A.saved].sort((a, b) => (c[b.id] || 0) - (c[a.id] || 0)).slice(0, 8); }
const potCard = (p) => `<button class="pot" data-pot="${p.id}"><strong>${esc(p.name)}</strong><span class="xs">${p.left > 5 && !p.done ? `${(p.left / 1000).toFixed(1)}kg left` : "All gone"} · ${n0(p.per.k)} kcal per 100g</span></button>`;

function vPots() {
  const live = livePots(), old = A.pots.filter((p) => !live.includes(p)).sort((a, b) => b.at - a.at);
  return `<h1>Your pots<br><em>cook once, weigh portions.</em></h1><div class="card"><p class="sm">Add what goes in, weigh the finished pot, then just weigh your plate. It's more accurate than guessing from a photo.</p><button class="btn" data-do="newpot">New pot</button></div>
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

function vSummary() {
  const span = RANGE === "week" ? 7 : 30, end = today(), from = Core.addDays(end, 1 - span);
  const days = loggedDays().filter((d) => d >= from && d <= end), tots = days.map(dayTotal), N = days.length || 1, av = Core.sum(tots); Core.KEYS.forEach((k) => { av[k] /= N; });
  const logs = A.logs.filter((l) => l.date >= from && l.date <= end), fav = {}; logs.forEach((l) => { const t = title(l); fav[t] = (fav[t] || 0) + 1; });
  const favs = Object.entries(fav).filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const e = [av.p * 4, av.c * 4, av.f * 9], fibre = tots.filter((t) => t.fb >= 25).length, prot = SET.pmin ? tots.filter((t) => t.p >= SET.pmin).length : 0;
  const good = [], more = [];
  if (days.length >= 2) {
    if (fibre >= N / 2) good.push(`Fibre reached 25g on ${fibre} of ${N} days.`); else more.push("Fibre: beans, lentils, veg or berries all help.");
    if (SET.pmin) { if (prot >= N / 2) good.push(`Protein on track on ${prot} of ${N} days.`); else more.push("Protein: try eggs, Greek yoghurt or an extra bit of chicken earlier in the day."); }
    if (!good.length) good.push(`You logged ${days.length} days. That's the habit building.`);
    if (!more.length) more.push("More of the same. Try one new veg this week.");
  }
  const s = (d) => nice(d, { day: "numeric", month: "short" }), dot = (c) => `<i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:5px"></i>`;
  return `<div class="seg"><button data-range="week" aria-pressed="${RANGE === "week"}">Week</button><button data-range="month" aria-pressed="${RANGE === "month"}">Month</button></div>
  <div class="col"><span class="sm muted">${s(from)} – ${s(end)}</span><h1>${days.length ? `You showed up<br><em>${days.length} of ${span} days.</em>` : `Nothing here yet,<br><em>and that's fine.</em>`}</h1></div>
  ${days.length ? `<section class="card"><div class="row between base"><span class="sm muted" style="font-weight:600">Average on logged days</span><span class="big">${n0(av.k)} <span class="sm muted" style="font-family:'DM Sans'">kcal</span></span></div>
  <div class="split"><span style="flex:${e[0] || 1};background:var(--accent)"></span><span style="flex:${e[1] || 1};background:var(--mid)"></span><span style="flex:${e[2] || 1};background:var(--deep)"></span></div>
  <div class="four"><div><span>${dot("var(--accent)")}Protein</span><strong>${n0(av.p)}g</strong></div><div><span>${dot("var(--mid)")}Carbs</span><strong>${n0(av.c)}g</strong></div><div><span>${dot("var(--deep)")}Fat</span><strong>${n0(av.f)}g</strong></div><div><span>Fibre</span><strong>${n0(av.fb)}g</strong></div></div></section>` : ""}
  ${favs.length ? `<h2>Your favourites</h2><section class="card" style="gap:0;padding:6px 16px">${favs.map(([t, c]) => `<div class="row between" style="padding:10px 0"><strong>${esc(t)}</strong><span class="muted sm">${c} times</span></div>`).join("")}</section>` : ""}
  ${good.length ? `<div class="two"><div class="note"><strong class="sm">Going well</strong><span class="sm">${good.join(" ")}</span></div><div class="card" style="padding:14px;gap:4px"><strong class="sm">A bit more of</strong><span class="sm">${more.join(" ")}</span></div></div>` : ""}
  <section class="card"><h3>Life Hub</h3><p class="sm muted">Sends your daily totals and meal names. Photos and cycle dates stay on your phone.</p><button class="btn" data-do="hub">Send to Life Hub</button>${SET.sent ? `<span class="xs muted">Last shared ${nice(SET.sent, { day: "numeric", month: "long" })}</span>` : ""}</section>`;
}

/* ---------- the sheet ---------- */
const sheet = $("#sheet");
function openSheet(s) { SH = s; drawSheet(); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function closeSheet() { stopCam(); SH = null; if (sheet.open) sheet.close(); render(); }
sheet.addEventListener("close", () => { if (sheet.open) return; stopCam(); SH = null; }); // ignore a late "close" if a new sheet is already up
const head = (t) => `<div class="row between"><h2>${t}</h2><button class="x" data-do="close" aria-label="Close">✕</button></div>`;
function drawSheet() { sheet.innerHTML = `<div class="sheet">${{ log: sLog, pot: sPot, portion: sPortion, pick: sPick, label: sLabel, scan: sScan, settings: sSettings, saved: sSaved, period: sPeriod }[SH.kind]()}</div>`; loadPhotos(); }
const newLog = (x = {}) => ({ kind: "log", items: [], text: "", meal: mealNow(), date: DAY, ...x });

const lineHTML = (it, i) => it.n ? `<div class="line"><button class="name" data-pick="${i}" aria-label="Change ${esc(it.n)}">${esc(it.n)}<small>${n0(it.k)} kcal · ${n0(it.p)}g protein${it.guess ? ' · <span class="flag">guessed weight</span>' : it.est ? ' · <span class="flag">typical recipe</span>' : ""}</small></button><div class="g"><input inputmode="decimal" data-g="${i}" value="${Math.round(it.g * 10) / 10}" aria-label="Grams of ${esc(it.n)}"></div><button class="del" data-rm="${i}" aria-label="Remove ${esc(it.n)}">✕</button></div>`
  : `<div class="line miss"><button class="name" data-pick="${i}">${esc(it.label)}<small class="flag">Not sure what this is. Tap to choose.</small></button><div class="g"><input inputmode="decimal" data-g="${i}" value="${it.g}" aria-label="Grams"></div><button class="del" data-rm="${i}" aria-label="Remove">✕</button></div>`;
const totalHTML = () => { const t = Core.sum(SH.items); return `<div id="tot" class="col" style="gap:10px"><div class="row between base"><span class="muted sm">Total</span><span class="big">${n0(t.k)} <span class="sm muted">kcal</span></span></div>${macros(t)}</div>`; };
const textBox = (ph) => `<label>Say or type what's in it<textarea id="text" rows="3" placeholder="${ph}" autocapitalize="off">${esc(SH.text)}</textarea></label><span class="xs muted">Tap the microphone on your keyboard to talk.</span><button class="btn alt" data-do="work">Work it out</button>`;
function sLog() {
  const src = SH.photoSrc ? `src="${SH.photoSrc}"` : SH.photo ? `data-photo="${SH.photo}"` : "";
  return `${head(SH.id ? "Edit meal" : "Log a meal")}${src ? `<img class="hero" ${src} alt="Your meal">` : ""}
  <div class="chips wrap">${MEALS.map((m) => `<button class="chip" data-meal="${m}" aria-pressed="${SH.meal === m}">${m}</button>`).join("")}</div>
  ${textBox("cooked bulgur wheat 150g, chicken thighs 140g, broccoli 80g")}${SH.err ? `<p class="err" role="alert">${esc(SH.err)}</p>` : ""}
  ${SH.items.map(lineHTML).join("")}<div class="two"><button class="btn alt" data-do="pickNew">Search foods</button><button class="btn alt" data-do="${src ? "unphoto" : "addphoto"}">${src ? "Remove photo" : "Add photo"}</button></div>
  ${SH.items.length ? `${totalHTML()}${SH.id || SH.saved ? "" : `<label class="switch">Save as a favourite<input type="checkbox" id="fav" ${SH.fav ? "checked" : ""}></label>`}<label>Name (optional)<input id="title" value="${esc(SH.title || "")}" placeholder="e.g. Carrot cake porridge"></label><button class="btn" data-do="savelog">${SH.id ? "Save changes" : "Log it"}</button>` : ""}
  ${SH.id ? `<button class="btn alt" data-do="again">Log this again today</button><button class="btn plain" data-do="dellog">Delete</button>` : ""}`;
}
function sPot() {
  const raw = SH.items.reduce((t, i) => t + (i.g || 0), 0);
  return `${head("New pot")}<label>What are you making?<input id="title" value="${esc(SH.title || "")}" placeholder="e.g. Leek and bean stew"></label>${textBox("1kg chicken thighs, 300g bulgur, 2 onions, 1 tin chopped tomatoes")}${SH.err ? `<p class="err" role="alert">${esc(SH.err)}</p>` : ""}${SH.items.map(lineHTML).join("")}<button class="btn alt" data-do="pickNew">Search foods</button>
  ${SH.items.length ? `<label>Finished pot weighs (g)<input id="cooked" inputmode="numeric" value="${SH.cooked || ""}" placeholder="Weigh it cooked, minus the empty pot"></label><span class="xs muted">Not sure? Ingredients add up to ${n0(raw)}g. Water adds weight and simmering takes it away, so weighing is best.</span>${totalHTML()}<button class="btn" data-do="savepot">Save pot</button>` : ""}`;
}
function sPortion() {
  const p = A.pots.find((x) => x.id === SH.pot), live = p.left > 5 && !p.done;
  return `${head(esc(p.name))}${live ? `<p class="muted sm">${n0(p.left)}g left of ${n0(p.cooked)}g</p><div class="chips wrap">${MEALS.slice(0, 4).map((m) => `<button class="chip" data-meal="${m}" aria-pressed="${SH.meal === m}">${m}</button>`).join("")}</div><label>My portion (g)<input id="portion" inputmode="numeric" value="${SH.g}"></label><div id="ptot">${macrosFor(p, SH.g)}</div><button class="btn" data-do="logpot">Log it</button><button class="btn plain" data-do="potdone">Pot's finished</button>` : macros(p.per) + '<p class="xs muted">Per 100g</p>'}
  <button class="btn alt" data-do="recook">Cook this again</button><button class="btn plain" data-do="delpot">Delete pot</button><span class="xs muted">Meals you've already logged stay in your diary.</span>`;
}
const macrosFor = (p, g) => { const t = Core.forGrams(p.per, num(g) || 0); return `<p class="big" style="margin-bottom:8px">${n0(t.k)} <span class="sm muted">kcal</span></p>${macros(t)}`; };
function sPick() { return `${head("Choose a food")}<input id="q" type="search" placeholder="Search" value="${esc(SH.q)}" aria-label="Search foods" autocapitalize="off"><div id="hits" class="col" style="gap:8px">${hits()}</div><button class="btn alt" data-do="label">Add a food from its label</button><button class="btn plain" data-do="back">Back</button>`; }
const hits = () => { const all = allFoods(), xs = SH.q.trim() ? Core.search(SH.q, all, SH.back.kind === "pot" ? "r" : "c", 20).map((x) => x.f) : all.slice(0, 20); SH.hits = xs; return xs.map((f, i) => `<button class="item" data-hit="${i}"><span class="grow"><strong>${esc(f.n)}</strong><span class="xs muted">${n0(f.k)} kcal · ${n0(f.p)}g protein per 100g${f.est ? " · typical recipe" : ""}</span></span></button>`).join("") || '<p class="muted sm">No match. Add it from its label below.</p>'; };
function sLabel() { const f = SH.food || {}, v = (k) => (f[k] === undefined ? "" : Math.round(f[k] * 10) / 10); return `${head(SH.title || "Add from a label")}${SH.note ? `<div class="note" role="alert"><strong>${esc(SH.note)}</strong><span class="sm">${esc(SH.msg)}</span></div>` : `<p class="sm muted">${esc(SH.msg || "Use the 'per 100g' column on the packet.")}</p>`}<form id="label" class="col" style="gap:12px"><label>Name<input name="n" value="${esc(f.n || SH.q || "")}" required maxlength="80"></label><div class="two"><label>Calories (kcal)<input name="k" inputmode="decimal" value="${v("k")}" required></label><label>Protein (g)<input name="p" inputmode="decimal" value="${v("p")}" required></label><label>Carbohydrate (g)<input name="c" inputmode="decimal" value="${v("c")}" required></label><label>Fat (g)<input name="f" inputmode="decimal" value="${v("f")}" required></label><label>Fibre (g)<input name="fb" inputmode="decimal" value="${v("fb")}"></label></div><p class="err" id="label-err" role="alert"></p><button class="btn">Save food</button></form>`; }
function sScan() { return `${head("Scan a barcode")}<div class="cam" id="cambox"><video id="vid" playsinline muted autoplay></video><canvas id="still" hidden></canvas><i class="frame"></i></div><p class="scan-msg" id="scan-msg" role="status">Starting the camera…</p><button class="btn alt" data-do="codephoto">Take a photo of the barcode instead</button><form id="code" class="row"><input name="code" inputmode="numeric" placeholder="Or type the number" aria-label="Barcode number"><button class="btn" style="width:auto">Find</button></form><p class="xs muted">Only the barcode number is sent, to Open Food Facts, to look up the product.</p>`; }
function sSaved() { const s = A.saved.find((x) => x.id === SH.id); return `${head(esc(s.name))}${macros(Core.sum(s.items))}<p class="sm muted">${esc(s.items.map((i) => `${i.n} ${n0(i.g)}g`).join(", "))}</p><button class="btn" data-do="usesaved">Log it</button><button class="btn plain" data-do="delsaved">Remove favourite</button>`; }
function sPeriod() { return `${head("Log period start")}<label>First day<input id="pdate" type="date" value="${today()}" max="${today()}"></label><p class="err" id="p-err" role="alert"></p><button class="btn" data-do="saveperiod">Save</button>`; }
function sSettings() { return `${head("Settings")}<form id="settings" class="col" style="gap:12px">${setFields(SET)}<button class="btn">Save</button></form><h3>Backup</h3><p class="sm muted">Your diary lives only on this phone. Save a backup to Files now and then, and before you delete the app or change phones.</p><button class="btn alt" data-do="backup">Save a backup</button><button class="btn plain" data-do="restore">Restore from a backup</button><p class="xs muted">${n0(A.logs.length)} meals logged${SET.backup ? ` · last backup ${nice(SET.backup, { day: "numeric", month: "long" })}` : " · no backup yet"}</p>`; }

/* ---------- actions ---------- */
function keep() { if (!SH) return; const g = (id) => $("#" + id, sheet); if (g("text")) SH.text = g("text").value; if (g("title")) SH.title = g("title").value.trim(); if (g("cooked")) SH.cooked = g("cooked").value; if (g("fav")) SH.fav = g("fav").checked; }
function addText() {
  const t = SH.text.trim(); if (!t) return false;
  const exact = SH.kind === "log" && A.saved.find((s) => s.name.toLowerCase() === t.toLowerCase().replace(/^my /, "").replace(/[.!]$/, ""));
  if (exact) { SH.items.push(...structuredClone(exact.items)); SH.saved = exact.id; SH.title = SH.title || exact.name; }
  else { const got = Core.parse(t, allFoods(), { pot: SH.kind === "pot" }); if (!got.length) { SH.err = "I couldn't find a food in that. Try 'chicken thighs 150g'."; return false; }
    got.forEach((x) => SH.items.push(x.food ? { ...mk(x.food, x.grams), guess: x.guess, est: x.food.est } : { label: x.label, g: x.grams })); }
  SH.text = ""; SH.err = ""; return true;
}
const clean = (items) => items.map(({ n, g, k, p, c, f, fb, fid, pot }) => ({ n, g, k, p, c, f, fb, fid, ...(pot ? { pot } : {}) }));
function ready() {
  if (SH.text.trim()) { addText(); drawSheet(); if (!SH.err) toast("Check these, then save"); return false; }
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
const useSaved = async (id) => { const s = A.saved.find((x) => x.id === id); await saveLog({ items: s.items, title: s.name, saved: id, date: DAY, meal: /tea|coffee|latte/i.test(s.name) ? "Drink" : mealNow() }); render(); toast(`${s.name} logged`); };

const DO = {
  flip, close: closeSheet,
  settings: () => openSheet({ kind: "settings" }),
  say: () => { openSheet(newLog()); $("#text", sheet).focus(); },
  snap: () => { $("#cam").value = ""; $("#cam").click(); },
  addphoto: () => { keep(); $("#lib").value = ""; $("#lib").click(); },
  unphoto: () => { keep(); SH.photo = SH.photoSrc = null; drawSheet(); },
  scan: () => { openSheet({ kind: "scan", back: newLog() }); startCam(); },
  codephoto: () => { stopCam(); $("#codepic").value = ""; $("#codepic").click(); },
  work: () => { keep(); if (!SH.text.trim()) SH.err = "Say or type what you had first."; else addText(); drawSheet(); },
  pickNew: () => { keep(); openSheet({ kind: "pick", back: SH, i: null, q: "" }); $("#q", sheet).focus(); },
  back: () => openSheet(SH.back),
  label: () => openSheet({ kind: "label", back: SH.back, i: SH.i, q: SH.q }),
  savelog: async () => { keep(); if (!ready()) return; const edit = !!SH.id; await saveLog(SH); closeSheet(); toast(edit ? "Saved" : "Logged. Look at you."); },
  dellog: async () => { if (!confirm("Delete this meal?")) return; const l = A.logs.find((x) => x.id === SH.id); await DB.batch([...potOps(l.items, []), ...(l.photo ? [["del", "photos", l.photo]] : []), ["del", "logs", l.id]]); await reload(); closeSheet(); toast("Deleted"); },
  again: async () => { keep(); if (!ready()) return; await saveLog({ items: SH.items, title: SH.title, saved: SH.saved, date: today(), meal: mealNow() }); DAY = today(); closeSheet(); toast("Logged again"); },
  same: async () => { for (const l of dayLogs(Core.addDays(DAY, -1))) await saveLog({ items: l.items.map(({ pot, ...i }) => i), title: l.title, saved: l.saved, date: DAY, meal: l.meal }); render(); toast("Copied. Edit anything that changed."); },
  newpot: () => openSheet({ kind: "pot", items: [], text: "" }),
  recook: () => { const p = A.pots.find((x) => x.id === SH.pot); openSheet({ kind: "pot", items: structuredClone(p.items), text: "", title: p.name }); },
  savepot: async () => {
    keep(); if (!SH.title) { SH.err = "Give your pot a name."; return drawSheet(); } if (!ready()) return;
    const w = num(SH.cooked); if (!(w >= 50 && w <= 30000)) { SH.err = "Add the finished weight in grams, like 1900."; return drawSheet(); }
    const items = clean(SH.items); await DB.put("pots", { id: uid(), name: SH.title, items: items.map(({ pot, ...i }) => i), cooked: w, left: w, per: Core.per100(Core.sum(items), w), at: Date.now() }); await reload(); closeSheet(); toast("Pot saved. Now just weigh your plate.");
  },
  logpot: async () => { const p = A.pots.find((x) => x.id === SH.pot), g = num($("#portion").value); if (!(g > 0)) return toast("Add your portion in grams"); if (g > p.left + 1) return toast(`Only ${n0(p.left)}g left in this pot`); await saveLog({ items: [{ ...mk({ n: p.name, id: "pot:" + p.id, pot: p.id, ...p.per }, g) }], date: DAY, meal: SH.meal, title: p.name }); closeSheet(); toast("Logged. Look at you."); },
  potdone: async () => { const p = A.pots.find((x) => x.id === SH.pot); await DB.put("pots", { ...p, done: true }); await reload(); closeSheet(); },
  delpot: async () => { if (!confirm("Delete this pot?")) return; await DB.del("pots", SH.pot); await reload(); closeSheet(); },
  usesaved: async () => { const id = SH.id; closeSheet(); await useSaved(id); },
  delsaved: async () => { await DB.del("saved", SH.id); await reload(); closeSheet(); },
  period: () => openSheet({ kind: "period" }),
  saveperiod: async () => { const d = $("#pdate").value, h = SET.cycle.history; if (!d || d > today()) return void ($("#p-err").textContent = "Pick today or an earlier date."); if (h.some((x) => Math.abs(Core.daysBetween(x, d)) < 14 && x !== d)) return void ($("#p-err").textContent = "There's already a start within two weeks of that. Remove it first if it was wrong."); SET.cycle.history = [...new Set([...h, d])].sort(); await saveSet(); closeSheet(); toast("Logged. Be gentle with yourself."); },
  hub: async () => {
    const days = {}; loggedDays().forEach((d) => { const t = dayTotal(d); days[d] = { kcal: Math.round(t.k), protein: Math.round(t.p), carbs: Math.round(t.c), fat: Math.round(t.f), fibre: Math.round(t.fb), target: Core.targetOn(d, SET), meals: dayLogs(d).map((l) => ({ meal: l.meal, title: title(l).slice(0, 120), kcal: Math.round(itemSum(l).k) })) }; });
    if (!Object.keys(days).length) return toast("Log a meal first");
    if (await shareFile(`nourish-${stamp()}.json`, { app: "nourish", version: 1, exported_at: new Date().toISOString(), days })) { SET.sent = today(); await saveSet(); render(); }
  },
  backup: async () => { const d = { app: "nourish-backup", version: 1, made: new Date().toISOString() }; for (const s of DB.STORES) d[s] = await DB.all(s); if (await shareFile(`backup-of-nourish-${stamp()}.json`, d)) { SET.backup = today(); await saveSet(); drawSheet(); } },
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
  if (d.range) { RANGE = d.range; return render(); }
  if (d.quick) { b.disabled = true; return useSaved(d.quick); }
  if (d.log) { const l = A.logs.find((x) => x.id === d.log); return openSheet({ kind: "log", text: "", ...structuredClone(l) }); }
  if (d.pot) return openSheet({ kind: "portion", pot: d.pot, g: Math.round(Math.min(350, A.pots.find((p) => p.id === d.pot).left)), meal: mealNow() });
  if (d.saved) return openSheet({ kind: "saved", id: d.saved });
  if (d.meal) { keep(); SH.meal = d.meal; if ($("#portion")) SH.g = $("#portion").value; return drawSheet(); }
  if (d.pick) { keep(); const i = +d.pick, it = SH.items[i]; openSheet({ kind: "pick", back: SH, i, q: it.n ? "" : it.label.replace(/[\d.]+\s*(g|kg|ml|l)?\b/g, "").trim() }); return $("#q", sheet).focus(); }
  if (d.rm) { keep(); SH.items.splice(+d.rm, 1); return drawSheet(); }
  if (d.hit) return choose(SH.hits[+d.hit]);
  if (d.unperiod) { if (!confirm("Remove this date?")) return; SET.cycle.history = SET.cycle.history.filter((x) => x !== d.unperiod); await saveSet(); render(); }
}));
function choose(food, guess) { const { back, i } = SH; if (i === null || i === undefined) back.items.push({ ...mk(food, food.dp || 100), guess: true, est: food.est }); else back.items[i] = { ...mk(food, back.items[i].g), est: food.est }; back.err = ""; openSheet(back); }
sheet.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.g) { const it = SH.items[+t.dataset.g], g = Math.max(0, num(t.value) || 0), r = it.g ? g / it.g : null; const f = allFoods().find((x) => x.id === it.fid) || A.pots.filter((p) => "pot:" + p.id === it.fid).map((p) => p.per)[0];
    if (it.n) { if (!it.base) it.base = f ? Core.forGrams(f, 100) : it.g ? Core.per100(it, it.g) : null; if (it.base) Object.assign(it, Core.forGrams(it.base, g)); else if (r) Core.KEYS.forEach((k) => { it[k] *= r; }); }
    it.g = g; it.guess = false; const s = $("small", t.closest(".line")); if (it.n) s.textContent = `${n0(it.k)} kcal · ${n0(it.p)}g protein`; const tot = $("#tot", sheet); if (tot) tot.outerHTML = totalHTML(); }
  if (t.id === "q") { SH.q = t.value; $("#hits").innerHTML = hits(); }
  if (t.id === "portion") { SH.g = t.value; $("#ptot").innerHTML = macrosFor(A.pots.find((p) => p.id === SH.pot), t.value); }
});
document.addEventListener("submit", guard(async (e) => {
  e.preventDefault(); const f = e.target;
  if (f.id === "welcome" || f.id === "settings") { try { SET = { ...readFields(f, SET || { id: "main" }) }; } catch (err) { $("#set-err", f).textContent = err.message; return; } await saveSet(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); if (sheet.open) closeSheet(); else render(); return toast("Saved"); }
  if (f.id === "code") return lookup(new FormData(f).get("code"));
  if (f.id === "label") {
    const v = Object.fromEntries(new FormData(f)), x = { id: uid(), n: v.n.trim(), st: "", dp: (SH.food && SH.food.dp) || 100, ...(SH.code ? { code: SH.code } : {}) }, err = (m) => { $("#label-err").textContent = m; };
    for (const [k, hi, what] of [["k", 900, "Calories"], ["p", 100, "Protein"], ["c", 100, "Carbohydrate"], ["f", 100, "Fat"], ["fb", 100, "Fibre"]]) { const y = v[k] === "" && k === "fb" ? 0 : num(v[k]); if (y === null || y < 0 || y > hi) return err(`${what} per 100g should be between 0 and ${hi}.`); x[k] = y; }
    if (!x.n) return err("Give it a name."); if (x.p + x.c + x.f > 105) return err("Those add up to more than 100g. Check you're using the 'per 100g' column.");
    await DB.put("foods", x); A.foods = await DB.all("foods"); choose({ ...x, own: 1 });
  }
}));
/* a new day started while the app was open */
document.addEventListener("visibilitychange", () => { if (!document.hidden && SH && SH.kind === "scan" && !SH.busy && STREAM && STREAM.getVideoTracks()[0].readyState === "ended") { stopCam(); startCam(); } if (document.hidden || sheet.open || !SET) return; const t = today(); if (t !== LASTDAY) { if (DAY === LASTDAY) DAY = t; LASTDAY = t; } render(); });

(async () => {
  try { await DB.open(); SET = (await DB.get("settings", "main")) || null; await reload(); render(); } catch (e) { console.error(e); $("#view").innerHTML = '<div class="card"><h2>Nourish can\'t open its storage</h2><p>Private browsing blocks it. Open the app from your Home Screen, or in a normal Safari tab.</p></div>'; }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
