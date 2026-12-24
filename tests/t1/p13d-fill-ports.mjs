// P13.D stage 1 t1:p13d-fill-ports (docs/parts/P13.D_drawing.md 3): FILL's traffic with the chip. Parameters 0-3 the seed (modes 1-2: low byte, y held at 191; modes 3-6: nearest edge), 15 = 2 (colour rule),
// 0 (modes 1-2 with the wide look) or 32 (modes 3-6), command 12; then no write to any register but $52 until a status read of $52 has bit 7 clear (the one exit); then 15 := 0. BREAK: one command 0.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { portTrace, pollCheck } from '../../tools/machine.mjs';
import { kit, watch5, bankSym, patchBank } from '../lib/p13d.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const cases = [
    ['mode 2 narrow', ['MODE 2', 'CLS', 'FILL 300,250'], [44, 0, 191, 0], 2],
    ['mode 1 narrow', ['MODE 1', 'CLS', 'FILL 10,20'], [10, 0, 20, 0], 2],
    ['mode 2 INK 200', ['MODE 2', 'CLS', 'INK 200', 'FILL 10,20'], [10, 0, 20, 0], 0],
    ['mode 3', ['MODE 3', 'CLS', 'FILL 10,20'], [10, 0, 20, 0], 32],
    ['mode 5 off screen', ['MODE 5', 'CLS', 'FILL 600, 0 - 3'], [255, 1, 0, 0], 32],
    ['mode 6', ['MODE 6', 'CLS', 'FILL 500,380'], [244, 1, 124, 1], 32],
  ];
  const one = (lines, { patch, breakAt } = {}) => {
    const k = kit(ctx, { patch }); let polls = 0;
    if (breakAt) watch5(k.m, [bankSym(ctx, 5, 'B5_FILL.busy')], () => { if (++polls === breakAt) k.m.memory.ram[k.S('VM_HALTED')] = 1; });
    const tr = portTrace(k.m); k.run(lines); tr.stop(); return tr.ev;
  };
  const check = (tag, ev, seed, value, stops) => {
    const out = [], at = ev.findIndex((e) => e.w && e.sel === 0x52 && e.v === 12);
    if (at < 0) return [`${tag}: command 12 was not sent`];
    const before = ev.slice(0, at).filter((e) => e.w).slice(-7).map((e) => [e.sel, e.v]);
    const want = [[0x50, 0], ...seed.map((v) => [0x51, v]), [0x50, 15], [0x51, value]];
    if (JSON.stringify(before) !== JSON.stringify(want)) out.push(`${tag}: before command 12 ${JSON.stringify(before)}, want ${JSON.stringify(want)}`);
    let i = at + 1, stop = 0, busyReads = 0;
    for (; i < ev.length; i++) {
      const e = ev[i];
      if (!e.w) { if (e.sel === 0x52) { busyReads++; if (!(e.v & 0x80)) break; } continue; }
      if (e.sel !== 0x52 || e.v !== 0) out.push(`${tag}: write $${e.sel.toString(16)} <- ${e.v} while the FILL runs`); else stop++;
    }
    if (i === ev.length) out.push(`${tag}: no status read with bit 7 clear`);
    if (stop !== stops) out.push(`${tag}: ${stop} stop commands, want ${stops}`);
    const after = ev.slice(i + 1).filter((e) => e.w).slice(0, 2).map((e) => [e.sel, e.v]);
    if (JSON.stringify(after) !== JSON.stringify([[0x50, 15], [0x51, 0]])) out.push(`${tag}: after the FILL ${JSON.stringify(after)}, want parameter 15 := 0`);
    const pc = pollCheck(ev.slice(0, at + 1)); if (pc.bad.length) out.push(`${tag}: ${pc.bad[0]}`);
    return out;
  };
  for (const [tag, lines, seed, value] of cases) bad.push(...check(tag, one(lines), seed, value, 0));
  bad.push(...check('BREAK at the 3rd poll', one(['MODE 2', 'CLS', 'FILL 5,5'], { breakAt: 3 }), [5, 0, 5, 0], 2, 1));
  // mutants: the wait left out (ld a,(VM_HALTED) path never taken: the loop's jr nc made a jr) and the rule value changed
  if (!check('m', one(['MODE 2', 'CLS', 'FILL 5,5'], { patch: patchBank(5, 'B5_FILL.busy', 8, [0x07, 0x30, null], [null, 0x18, null]) }), [5, 0, 5, 0], 2, 0).length) bad.push('the mutant that does not wait passes');
  if (!check('m', one(['MODE 2', 'CLS', 'FILL 5,5'], { patch: patchBank(5, 'B5_FILL', 96, [0x3E, 0x02, 0x18, null], [null, 0x00]) }), [5, 0, 5, 0], 2, 0).length) bad.push('the mutant without the colour rule passes');
  notes.push(`${cases.length} fills (modes 1, 2, 3, 5, 6; off-screen seeds) and one BREAK: parameters, command 12, only $52 until bit 7 clear, then 15 := 0; both mutants seen`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p13d-fill-ports');
