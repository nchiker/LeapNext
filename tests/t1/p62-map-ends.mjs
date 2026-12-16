// P6.2 t1:p62-map-ends (note 1.2, plan review D13/L2): the map's two ends. Data banks grow up from entry 0, compile banks down from entry $FE (CSP_BASE = $FE); entry 255 is the pool-low bank, fixed, never a claim and
// never released. For the splits (all, 0), (0, all), (half, half), (1, all-1), (all-1, 1) of the banks above the floor, on a 512K and a 1,792K machine: every claim is granted (the sum is the number free less the
// floor), the entries are where the ends say, entry 255 is unchanged, no entry is used twice, the bitmap rebuilt from the owners' lists equals the live one, and releasing both gives back every bank and leaves 255.
import { pathToFileURL } from 'node:url';
import { mgrKit, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  for (const memory of ['plus-512k', 'plus-1792k']) {
    let all = null;
    for (const [name, f] of [['(all,0)', (a) => [a, 0]], ['(0,all)', (a) => [0, a]], ['(half,half)', (a) => [a >> 1, a - (a >> 1)]], ['(1,all-1)', (a) => [1, a - 1]], ['(all-1,1)', (a) => [a - 1, 1]]]) {
      const k = mgrKit(ctx.machine('full', { images: 'build', memory }), ctx.syms('build-exrom', 'build-home')), { m, S } = k;
      const free0 = k.byte('MGR_FREE_CNT'), floor = k.byte('MGR_FLOOR');
      const a = free0 - floor, [d, c] = f(a), tag = `${memory} ${name}`;
      all = a;
      const p255 = peek(m, S('RAM_MAP') + 255)[0], pool = k.byte('WIN_POOL_LO');
      if (p255 !== pool) bad.push(`${tag}: entry 255 is ${p255}, pool-low ${pool}`);
      if (d && k.data(d).carry) bad.push(`${tag}: the data claim of ${d} was refused`);
      if (c && k.csp(c).carry) bad.push(`${tag}: the compile claim of ${c} was refused`);
      const map = (l) => peek(m, S('RAM_MAP') + l)[0];
      const used = new Set();
      for (let i = 0; i < d; i++) { const b = map(k.byte('MGR_DATA_BASE') + i); if (b === 0xFF || used.has(b)) bad.push(`${tag}: data entry ${i} is ${b}`); used.add(b); }
      for (let i = 0; i < c; i++) { const l = 254 - i, b = map(l); if (b === 0xFF || used.has(b)) bad.push(`${tag}: compile entry L=${l} is ${b}`); used.add(b); }
      if (map(255) !== pool) bad.push(`${tag}: entry 255 changed to ${map(255)}`);
      if (k.byte('MGR_FREE_CNT') !== floor) bad.push(`${tag}: ${k.byte('MGR_FREE_CNT')} free, want the floor ${floor}`);
      for (const w of k.rebuild().slice(0, 2)) bad.push(`${tag}: ${w}`);
      k.release(S('MGR_H_DATA')); k.release(S('MGR_H_CSP'));
      if (k.byte('MGR_FREE_CNT') !== free0) bad.push(`${tag}: after the releases ${k.byte('MGR_FREE_CNT')} free, want ${free0}`);
      if (map(255) !== pool) bad.push(`${tag}: a release changed entry 255 to ${map(255)}`);
      for (const w of k.rebuild().slice(0, 2)) bad.push(`${tag} released: ${w}`);
    }
    notes.push(`${memory}: 5 splits of ${all} banks`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${notes.join('; ')}; entry 255 fixed, no entry twice, rebuilt bitmap equal, all given back` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-map-ends');
