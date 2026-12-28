const test = require("node:test"), assert = require("node:assert"), Scan = require("../scan.js");
/* draws one line across a barcode, then blurs it like an out-of-focus camera */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"], P = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const inv = (s) => [...s].map((c) => (c === "1" ? "0" : "1")).join(""), rev = (s) => [...s].reverse().join("");
function line(code, mod, blur) {
  const bits = "0".repeat(12) + "101" + [...code.slice(1, 7)].map((d, i) => (P[code[0]][i] === "L" ? L[d] : rev(inv(L[d])))).join("") + "01010" + [...code.slice(7)].map((d) => inv(L[d])).join("") + "101" + "0".repeat(12);
  const w = Math.round(bits.length * mod), raw = Array.from({ length: w }, (_, i) => (bits[Math.floor(i / mod)] === "1" ? 40 : 220)), s = blur * mod, r = Math.ceil(s * 3);
  return Float32Array.from(raw, (_, i) => { let t = 0, k = 0; for (let j = -r; j <= r; j++) { const g = Math.exp(-(j * j) / (2 * s * s)); t += g * raw[Math.max(0, Math.min(w - 1, i + j))]; k += g; } return t / k; });
}
test("reads blurry barcodes", () => { for (const code of ["5000157024671", "4006381333931", "9780201379624"]) for (const blur of [0.3, 0.6]) assert.equal(Scan.match(line(code, 6, blur))?.code, code, `${code} blur ${blur}`); });
test("a flat grey line isn't a barcode", () => assert.equal(Scan.match(new Float32Array(900).fill(128)), null));
test("spots a mistyped number", () => { assert.ok(Scan.validCode("5000157024671")); assert.ok(!Scan.validCode("5000157024672")); assert.ok(!Scan.validCode("123")); });
