// P5.5: the bit-exact model of the bank-1 number functions (EXP LN ASN ACS ATN) and of the calculator under them.
// The calculator's add, subtract, multiply and divide are Leap-C's float core (src/rom/exrom_calc.asm; ~/2068-Leap-C/tools/fpmodel.py is its Python
// model); here they are ported with Numbers (BigInt only for the rare divide that a double cannot floor safely). A float is [s, e, m32]:
// s = 0 or 128, e = the exponent byte (0 = zero), m32 = the 32-bit mantissa with its top bit set. Every operation rounds to nearest, ties away,
// on the guard byte, as the calculator's pack does, so a model result is the 5 bytes the Z80 leaves on the calculator stack.
// The functions below follow src/banks/ln_num.inc step by step (same order of operations); a change to one must change the other.
// Angles are DEGREES (decision D8): ATN, ASN and ACS match SIN, COS and TAN.

const T32 = 4294967296, T39 = 2 ** 39, T40 = 2 ** 40;
export class FloatError extends Error { constructor(code) { super('E' + code); this.code = code; } }
export const ZERO = [0, 0, 0];

// ---- the format
export function unpack(b) {
  if (b[0] === 0) {                       // zero, or the small-integer form [0][sign][lo][hi][0]
    const v = b[2] | (b[3] << 8);
    if (v === 0) return ZERO;
    return fromInt(b[1] ? v - 65536 : v);
  }
  return [b[1] & 0x80, b[0], (((b[1] | 0x80) * 16777216) + b[2] * 65536 + b[3] * 256 + b[4])];
}
export function pack(t) {
  if (t[1] === 0) return [0, 0, 0, 0, 0];
  return [t[1], ((t[2] / 16777216) | 0) & 0x7F | t[0], (t[2] >>> 16) & 255, (t[2] >>> 8) & 255, t[2] & 255];
}
export function fromInt(n) {
  if (n === 0) return ZERO;
  const s = n < 0 ? 128 : 0, a = Math.abs(n);
  let e = 128 + Math.floor(Math.log2(a)) + 1, m = a * 2 ** (32 - (e - 128));   // a = m32 * 2^(e-128-32)
  return [s, e, m];
}
export function fromDouble(v) {            // the nearest float (ties up on the 33rd bit)
  if (v === 0) return ZERO;
  const s = v < 0 ? 128 : 0, a = Math.abs(v);
  let e = Math.floor(Math.log2(a)) + 1, f = a / 2 ** e;
  if (f >= 1) { f /= 2; e++; } else if (f < 0.5) { f *= 2; e--; }
  let m = Math.round(f * T32);
  if (m >= T32) { m = T32 / 2; e++; }
  if (e + 128 < 1) return ZERO;
  if (e + 128 > 255) throw new FloatError(67);
  return [s, e + 128, m];
}
export const toDouble = (t) => (t[1] === 0 ? 0 : (t[0] ? -1 : 1) * t[2] / T32 * 2 ** (t[1] - 128));
export const neg = (t) => (t[1] === 0 ? t : [t[0] ^ 128, t[1], t[2]]);

// ---- the arithmetic (FADD, FMUL, FDIV, then the pack)
function round(s, e, m40) {               // m40 has bit 39 set
  let m = Math.floor(m40 / 256);
  if (m40 % 256 >= 128) { m++; if (m >= T32) { m = T32 / 2; e++; } }
  if (e > 255) throw new FloatError(67);
  return [s, e, m];
}
function norm(s, e, m) {
  if (m === 0) return null;
  while (m < T39) { m *= 2; e--; if (e === 0) return null; }
  return [s, e, m];
}
function addT(x, y) {                     // y already carries the sign to add
  if (y[1] === 0) return x;
  if (x[1] === 0) return y;
  let xs = x[0], xe = x[1], xm = x[2] * 256, ys = y[0], ye = y[1], ym = y[2] * 256;
  if (ye > xe || (ye === xe && ym > xm)) { [xs, xe, xm, ys, ye, ym] = [ys, ye, ym, xs, xe, xm]; }
  const d = xe - ye;
  if (d >= 40) return round(xs, xe, xm);
  ym = Math.floor(ym / 2 ** d);
  if (xs === ys) {
    let m = xm + ym;
    if (m >= T40) { m = Math.floor(m / 2); xe++; if (xe > 255) throw new FloatError(67); }
    return round(xs, xe, m);
  }
  const r = norm(xs, xe, xm - ym);
  return r ? round(r[0], r[1], r[2]) : ZERO;
}
export const add = (x, y) => addT(x, y);
export const sub = (x, y) => addT(x, y[1] === 0 ? y : [y[0] ^ 128, y[1], y[2]]);
function done(s, e, q) {
  if (q < T39) { e--; q *= 2; }
  if (e > 255) throw new FloatError(67);
  if (e <= 0) return ZERO;
  return round(s, e, q);
}
export function mul(x, y) {
  if (x[1] === 0) return ZERO;
  if (y[1] === 0) return ZERO;
  const a = x[2], b = y[2], a1 = Math.floor(a / 65536), a0 = a % 65536, b1 = Math.floor(b / 65536), b0 = b % 65536;
  const q = a1 * b1 * 256 + Math.floor(((a1 * b0 + a0 * b1) * 65536 + a0 * b0) / 16777216);   // (a*b) >> 24, exact
  return done(x[0] ^ y[0], x[1] + y[1] - 128, q);
}
export function div(x, y) {
  if (y[1] === 0) throw new FloatError(67);
  if (x[1] === 0) return ZERO;
  const f = x[2] * T39 / y[2], fl = Math.floor(f), fr = f - fl;
  let q = fl;
  if (fr < 0.001 || fr > 0.999) q = Number((BigInt(x[2]) << 39n) / BigInt(y[2]));
  return done(x[0] ^ y[0], x[1] - y[1] + 129, q);
}

// ---- constants (the fitted tables are built by tools/p55-fit.mjs and written to src/banks/ln_num_const.inc; the model reads the same numbers)
import { COEF, CONST } from './p55-fit.mjs';
const C = (v) => fromDouble(v);
const ONE = fromInt(1), INVLN2 = C(CONST.INVLN2), LN2HI = C(CONST.LN2HI), LN2LO = C(CONST.LN2LO), C45 = fromInt(45), C90 = fromInt(90), C180 = fromInt(180);
const EXPQ = COEF.EXPQ.map(C), LNS = COEF.LNS.map(C), ATNP = COEF.ATNP.map(C);
export const ASN_TH = CONST.ASN_TH;        // |x| from this on: ASN = sign x (90 - ACS |x|); the byte compare is on the first mantissa byte
export const ASN_TINY = 110;               // exponent byte below which ASN = ATN (|x| < 2^-18)

const x2 = (t) => (t[1] === 0 ? t : [t[0], t[1] + 1, t[2]]);          // inc exponent byte
const hornerZ = (c, x) => { let p = c[0]; for (let i = 1; i < c.length; i++) p = add(mul(p, x), c[i]); return p; };   // c highest degree first, as B1_POLY

// ---- the functions: input = a 5-byte float or the small-integer form; output = { out: 5 bytes } or { err: code }
function EXP(xt) {
  if (xt[1] === 0) return ONE;
  if (xt[1] >= 136) { if (xt[0]) return ZERO; throw new FloatError(67); }
  const y = mul(xt, INVLN2);
  let k = 0;                                                            // B1_ROUND: nearest, ties away; |y| < 0.5 gives 0
  if (y[1] >= 128) { const v = toDouble(y); k = Math.sign(v) * Math.floor(Math.abs(v) + 0.5); }
  const kt = fromInt(k);
  const r1 = sub(xt, mul(kt, LN2HI)), r = sub(r1, mul(kt, LN2LO));
  const q = hornerZ(EXPQ, r);
  const p = add(add(mul(mul(q, r), r), r), ONE);                        // q r r + r + 1
  const e = p[1] + k;
  if (e > 255) throw new FloatError(67);
  if (e <= 0) return ZERO;
  return [p[0], e, p[2]];
}
function LN(xt) {
  if (xt[1] === 0 || xt[0]) throw new FloatError(15);
  const hi = ((xt[2] / 16777216) | 0) & 0x7F;                           // the first mantissa byte
  let m, ee;
  if (hi < 0x35) { m = [0, 129, xt[2]]; ee = xt[1] - 129; } else { m = [0, 128, xt[2]]; ee = xt[1] - 128; }   // m' in [0.707, 1.414)
  const z = div(sub(m, ONE), add(m, ONE));
  const w = mul(z, z), S = hornerZ(LNS, w);
  const t = x2(mul(z, S));
  if (ee === 0) return t;
  const k = fromInt(ee);
  return add(add(t, mul(k, LN2LO)), mul(k, LN2HI));
}
function ATN(xt) {
  if (xt[1] === 0) return ZERO;
  const sg = xt[0];
  let a = [0, xt[1], xt[2]], inv = false, off = false;
  if (a[1] >= 129) { inv = true; a = div(ONE, a); }
  const hi = ((a[2] / 16777216) | 0) & 0x7F;
  let t = a;
  if (a[1] >= 128 || (a[1] === 127 && hi >= 0x54)) { off = true; t = div(sub(a, ONE), add(a, ONE)); }
  const w = mul(t, t), P = hornerZ(ATNP, w);
  let r = mul(t, P);
  if (off) r = add(r, C45);
  if (inv) r = sub(C90, r);
  return sg ? neg(r) : r;
}
function SQRT(n) {                                                      // B1_SQRT: 4 Newton steps from 2^floor((e+2)/2 - 1)
  if (n[1] === 0) return n;
  let y = [0, 128 + ((n[1] - 126) >> 1), T32 / 2];
  for (let i = 0; i < 4; i++) { const s = add(div(n, y), y); y = [s[0], s[1] - 1, s[2]]; }
  return y;
}
function ACOS(xt) {                                                     // B1_ACOS: x in [-1, 1) as a float: 2 atn(sqrt((1-x)/(1+x)))
  const r = x2(ATN(SQRT(div(sub(ONE, xt), add(ONE, xt)))));
  return r;
}
function UNIT(xt) {                                                     // B1_UNIT: error 15 above 1 in magnitude
  if (xt[1] >= 130 || (xt[1] === 129 && xt[2] !== T32 / 2)) throw new FloatError(15);
}
function ASN(xt) {
  if (xt[1] === 0) return ZERO;
  UNIT(xt);
  if (xt[1] < ASN_TINY) return ATN(xt);
  const hi = ((xt[2] / 16777216) | 0) & 0x7F;
  if (xt[1] >= 129 || (xt[1] === 128 && hi >= ASN_TH)) {
    const ax = [0, xt[1], xt[2]];
    const r = sub(C90, ACOS(ax));
    return xt[0] ? neg(r) : r;
  }
  const n = mul(sub(ONE, xt), add(ONE, xt)), s = SQRT(n);
  return x2(ATN(div(xt, add(ONE, s))));
}
function ACS(xt) {
  if (xt[1] === 0) return C90;
  UNIT(xt);
  if (xt[1] === 129 && xt[0]) return C180;
  return ACOS(xt);
}
export const FN = { 34: EXP, 35: LN, 36: ASN, 37: ACS, 38: ATN };
export const NAMES = { 34: 'EXP', 35: 'LN', 36: 'ASN', 37: 'ACS', 38: 'ATN' };
// the host's reference on the received argument (double precision), degrees for the inverse functions
export const REF = { 34: Math.exp, 35: Math.log, 36: (x) => Math.asin(x) * 180 / Math.PI, 37: (x) => Math.acos(x) * 180 / Math.PI, 38: (x) => Math.atan(x) * 180 / Math.PI };

export function run(idx, bytes) {
  try { return { out: pack(FN[idx](unpack(bytes))) }; } catch (e) { if (e instanceof FloatError) return { err: e.code }; throw e; }
}
// the model on a float triple, for the dense sweep (no packing)
export function runT(idx, xt) { try { return FN[idx](xt); } catch (e) { if (e instanceof FloatError) return null; throw e; } }
export const relErr = (idx, xt, got) => {
  const x = toDouble(xt), want = REF[idx](x), g = toDouble(got);
  if (want === 0) return g === 0 ? 0 : Infinity;
  return Math.abs(g - want) / Math.abs(want);
};
