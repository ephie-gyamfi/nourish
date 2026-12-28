/* Reading barcodes from camera frames. No screen code here, so it can be tested. Needs vendor/zxing.min.js. */
(function (root) {
  "use strict";
  const Z = () => root.ZXing;
  let reader;
  function getReader() {
    if (reader) return reader;
    const z = Z(); reader = new z.MultiFormatReader();
    reader.setHints(new Map([[z.DecodeHintType.POSSIBLE_FORMATS, [z.BarcodeFormat.EAN_13, z.BarcodeFormat.EAN_8, z.BarcodeFormat.UPC_A]], [z.DecodeHintType.TRY_HARDER, true]]));
    return reader;
  }
  /* Real bars give the same number at several heights. A lucky row of printed text doesn't. */
  function decode(g, w, h) {
    const code = decodeOnce(g, w, h); if (!code) return null;
    const n = 16, size = Math.floor(h / n); if (size < 2) return null; let same = 0;
    for (let i = 0; i < n; i++) if (decodeOnce(g.slice(i * size * w, (i + 1) * size * w), w, size) === code && ++same >= 3) return code;
    return null;
  }
  function decodeOnce(grey, w, h) {
    const z = Z();
    try { return getReader().decodeWithState(new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(grey, w, h)))).getText(); } catch (_) { return null; }
  }

  const grey = (rgba) => { const out = new Uint8ClampedArray(rgba.length / 4); for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8; return out; };
  function turn(g, w, h) { const out = new Uint8ClampedArray(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = g[y * w + x]; return out; }

  /* Average rows into one line, following the tilt: bars add up, camera noise cancels out. */
  function flatten(g, w, h, slope, y0, y1, step) {
    const line = new Float32Array(w), mid = h / 2; let n = 0;
    for (let y = y0; y < y1; y += step) { const d = Math.round((y - mid) * slope); n++; for (let x = 0; x < w; x++) { const i = x + d; line[x] += g[y * w + (i < 0 ? 0 : i >= w ? w - 1 : i)]; } }
    for (let x = 0; x < w; x++) line[x] /= n; return line;
  }
  const energy = (l) => { let e = 0; for (let i = 2; i < l.length; i++) { const d = l[i] - l[i - 2]; e += d * d; } return e; };
  function tilt(g, w, h) { let best = 0, top = -1; for (let s = -0.27; s <= 0.271; s += 0.03) { const e = energy(flatten(g, w, h, s, Math.floor(h * 0.25), Math.floor(h * 0.75), 5)); if (e > top) { top = e; best = s; } } let fine = best; for (const d of [-0.015, 0.015]) { const e = energy(flatten(g, w, h, best + d, Math.floor(h * 0.25), Math.floor(h * 0.75), 5)); if (e > top) { top = e; fine = best + d; } } return fine; }

  /* Bars look the same higher up and lower down; writing doesn't. */
  function samey(g, w, h, slope) { const a = unit(flatten(g, w, h, slope, Math.floor(h * 0.32), Math.floor(h * 0.42), 1)), b = unit(flatten(g, w, h, slope, Math.floor(h * 0.56), Math.floor(h * 0.66), 1)); let c = 0; for (let i = 0; i < w; i++) c += a[i] * b[i]; return c; }

  /* Where do the stripes start and end? */
  function extent(l) {
    const w = l.length, r = Math.max(6, Math.round(w / 45)), act = new Float32Array(w); let sum = 0; const d = (i) => (i < 1 || i >= w ? 0 : Math.abs(l[i] - l[i - 1]));
    for (let i = -r; i <= r; i++) sum += d(i); for (let i = 0; i < w; i++) { act[i] = sum; sum += d(i + r + 1) - d(i - r); }
    const cut = [...act].sort((a, b) => a - b)[Math.floor(w * 0.85)] * 0.3; let bs = 0, be = 0, s = -1;
    for (let i = 0; i <= w; i++) { if (i < w && act[i] > cut) { if (s < 0) s = i; } else if (s >= 0) { if (i - s > be - bs) { bs = s; be = i; } s = -1; } }
    return [bs + r, be - r];
  }

  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  const inv = (s) => s.replace(/./g, (c) => (c === "1" ? "0" : "1")), rev = (s) => [...s].reverse().join("");
  const SETS = { L, G: L.map((x) => rev(inv(x))), R: L.map(inv) }, PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
  const LEFT = [...SETS.L.map((b, i) => ["L", i, b]), ...SETS.G.map((b, i) => ["G", i, b])], RIGHT = SETS.R.map((b, i) => ["R", i, b]);
  const SUB = 4, N = 95 * SUB, startOf = (k) => (k < 6 ? 3 + 7 * k : 8 + 7 * k), SOFT = [0.35, 0.7, 1.05];
  const validCode = (c) => { if (!/^(\d{8}|\d{12,14})$/.test(c)) return false; const d = [...c].reverse().map(Number); return d.reduce((t, x, i) => t + x * (i % 2 ? 3 : 1), 0) % 10 === 0; };
  const kernels = SOFT.map((s) => { const r = Math.ceil(s * SUB * 3), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * (s * SUB) ** 2)); k.push(v); t += v; } return { r, k: k.map((v) => v / t) }; });
  function soften(bits, { r, k }) { const n = bits.length * SUB, out = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let j = -r; j <= r; j++) { const m = Math.floor((i + j) / SUB); if (m >= 0 && m < bits.length && bits[m] === "1") v += k[j + r]; } out[i] = v; } return out; }
  const unit = (a) => { let m = 0, q = 0; for (const v of a) m += v; m /= a.length; const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { o[i] = a[i] - m; q += o[i] * o[i]; } q = Math.sqrt(q) || 1; for (let i = 0; i < a.length; i++) o[i] /= q; return o; };
  /* each digit's stripes as they look when blurred, for three amounts of blur (the neighbours are taken as mid-grey edges: left digits start light, end dark) */
  const SHAPES = kernels.map((k) => ({ left: LEFT.map(([, , b]) => unit(soften("1" + b + "0", k).slice(SUB, 8 * SUB))), right: RIGHT.map(([, , b]) => unit(soften("0" + b + "1", k).slice(SUB, 8 * SUB))) }));

  const sample = (l, x0, x1) => { const o = new Float32Array(N), k = (x1 - x0) / N; for (let i = 0; i < N; i++) { const p = x0 + (i + 0.5) * k - 0.5, a = Math.floor(p), f = p - a, w = l.length - 1; o[i] = 255 - (l[Math.max(0, Math.min(w, a))] * (1 - f) + l[Math.max(0, Math.min(w, a + 1))] * f); } return o; };
  function fit(o, shapes) {
    const picks = []; let total = 0;
    for (let k = 0; k < 12; k++) { const a = startOf(k) * SUB, n = 7 * SUB, set = k < 6 ? shapes.left : shapes.right; let m = 0, q = 0; for (let i = 0; i < n; i++) m += o[a + i]; m /= n; for (let i = 0; i < n; i++) q += (o[a + i] - m) ** 2; q = Math.sqrt(q) || 1; let best = -2, at = 0; for (let t = 0; t < set.length; t++) { const s = set[t]; let c = 0; for (let i = 0; i < n; i++) c += o[a + i] * s[i]; if (c > best) { best = c; at = t; } } picks.push(at); total += best / q; }
    return { picks, score: total / 12 };
  }
  const bitsOf = (p) => "101" + p.slice(0, 6).map((t) => LEFT[t][2]).join("") + "01010" + p.slice(6).map((t) => RIGHT[t][2]).join("") + "101";
  const codeOf = (p) => { const first = PARITY.indexOf(p.slice(0, 6).map((t) => LEFT[t][0]).join("")); return first < 0 ? null : first + p.slice(0, 6).map((t) => LEFT[t][1]).join("") + p.slice(6).map((t) => RIGHT[t][1]).join(""); };
  /* how well a whole redrawn, blurred barcode matches the picture, in the worst third of it */
  function agree(o, bits, k) { const m = soften(bits, k), n = Math.floor(N / 5); let worst = 1; for (let s = 0; s < 5; s++) { const a = unit(o.slice(s * n, (s + 1) * n)), b = unit(m.slice(s * n, (s + 1) * n)); let c = 0; for (let i = 0; i < n; i++) c += a[i] * b[i]; worst = Math.min(worst, c); } return worst; }

  /* Read soft-edged stripes by finding the digits that, once blurred, look like them. Returns a code only when the check digit and the whole picture agree. */
  function match(l) {
    const [e0, e1] = extent(l), mod = (e1 - e0) / 95; if (mod < 1.6) return null;
    const seen = [];
    for (let i = -4; i <= 4; i += 0.5) for (let j = -4; j <= 4; j += 0.5) { const o = sample(l, e0 + i * mod, e1 + j * mod), r = fit(o, SHAPES[1]); seen.push({ i, j, s: r.score }); }
    seen.sort((a, b) => b.s - a.s); const found = new Map();
    for (const c of seen.slice(0, 5)) for (let di = -0.25; di <= 0.25; di += 0.25) for (let dj = -0.25; dj <= 0.25; dj += 0.25) { const o = sample(l, e0 + (c.i + di) * mod, e1 + (c.j + dj) * mod); SHAPES.forEach((sh, q) => { const r = fit(o, sh), code = codeOf(r.picks); if (!code || !validCode(code)) return; const a = agree(o, bitsOf(r.picks), kernels[q]); if (a > (found.get(code) || 0)) found.set(code, a); }); }
    const top = [...found].sort((a, b) => b[1] - a[1]); if (!top.length || top[0][1] < 0.93 || (top[1] && top[0][1] - top[1][1] < 0.02)) return null;
    return { code: top[0][0], sure: top[0][1] };
  }

  /* One look at a picture. The careful matcher wins; the quick reader alone (short codes, odd angles) is only a maybe, to be seen twice. */
  function read(g, w, h) {
    const quick = decode(g, w, h), s = tilt(g, w, h);
    if (samey(g, w, h, s) >= 0.6) for (const [a, b] of [[0.3, 0.7], [0.15, 0.45]]) {
      const r = match(flatten(g, w, h, s, Math.floor(h * a), Math.floor(h * b), 2));
      if (r) { const code = r.code.replace(/^0(?=\d{12}$)/, ""); return { code, sure: code === quick ? 1 : r.sure }; }
    }
    return quick ? { code: quick, sure: 0.5 } : null;
  }

  /* What does the picture look like? "none" = no stripes, "blurry" = stripes with soft edges, "sharp" = clear stripes, just not read yet. */
  function look(g, w, h) {
    const s0 = tilt(g, w, h); if (samey(g, w, h, s0) < 0.6) return { state: "none" };
    const l = flatten(g, w, h, s0, Math.floor(h * 0.35), Math.floor(h * 0.65), 2), [a, b] = extent(l), part = Array.from(l.slice(a, b)); if (part.length < w * 0.12) return { state: "none" };
    const r = Math.max(4, Math.round(part.length / 14)); let flips = 0, side = 0, soft = 0, n = 0, range = 0;
    for (let i = 0; i < part.length; i++) { let lo = 255, hi = 0; for (let j = Math.max(0, i - r); j <= Math.min(part.length - 1, i + r); j++) { if (part[j] < lo) lo = part[j]; if (part[j] > hi) hi = part[j]; } range += hi - lo; const t = (part[i] - lo) / (hi - lo || 1); n++; if (t > 0.2 && t < 0.8) soft++; const s = t > 0.6 ? 1 : t < 0.4 ? -1 : side; if (side && s !== side) flips++; side = s; }
    range /= n; soft /= n; return { state: flips < 10 || range < 12 ? "none" : soft > 0.42 ? "blurry" : "sharp", flips, range, soft };
  }

  const api = { grey, turn, read, look, decode, match, validCode };
  if (typeof module !== "undefined") module.exports = api; else root.Scan = api;
})(this);
