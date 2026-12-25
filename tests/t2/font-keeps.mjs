// FONT t2:font-keeps (docs/parts/font.md 7, font_review.md): the font stays over a typed statement, RUN, CLEAR, MODE, a window, an error, a trapped error, BREAK and LOAD; the editor and the status row stay in the ROM font; NEW and Reset turn it off. Control: without the VM_SETX call at a run's start a typed FONT is lost at RUN.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, runFrames, diskHost } from '../lib/p127.mjs';
import { stockPoke, pressKeys, typeKeys, editorText, peek } from '../../tools/machine.mjs';
import { reset } from '../lib/p66.mjs';

// a font with its own pattern for every code 32-127
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const A = glyph(65);
  const session = (opts) => {
    const k = kit(ctx, opts), m = k.m; stockPoke(m, 30000, FONT);
    // a typed statement: the cell it printed at the top left, then the key that leaves the message
    const typed = (line) => { typeKeys(m, k.SY, [...Buffer.from(line, 'latin1'), 13], { maxInstr: 600_000_000 }); k.F.wait(); const c = k.cell(0, 0).bytes; k.F.dismiss(); return c; };
    const userA = (lines) => { const r = k.run(lines); const c = [k.cell(0, 0).bytes, r.ve]; k.done(); return c; };
    return { k, m, typed, userA, on: () => k.byte('TXT_FONT') };
  };
  const s = session(), { k, m, typed, userA, on } = s;
  is('off after boot', on(), 0);
  is('a typed FONT, then a typed PRINT', [typed(':FONT 30000 : PRINT "A"'), typed(':PRINT "A"'), on()], [A, A, 1]);
  is('RUN after a typed FONT', userA(['PRINT "A"']), [A, 0]);
  {
    typeKeys(m, k.SY, [...Buffer.from('PRINT "AAAA"', 'latin1')], { maxInstr: 600_000_000 }); k.F.wait();
    const ed = editorText(m);   // the ROM glyph matcher: text in any other font would not read back
    is('the editor row and the status row stay in the ROM font', [ed.some((r) => r.includes('PRINT "AAAA"')), ed[23].trim().length > 0], [true, true]);
    for (let i = 0; i < 12; i++) k.key(k.S('KEY_DELETE'));
  }
  is('CLEAR', userA(['CLEAR', 'PRINT "A"']), [A, 0]);
  is('MODE', userA(['MODE 6', 'MODE 2', 'PRINT "A"']), [A, 0]);
  is('a closed window in mode 2', userA(['MODE 2', 'WINDOW 1, 2, 2, 8, 3 : WINDOW 1', 'WINDOW', 'PRINT "A"']), [A, 0]);
  is('a trapped error', userA(['WHEN ERROR c', 'PRINT 1 / 0', 'ELSE', 'PRINT "A"', 'END WHEN']), [A, 0]);
  { const r = k.exec(['PRINT 1 / 0']); is('an error', [r.ve !== 0, on()], [true, 1]); is('... and the next RUN', userA(['PRINT "A"']), [A, 0]); }
  {
    k.prog(['PRINT "A"', 'again: GOTO again']);
    typeKeys(m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 }); runFrames(m, 30);
    pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 30); k.F.wait(); pressKeys(m, [[0, 0], [7, 0]], false);
    is('BREAK', [k.ve(), on(), k.cell(0, 0).bytes], [66, 1, A]);
    k.F.dismiss(); k.end();
    is('... and after it', typed(':PRINT "A"'), A);
  }
  {
    k.prog(['PRINT "A"']); typed(':SAVE "c:P"'); typed(':LOAD "c:P"');
    is('LOAD of a program', [on(), typed(':PRINT "A"')], [1, A]);
  }
  {
    k.F.type('NEW');
    is('NEW', [on(), JSON.stringify(typed(':PRINT "A"')) === JSON.stringify(A)], [0, false]);
  }
  {
    typed(':FONT 30000'); is('on again', on(), 1);
    reset(m, k.S); k.F.wait();
    is('Reset', [on(), Array.from(peek(m, k.S('RAM_FONT'), 768)).some((b) => b !== 0)], [0, false]);
  }
  {
    // control: the run's start does not set the vector
    const c = session({ patch: (banks, home, x, S) => {
      const v = S('VM_SETX'), l = S('B4_E_ED_LEAVE');
      const pat = [4, l & 255, l >> 8, 0xCD, v & 255, v >> 8];
      const at = home.findIndex((_, i) => pat.every((b, j) => home[i + j] === b));
      if (at < 0) throw new Error('mutant pattern not found');
      home.fill(0, at + 3, at + 6);
    } });
    const got = [c.typed(':FONT 30000 : PRINT "A"'), c.typed(':PRINT "A"')];
    if (JSON.stringify(got) === JSON.stringify([A, A])) bad.push('control: without the call a typed FONT is still used by the next statement');
  }
  return result('kept over typed statements, RUN, CLEAR, MODE, window, errors, BREAK, LOAD; editor in the ROM font; off after NEW and Reset; control seen');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-keeps');
