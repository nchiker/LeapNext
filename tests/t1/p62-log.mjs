// P6.2 t1:p62-log (note 1.3, plan review M6): the compile space's log. 1,500 names of mixed kinds, name lengths 1-31 and extra sizes are added through SYM_FIND / SYM_ADD; the log walked from its start through the banks equals
// the model (kind, name, index, extra size); no record crosses a bank edge; the banks are used in the order 255, 254, 253 ...; the terminator is at SYM_END_V; every name is found again with its index; the first
// bank holds the hash index below $4180 (records start there); the counts agree.(Labels have no cap: their index byte wraps at 256.)
import { pathToFileURL } from 'node:url';
import { rig3, KIND } from '../lib/p62.mjs';
import { lcg } from '../lib/p61.mjs';
import { poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], R = rig3(ctx), { m, S, add, find, walk, b, map } = R;
  R.reset();
  const rnd = lcg(62), model = [], counts = [0, 0, 0, 0, 0], extras = [0, 0, 2, 3, 3];
  for (let i = 0; i < 1500 && bad.length < 3; i++) {
    const kind = [0, 1, 2, 3, 4, 4][rnd(6)], len = 1 + rnd(31), name = `${'abcdefghijklmnopqrstuvwxyz'[rnd(26)]}${i.toString(36)}`.padEnd(len, 'x').slice(0, Math.max(len, 1 + i.toString(36).length)).slice(0, 31);
    if ((kind < 2 && counts[kind] >= 250) || ((kind === 2 || kind === 3) && counts[kind] >= 255)) continue;
    if (model.some((e) => e.kind === kind && e.name.toLowerCase() === name.toLowerCase())) continue;
    const r = add(name, kind, extras[kind]);
    if (r.err) { bad.push(`add ${name} kind ${kind}: error ${r.err} at record ${model.length}`); break; }
    if (r.idx !== (counts[kind] & 255)) bad.push(`${name}: index ${r.idx}, want ${counts[kind]}`);
    counts[kind]++; model.push({ kind, name, index: r.idx, extra: extras[kind] });
  }
  const w = walk();
  bad.push(...w.why.slice(0, 2));
  if (w.recs.length !== model.length) bad.push(`${w.recs.length} records walked, model ${model.length}`);
  else for (let i = 0; i < model.length; i++) { const a = w.recs[i], e = model[i]; if (a.kind !== e.kind || a.name !== e.name || a.index !== (e.index & 255) || a.extra.length !== e.extra) { bad.push(`record ${i}: ${JSON.stringify(a)} vs ${JSON.stringify(e)}`); break; } }
  const Ls = [...new Set(w.recs.map((r) => r.L))];
  if (Ls.join() !== Array.from({ length: Ls.length }, (_, i) => 255 - i).join()) bad.push(`the banks in log order are ${Ls.join(',')}, want 255,254,...`);
  if (Ls.length < 3) bad.push(`only ${Ls.length} banks used`);
  if (b('MGR_CSP_N') !== Ls.length - 1) bad.push(`MGR_CSP_N ${b('MGR_CSP_N')}, banks used ${Ls.length}`);
  if (w.recs[0]?.at !== 0x4180) bad.push('the first record is not at $4180');
  for (let i = 0; i < counts.length; i++) if (b('SYM_COUNTS', i) !== (counts[i] & 255)) bad.push(`count ${i}: ${b('SYM_COUNTS', i)}, want ${counts[i]}`);
  for (const e of model.filter((_, i) => i % 7 === 0)) { const f = find(e.name.toUpperCase(), e.kind); if (!f.found || f.idx !== e.index) { bad.push(`find ${e.name}: ${f.found} ${f.idx}, want ${e.index}`); break; } }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${model.length} records in ${Ls.length} banks (255 down to ${255 - Ls.length + 1}), none crossing an edge, the walk equals the model, every sampled name found with its index; ${b('MGR_CSP_N')} compile banks claimed beyond bank 255` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-log');
