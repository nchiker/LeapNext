// P5.5 t1:p55-fn-cost (docs/parts/P5.5.md 7): the cost of EXP LN ASN ACS ATN, called the way BUILTIN_FN_NUM calls bank 1: T-states and bus remaps per call, the far calls (two remaps each), and the deepest
// calculator stack (plan review L4: the bank code writes CALC_STACK itself, so the 8-slot check is the test's). A record, with limits: at most 40 far calls a call (the host's budget is 100 a frame), at most 8 slots.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { bankKit, bytesOf, intForm, M } from '../lib/p55.mjs';

const INPUTS = { 34: [0.5, -3.7, 80.2, 1e-5], 35: [0.3, 2, 1000.5, 1.0001], 36: [0.1, 0.7, 0.95, -0.999], 37: [0.1, -0.7, 0.95, 0.3], 38: [0.1, 0.9, 5.5, -1000.5] };

export default async function run(ctx) {
  const K = bankKit(ctx), bad = [], rows = [];
  for (const idx of [34, 35, 36, 37, 38]) {
    let tmin = 1e12, tmax = 0, rmax = 0, pk = 0, n = 0;
    for (const v of INPUTS[idx]) {
      const r = K.call(idx, bytesOf(v), { peak: true });
      if (r.hang) { bad.push(`${M.NAMES[idx]}(${v}) did not return`); continue; }
      tmin = Math.min(tmin, r.T); tmax = Math.max(tmax, r.T); rmax = Math.max(rmax, r.remaps); pk = Math.max(pk, r.peak); n++;
    }
    const far = rmax / 2;
    if (far > 40) bad.push(`${M.NAMES[idx]}: ${far} far calls a call (limit 40)`);
    if (pk > 8) bad.push(`${M.NAMES[idx]}: calculator stack ${pk} deep (limit 8)`);
    rows.push(`${M.NAMES[idx]} ${tmin}-${tmax} T, up to ${far} far calls (${rmax} remaps), stack ${pk}`);
  }
  const small = K.call(35, intForm(2)); rows.push(`LN(INT 2) ${small.T} T`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : rows.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p55-fn-cost');
