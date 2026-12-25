// P3.1 t4:p31-break (finding 8): BREAK during a scrolling PRINT loop stops the run with the chip left in its normal state ($45 = 0, $4A = 1), the program screen's records the default attribute above the status bar and the editor back in mode 4;
// and an error raised in the engine's busy time (right after a scroll command) leaves $4A = 1 (CHIP_ERR_RESET waits for the engine first).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipState, typeKeys, runUntil, runFrames, pressKeys, chipPort } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  type('FOR i = 1 TO 100000'); type('PRINT "ABCDEFGHIJKLMNOPQRSTUVWXYZ01234"'); type('NEXT i');
  typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 200_000_000 }); runFrames(m, 30);
  const mid = chipText(m).slice(15, 23).filter((r) => r.startsWith('ABCDEFGH')).length; if (mid < 5) bad.push('the PRINT loop was not scrolling before BREAK');
  const before = chipState(m).seen.letters;
  pressKeys(m, [[0, 0], [7, 0]], true);
  // P4.7b follow-up (owner, 2026-12-13): the BREAK message waits for a fresh key (before, the BREAK press itself dismissed it at once)
  if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') bad.push('the run did not stop at BREAK');
  pressKeys(m, [[0, 0], [7, 0]], false); typeKeys(m, SY, [32]);
  // P4.7a: the program's screen (mode 2) is read as the editor return starts; the editor then takes mode 4
  if (runUntil(m, [S('V2_RESET_DISPLAY')], { maxInstr: 200_000_000, home: true }).status !== 'HIT') bad.push('the editor return was not reached after BREAK');
  const shown = (i) => (i < 736 ? 0x38 : [0x10, 0x20, 0x08][i - 736 - 29] ?? 0x07);   // the print colours above, the BREAK message's status bar and swatches on row 23
  if (chipState(m).mode !== 2 || K.attrsOff(shown)) bad.push(`after BREAK: mode ${chipState(m).mode}, records ${chipState(m).mode === 2 ? K.attrsOff(shown) : '?'}`);
  if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') bad.push('no editor key wait after the BREAK message');
  const s = chipState(m); if (s.link !== LINK_NORMAL || s.regset !== 1 || s.mode !== 4) bad.push(`after BREAK: link ${s.link}, regset ${s.regset}, mode ${s.mode}`);
  // an error in the engine's busy time: a scroll command is in flight when CHIP_ERR_RESET runs (as VM_ERR_COMMON would call it), with $4A poked to 0 in between
  K.progScreen(); K.call('GFX_SCROLL_OUTPUT_UP'); chipPort(m, 0x4A, 0); K.call('CHIP_ERR_RESET');
  const e = chipState(m); if (e.regset !== 1 || e.link !== LINK_NORMAL) bad.push(`after an error in the engine's busy time: regset ${e.regset}, link ${e.link}`);
  notes.push(`BREAK during a scrolling PRINT loop (${s.seen.letters - before} letters drawn since the scroll was seen): stops with the program screen's records $38 above the status bar and returns to the editor with $45 = 0, $4A = 1, mode 4; an error after a scroll command leaves $4A = 1`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p31-break');
