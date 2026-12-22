// P12.3 t2:p123-stale (docs/parts/P12.3.md, acceptance tests): after a run that ended inside a block, after NEW and after a cold start on planted noise the live cell is clear and a typed command that fails outside a run does not jump. Control: without the two clears the cell stays set.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, poke, bankSym, patchAt } from '../lib/p123.mjs';
import { mgrKit } from '../../tools/machine.mjs';

const GUARD = (end) => ['WHEN ERROR c', ...end, 'ELSE', 'PRINT "JUMPED"', 'END WHEN'];
const ENDS = [['END inside a block', ['END']], ['STOP inside a block', ['STOP']], ['an error in the handler', ['PRINT 1 / 0', 'ELSE', 'PRINT 1 / 0']], ['the end of the program', ['PRINT "x"', 'END']]];
export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  const lines = (end) => (end.includes('ELSE') ? ['WHEN ERROR c', ...end, 'END WHEN'] : GUARD(end));
  for (const [name, end] of ENDS) {
    s.exec(lines(end));
    if (s.byte('WH_LIVE') !== 0) bad.push(`after ${name}: WH_LIVE ${s.byte('WH_LIVE')}`);
    for (const [cmd, code] of [['LOAD "NONE"', 22], ['SAVE "A B"', 23]]) {
      const r = s.out(cmd).join('|');
      if (!r.includes(`RUNTIME ERROR ${code}`) || s.rows().some((x) => x === 'JUMPED')) bad.push(`after ${name}, ${cmd}: "${r.slice(-60)}"`);
      s.end();
    }
  }
  s.exec(GUARD(['END'])); s.out('NEW');
  if (s.byte('WH_LIVE') !== 0) bad.push(`after NEW: WH_LIVE ${s.byte('WH_LIVE')}`);
  // cold start on noise planted in the cell before the ROM has run
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' });
  poke(m, SY.get('WH_LIVE'), [0xA5]);
  const k = mgrKit(m, SY);
  if (k.byte('WH_LIVE') !== 0) bad.push(`after a cold start on noise: WH_LIVE ${k.byte('WH_LIVE')}`);
  // control: the exit's and the reset's writes of the cell taken out
  const noClear = (banks, home, c, S) => {
    const a = S('WH_LIVE'), pat = [0x32, a & 255, a >> 8];
    patchAt(home, S('V2_SPILL_EXIT'), 8, pat, [0, 0, 0]);
    patchAt(banks, 5 * 8192 + bankSym(c, 5, 'B5_HW_RESET') - 0x2000, 16, pat, [0, 0, 0]);
  };
  const x = kit(ctx, { patch: noClear });
  x.exec(GUARD(['END']));
  if (x.byte('WH_LIVE') !== 1) bad.push(`control: without the exit's clear WH_LIVE is ${x.byte('WH_LIVE')}`);
  x.out('NEW');
  if (x.byte('WH_LIVE') !== 1) bad.push(`control: without the reset's clear WH_LIVE after NEW is ${x.byte('WH_LIVE')}`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.join(' | ') : 'WH_LIVE is clear after END, STOP, an error in the handler, a normal end, NEW and a cold start on noise; typed file commands fail with their own error; control (no clears) leaves it set' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-stale');
