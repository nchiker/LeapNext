// P5.1 t1:p51-map-data (PLAN 1.6): MAP_DATA (E = L) shows map[L] in slot 2 and map[L+1] in slot 3, the shadows agree, the CPU sees those banks' bytes; it polls the chip before the slot writes; MAP_POOL puts the pair back.
// Control: with a wrong shadow (it names the wanted bank while the slot shows another) the check fails.
import { pathToFileURL } from 'node:url';
import { poke, peek, portTrace, bankBytes, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], k = mgrKit(ctx.machine('full', { images: 'build' }), ctx.syms('build-exrom', 'build-home')), { m, S, K } = k;
  if (k.data(5).carry) throw new Error('the data claim failed');
  const map = (l) => k.byte('RAM_MAP', l), lo = k.byte('WIN_POOL_LO'), hi = k.byte('WIN_POOL_HI');
  const shadows = () => [0, 1].map((i) => k.byte('WIN_SH', i));
  const verdict = (l) => {
    const why = [], sl = k.slots(), want = [map(l), map((l + 1) & 255)];
    if (sl.slice(2, 4).join() !== want.join()) why.push(`L=${l}: slots 2,3 show ${sl.slice(2, 4).join(',')}, map has ${want.join(',')}`);
    if (shadows().join() !== sl.slice(2, 4).join()) why.push(`L=${l}: shadows ${shadows().join(',')}, slots ${sl.slice(2, 4).join(',')}`);
    return why;
  };
  // a marker in each claimed bank, through the window itself
  for (const l of [0, 2]) { K.call('MAP_DATA', { e: l }); bad.push(...verdict(l)); poke(m, 0x4000, [0xA0 + l]); poke(m, 0x6000, [0xA1 + l]); }
  K.call('MAP_POOL');
  for (let l = 0; l < 4; l++) if (bankBytes(m, map(l))[0] !== 0xA0 + l) bad.push(`the marker written at L=${l} is not in bank map[${l}]`);
  for (const l of [1, 3, 0, 0]) {
    const tr = portTrace(m); K.call('MAP_DATA', { e: l }); tr.stop();
    bad.push(...verdict(l));
    if (peek(m, 0x4000)[0] !== 0xA0 + l || (l < 3 && peek(m, 0x6000)[0] !== 0xA1 + l)) bad.push(`L=${l}: the CPU does not see the banks' bytes`);
    const poll = tr.ev.findIndex((e) => !e.w && e.d && e.sel === 0x52), out = tr.ev.findIndex((e) => e.w && e.d && (e.sel === 0x12 || e.sel === 0x13));
    if (poll < 0 || (out >= 0 && poll > out)) bad.push(`L=${l}: no chip poll before the slot write`);
  }
  // L = 255: the second slot wraps to map[0] (P5.1 code review L4)
  K.call('MAP_DATA', { e: 255 }); bad.push(...verdict(255));
  if (peek(m, 0x6000)[0] !== 0xA0) bad.push('L=255: slot 3 does not show the bank of map[0]');
  K.call('MAP_POOL');
  if (k.slots().slice(2, 4).join() !== [lo, hi].join() || shadows().join() !== [lo, hi].join()) bad.push(`MAP_POOL: slots ${k.slots().slice(2, 4).join(',')}, shadows ${shadows().join(',')}, want ${lo},${hi}`);
  // control: a shadow that lies makes the mapper skip the write
  poke(m, S('WIN_SH'), [map(0)]); K.call('MAP_DATA', { e: 0 });
  if (verdict(0).length === 0) bad.push('control: a wrong shadow was not detected');
  poke(m, S('WIN_SH'), [0xFE, 0xFE]); K.call('MAP_POOL');
  k.release(S('MGR_H_DATA'));
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'MAP_DATA shows map[L], map[L+1] in slots 2, 3 with the shadows, after a chip poll; bytes written through the window are in the claimed banks; MAP_POOL restores the pair; the wrong-shadow control fails as it should' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p51-map-data');
