// P3.1 t4:p31-break (finding 8): BREAK during a scrolling PRINT loop stops the run with the chip left in its normal state ($45 = 0, $4A = 1, mode 2), the stock attribute shadow equal to the records (I1);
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
  pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
  const r = runUntil(m, [iok], { maxInstr: 200_000_000 }); pressKeys(m, [[0, 0], [7, 0]], false);
  if (r.status !== 'HIT') bad.push('the run did not stop at BREAK');
  const s = chipState(m); if (s.link !== LINK_NORMAL || s.regset !== 1 || s.mode !== 2) bad.push(`after BREAK: link ${s.link}, regset ${s.regset}, mode ${s.mode}`);
  if (K.i1()) bad.push(`after BREAK: I1 fails for ${K.i1()} cells`);
  // an error in the engine's busy time: a scroll command is in flight when CHIP_ERR_RESET runs (as VM_ERR_COMMON would call it), with $4A poked to 0 in between
  K.call('GFX_SCROLL_OUTPUT_UP'); chipPort(m, 0x4A, 0); K.call('CHIP_ERR_RESET');
  const e = chipState(m); if (e.regset !== 1 || e.link !== LINK_NORMAL) bad.push(`after an error in the engine's busy time: regset ${e.regset}, link ${e.link}`);
  notes.push(`BREAK during a scrolling PRINT loop (${s.seen.letters - before} letters drawn since the scroll was seen): stops at the key wait with $45 = 0, $4A = 1, mode 2, I1 holds; an error after a scroll command leaves $4A = 1`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p31-break');
