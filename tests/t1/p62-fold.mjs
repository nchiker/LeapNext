// P6.2 t1:p62-fold (Fable ruling A1): F1 (the equal-bytes fast path of NAME_CMP_FOLD) changes no result. The built routine is called through the gate and its Z, HL and DE on return are
// compared with a model written here (fold a-z only; stop at the first folded mismatch; HL and DE left AT the mismatching pair, or one past the end when all match). A and C are not compared (undefined by contract).
// Cases: all 65,536 byte pairs at length 1; lengths 2, 5 and 31 with a mismatch at the first, a middle and the last position, none, and a case-only difference at each of those positions.
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const fold = (x) => (x >= 0x61 && x <= 0x7A ? x - 0x20 : x);
export default async function run(ctx) {
  const bad = [], R = rig3(ctx), { m, call3 } = R, HLA = 0xF700, DEA = 0xF780;
  let n = 0;
  const check = (hl, de, tag) => {
    const len = hl.length;
    poke(m, HLA, hl); poke(m, DEA, de);
    const r = call3('NAME_CMP_FOLD', { h: HLA >> 8, l: HLA & 255, d: DEA >> 8, e: DEA & 255, b: len });
    let i = 0; while (i < len && fold(hl[i]) === fold(de[i])) i++;
    const z = i === len, hlw = HLA + i, dew = DEA + i;
    const gz = (r.f & 0x40) !== 0, ghl = r.h * 256 + r.l, gde = r.d * 256 + r.e;
    n++;
    if (gz !== z || ghl !== hlw || gde !== dew) bad.push(`${tag}: hl=[${hl}] de=[${de}] got Z=${gz} HL=${ghl.toString(16)} DE=${gde.toString(16)}, want Z=${z} HL=${hlw.toString(16)} DE=${dew.toString(16)}`);
  };
  for (let a = 0; a < 256 && bad.length < 3; a++) for (let b = 0; b < 256; b++) check([a], [b], `len1 ${a},${b}`);
  const swap = (c) => (c >= 0x61 && c <= 0x7A ? c - 0x20 : c >= 0x41 && c <= 0x5A ? c + 0x20 : c ^ 1);
  for (const len of [2, 5, 31]) {
    const base = Array.from({ length: len }, (_, i) => 0x61 + ((i * 5 + len) % 26));
    const pos = [...new Set([0, len >> 1, len - 1])];
    check(base, base.slice(), `len${len} equal`);
    check(base, base.map((c) => fold(c)), `len${len} upper`);
    for (const p of pos) {
      const mis = base.slice(); mis[p] = base[p] === 0x7A ? 0x79 : base[p] + 1; check(base, mis, `len${len} mismatch@${p}`);
      const misU = base.map(fold); misU[p] = 0x30; check(base, misU, `len${len} mismatch-after-fold@${p}`);
      const cs = base.slice(); cs[p] = swap(base[p]); check(base, cs, `len${len} case-only@${p}`);
      const cs2 = base.map(fold); cs2[p] = base[p]; check(base, cs2, `len${len} case-only2@${p}`);
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${n} calls: Z, HL and DE equal the model (65,536 pairs at length 1; lengths 2, 5, 31 with mismatch / case-only at first, middle, last)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-fold');
