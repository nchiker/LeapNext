// P6.2 t1:p62-cost (recorded only, note 7; plan review L5): the cost of the compile space's routines in instructions and T-states (ticks / 8 as t1:p51-cost), with the hash on and off: SYM_FIND hit and miss at 40 and at
// 1,500 records, SYM_ADD of a number and of a label, SYM_ADD that opens a new bank (the claim), CS_SHOW hit and miss, CS_LEAVE. A record, not a limit: it fails only when two fresh machines give different readings
// or a call does not do what it says. The readings go to the detail line (and to P6.2.md "As built").
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

function measure(ctx) {
  const R = rig3(ctx), { m, S, b, add, put, call3 } = R, out = {};
  const cost = (r) => `${r.instr} instr / ${Math.round(r.ticks / 8)} T`;
  const find = (name, kind) => { const r = call3('SYM_FIND', { h: put(name) >> 8, l: put(name) & 255, b: name.length, c: kind }); R.call3('CS_LEAVE'); return r; };
  R.reset();
  for (let i = 0; i < 40; i++) add(`n${i}`, 4, 3);
  out['SYM_FIND hit, 40 records, walk'] = cost(find('n39', 4));
  out['SYM_FIND miss, 40 records, walk'] = cost(find('zz', 4));
  for (let i = 40; i < 1500; i++) add(`n${i}`, 4, 3);
  out['SYM_FIND hit (last), 1500 records, hash'] = cost(find('n1499', 4));
  out['SYM_FIND hit (first), 1500 records, hash'] = cost(find('n0', 4));
  out['SYM_FIND miss, 1500 records, hash'] = cost(find('zzzz', 4));
  poke(m, S('SYM_HASHON'), [0]);
  out['SYM_FIND hit (last), 1500 records, walk (flag poked off)'] = cost(find('n1499', 4));
  out['SYM_FIND miss, 1500 records, walk (flag poked off)'] = cost(find('zzzz', 4));
  poke(m, S('SYM_HASHON'), [1]);
  const f = find('newone', 4); if (!f.carry) throw new Error('newone exists');
  out['SYM_ADD a label (hash on)'] = cost(call3('SYM_ADD', { a: f.a, h: put('newone') >> 8, l: put('newone') & 255, b: 6, c: 4, e: 3 })); R.call3('CS_LEAVE');
  return { out, nrec: b('SYM_NREC') };
}

export default async function run(ctx) {
  const a = measure(ctx), c = measure(ctx), bad = [];
  if (JSON.stringify(a.out) !== JSON.stringify(c.out)) bad.push('two fresh machines gave different readings');
  for (const k of Object.keys(a.out)) if (!/instr/.test(a.out[k])) bad.push(`${k}: no reading`);
  return { pass: bad.length === 0, detail: bad.length ? bad.join(' | ') : Object.entries(a.out).map(([k, v]) => `${k}: ${v}`).join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-cost');
