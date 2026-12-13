// P4.4 T2 t2:p44-float-literal: literals that need the calculator, typed as immediate statements: each goes from the compiler (bank 3) through the gate to NUM_PARSE_GUARD (bank H) and back; the
// value printed is right, and an out-of-range literal gives compile error 64 by the guard's carry. After each line the gate is at rest ($32 stock, GATE_SHOWN $FF).
import { pathToFileURL } from 'node:url';
import { runUntil, typeKeys, peek, doorCounts, chipPicture } from '../../tools/machine.mjs';
import { leapScreen, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' });
  const glyphs = new Map(Object.entries(JSON.parse(Buffer.from(ctx.file(glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key))).toString('utf8'))));
  const iok = S('IO_READ_KEY'), go = () => { if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  // step through one line, counting entries into NUM_PARSE_GUARD while bank H is shown
  const guard = S('NUM_PARSE_GUARD'), SHOWN = S('GATE_SHOWN');
  const type = (s) => {
    let calls = 0, n = 0;
    const codes = [...Buffer.from(s, 'latin1'), 13];
    typeKeys(m, SY, codes.slice(0, -1), { maxInstr: 300_000_000 }); go();
    typeKeys(m, SY, [13], { maxInstr: 300_000_000 });
    while (m.cpu.state.pc !== iok) { if (m.cpu.state.pc === guard && doorCounts(m).command === null) calls++; m.stepInstruction(); if (++n > 20_000_000) throw new Error(`no key wait after ${s}`); }
    if (doorCounts(m).command !== null || peek(m, SHOWN, 1)[0] !== 0xFF) bad.push(`${s}: the gate is not at rest (GATE_SHOWN ${peek(m, SHOWN, 1)[0]})`);
    return { calls, err: peek(m, S('COMPILE_ERROR_CODE'), 1)[0], rows: m.added.video.mode === 4 ? [] : leapScreen(glyphs, chipPicture(m)) };   /* P4.7a: a compile error stays on the editor's 64 columns; rows are read from the program's screen */
  };
  const OK = [[':PRINT 0.5', '0.5000'], [':PRINT 100000', '100000.0000'], [':PRINT 1' + '0'.repeat(30), '1000000000585218866088400388096']];
  for (const [line, want] of OK) {
    const r = type(line), text = r.rows.join('');
    if (r.calls !== 1) bad.push(`${line}: NUM_PARSE_GUARD entered ${r.calls} times, want 1`);
    if (r.err !== 0) bad.push(`${line}: compile error ${r.err}`);
    if (!text.includes(want)) bad.push(`${line}: the screen has no ${want.slice(0, 12)}: ${r.rows.filter((x) => x.trim()).join('|').slice(0, 80)}`);
    typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go();   // dismiss the message
  }
  const r = type(':PRINT 1' + '0'.repeat(45));
  if (r.calls !== 1 || r.err !== 64) bad.push(`out of range: entered ${r.calls}, error ${r.err}, want 1 and 64`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : '0.5, 100000, 1e30 (31 digits; its float value) print through one guard call each; 46 digits give compile error 64; the gate is at rest after each line' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44-float-literal');
