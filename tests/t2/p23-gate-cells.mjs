// P2.3 (P2.2 code review L5): the gate's RAM cells after real far calls. From P2.3 every compile and every LIST makes far calls to bank 2; after each of them (and at boot) GATE_JP must still be
// $C3 and GATE_SHOWN $FF, and the hardware must show no command bank over slot 1 (register $32 stock). Typed on a fresh full machine: boot; `PRINT 5` + RUN (a compile); LIST (the highlighter
// and the listing); an immediate statement; a program that stops at NOT YET. Also records (L4) which register `$27` selects after a compile: it is `$32`, the gate's last write (P4.5's guard).
import { pathToFileURL } from 'node:url';
import { typeKeys, runUntil, peek, doorCounts, slotState } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = ctx.syms('build-exrom', 'build-home'), iok = S.get('IO_READ_KEY'), JP = S.get('GATE_JP'), SHOWN = S.get('GATE_SHOWN'), problems = [], notes = [];
  const m = ctx.machine('full', { images: 'build' });
  const type = (s) => { typeKeys(m, S, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const check = (when) => {
    const jp = peek(m, JP, 3), shown = peek(m, SHOWN, 1)[0], cmd = doorCounts(m).command;
    if (jp[0] !== 0xC3) problems.push(`${when}: GATE_JP is $${jp[0].toString(16)}, not $C3`);
    if (shown !== 0xFF) problems.push(`${when}: GATE_SHOWN is $${shown.toString(16)}, not $FF`);
    if (cmd !== null) problems.push(`${when}: the hardware shows command bank ${cmd} over slot 1`);
    return slotState(m).selected;
  };
  if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  notes.push(`boot: register ${check('boot')} selected`);
  type('PRINT 5'); type('RUN'); notes.push(`after RUN: register ${check('after a compile')} selected`);
  type('LIST'); check('after LIST');
  typeKeys(m, S, [32], { maxInstr: 200_000_000 }); runUntil(m, [iok], { maxInstr: 200_000_000 });
  type(':PRINT 7*6'); check('after an immediate statement');
  typeKeys(m, S, [32], { maxInstr: 200_000_000 }); runUntil(m, [iok], { maxInstr: 200_000_000 });
  type('NEW'); type('CIRCLE 1,2,3'); type('RUN'); check('after NOT YET');
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `GATE_JP $C3, GATE_SHOWN $FF and no command bank shown at boot and after a compile, LIST, an immediate statement and a NOT YET (${notes.join('; ')})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-gate-cells');
