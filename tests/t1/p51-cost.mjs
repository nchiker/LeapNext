// P5.1 t1:p51-cost (docs/parts/P5.1.md 7, plan review M3): T-states and bus remaps of MAP_DATA (hit and miss, with its poll, the chip idle), of the MAP_DATA + MAP_POOL round trip (the borrow P5.2 is told of), and of the manager's
// entries through the gate. A record, not a limit (it decides any later fast path): it fails only when two fresh machines give different readings or a call does not do what it says. Interrupts off.
import { pathToFileURL } from 'node:url';
import { poke, ticks, remapCounter, mgrKit, MGR_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

function measure(ctx) {
  const k = mgrKit(ctx.machine('full', { images: 'build' }), ctx.syms('build-exrom', 'build-home')), { m, S } = k, st = m.cpu.state, rc = remapCounter(m);
  const lo = (a) => a & 255, hi = (a) => a >> 8, AT = 0xF600;
  const once = (code, regs = {}) => {
    poke(m, AT, [...code, 0x18, 0xFE]);
    Object.assign(st, { iff1: 0, iff2: 0, ei: 0, halted: 0, prefix: 0, sp: 0xFF00, pc: AT }, regs);
    const t0 = ticks(m), r0 = rc.n;
    for (let n = 0; st.pc !== AT + code.length; n++) { m.stepInstruction(); if (n > 100000) throw new Error('the stub did not return'); }
    return { t: (ticks(m) - t0) / 8, remaps: rc.n - r0, carry: (st.f & 1) === 1 };
  };
  const call = (name) => [0xCD, lo(S(name)), hi(S(name))];
  const gate = (entry) => { const at = S(MGR_ENTRY[entry]); return [0xCD, lo(S('FARCALL')), hi(S('FARCALL')), 0, lo(at), hi(at)]; };
  const out = {};
  k.data(6);
  const map = call('MAP_DATA'), pool = call('MAP_POOL');
  once(pool);
  once(map, { e: 0 }); out['MAP_DATA hit'] = once(map, { e: 0 }); out['MAP_DATA miss (both slots)'] = once(map, { e: 2 });
  once(pool);
  out['MAP_DATA then MAP_POOL (round trip)'] = once([...map, ...pool], { e: 4 });
  k.release(S('MGR_H_DATA'));
  for (const n of [1, 4]) {
    out[`claim statement ${n}`] = once(gate('stmt'), { b: n });
    out[`release statement ${n}`] = once(gate('release'), { a: 0 });
  }
  out['claim data 1'] = once(gate('data'), { b: 1 });
  out['release data 1'] = once(gate('release'), { a: 1 });
  out['release with nothing held'] = once(gate('release'), { a: 0 });
  out['MGR_FREE'] = once(gate('free'));
  const why = k.rebuild();
  for (const [name, r] of Object.entries(out)) if (name.startsWith('claim') && r.carry) why.push(`${name} was refused`);
  return { out, why };
}

export default async function run(ctx) {
  const a = measure(ctx), b = measure(ctx), bad = [...a.why];
  if (JSON.stringify(a.out) !== JSON.stringify(b.out)) bad.push('two fresh machines gave different readings');
  const rows = Object.entries(a.out).map(([name, v]) => `${name}: ${v.t} T/${v.remaps} remaps`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : rows.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p51-cost');
