// FONT t2:font-load (docs/parts/font.md 7, font_review.md): a typed LOAD ... CODE then FONT, typed and in a program (LOAD ... CODE itself is typed only); FONT takes a copy, so later writes at the address change nothing until FONT again.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { stockPoke, typeKeys, peek } from '../../tools/machine.mjs';

// a font with its own pattern for every code 32-127
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx), m = k.m, R = k.S('RAM_FONT');
  const typed = (line) => { typeKeys(m, k.SY, [...Buffer.from(line, 'latin1'), 13], { maxInstr: 600_000_000 }); k.F.wait(); const c = k.cell(0, 0).bytes; k.F.dismiss(); return c; };
  const zero = () => stockPoke(m, 30000, new Uint8Array(768));
  stockPoke(m, 30000, FONT); is('SAVE CODE', k.F.cmd('SAVE "c:F" CODE 30000,768'), 'SAVED'); zero();
  is('LOAD CODE', k.F.cmd('LOAD "c:F" CODE 30000'), 'LOADED');
  is('typed: LOAD, FONT, PRINT', typed(':FONT 30000 : PRINT "A"'), glyph(65));
  zero();
  is('a write at the address changes nothing', [typed(':PRINT "A"'), Array.from(peek(m, R, 768))], [glyph(65), [...FONT]]);
  is('until FONT again', typed(':FONT 30000 : PRINT "A"'), new Array(8).fill(0));
  {
    // LOAD ... CODE is a typed command only: a program uses the bytes loaded before RUN (in a program the LOAD is error 24)
    stockPoke(m, 30000, FONT);
    const r = k.run(['FONT 30000', 'PRINT "A"']);
    is('FONT in a program, the bytes loaded before RUN', [r.ce, r.ve, k.cell(0, 0).bytes], [0, 0, glyph(65)]);
    k.done();
    const e = k.exec(['LOAD "c:F" CODE 30000']);
    is('LOAD ... CODE in a program', e.ce, 24);
  }
  return result('typed LOAD CODE, then FONT typed and stored; the copy stays until FONT again');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-load');
