// P3.3 t2:p33-break: BREAK during a PRINT loop in mode 6 (the wide path scrolling through the nested far call) stops the run with the chip and the cells still in step: $41 = 6 = TXT_MODE, 64x48, $45 = 0, $4A = 1
// (R6: CHIP_ERR_RESET), the wide path's text on screen; the next key brings the editor back in mode 4 (P4.7a) with its cells reset. BREAK is only seen after the return of the statement (the mode write is the only chip
// change in the switch and the cells follow it at once, in step).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipWide, chipState, chipReg, peek, typeKeys, runUntil, runFrames, pressKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const cell = (n) => peek(m, S(n), 1)[0];
  for (const l of ['MODE 6', 'FOR i = 1 TO 100000', 'PRINT "ABCDEFGHIJKLMNOPQRSTUVWXYZ01234";: PRINT "ABCDEFGHIJKLMNOPQRSTUVWXYZ01234";: PRINT "ab"', 'NEXT i']) type(l);
  typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 }); runFrames(m, 40);
  const before = chipState(m).seen.letters;
  if (chipState(m).mode !== 6) bad.push(`the loop is not in mode 6 before BREAK (${chipState(m).mode})`);
  pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
  const r = runUntil(m, [iok], { maxInstr: 300_000_000 }); pressKeys(m, [[0, 0], [7, 0]], false);
  if (r.status !== 'HIT') bad.push('the run did not stop at BREAK');
  // P4.7b follow-up (owner, 2026-12-13): the BREAK message waits for a fresh key (before, the BREAK press itself dismissed it at once)
  typeKeys(m, SY, [32]); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('no editor key wait after the BREAK message');
  // BREAK ends the run and the editor loop resets the display: the chip and the cells must be back in step in mode 4 (R6)
  const s = chipState(m);
  if (s.mode !== 4 || chipReg(m, 0x41) !== 4 || cell('TXT_MODE') !== 4 || cell('TXT_COLS') !== 64 || cell('TXT_ROWS') !== 24 || cell('TXT_X') !== 0) bad.push(`after BREAK: $41 ${s.mode}, TXT_MODE ${cell('TXT_MODE')}, cols ${cell('TXT_COLS')}, rows ${cell('TXT_ROWS')}, X ${cell('TXT_X')}`);
  if (s.link !== LINK_NORMAL || s.regset !== 1) bad.push(`after BREAK: $45 ${s.link}, $4A ${s.regset}`);
  // P4.7a: the next program's screen is mode 2 again, every record the default attribute
  type(':PRINT "x"');
  if (chipState(m).mode !== 2 || K.attrsOff(0x38)) bad.push(`the program after BREAK: mode ${chipState(m).mode}, records ${chipState(m).mode === 2 ? K.attrsOff(0x38) : '?'}`);
  notes.push(`BREAK in a mode-6 print loop (mode 6 seen before, ${s.seen.letters - before} letters): the editor returns with $41 = TXT_MODE = 4, 64x24, $45 = 0, $4A = 1`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-break');
