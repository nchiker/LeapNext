// P4.7b t2:p47b-keys (docs/parts/P4.7b.md 2): what the new keys do, by real native and matrix presses through the interrupt: F1/F2 on empty and non-empty lines, F3/F4 text (and at a full line), F5, Shift+left/right on a 127-character line,
// Shift+Backspace in the middle, at the end and on an empty line, and [ ] \ by the new keys and by SYMBOL SHIFT+Y/U/D, on screen and in the stored line. (The code each key latches: t2:p32-key-equiv.)
import { pathToFileURL } from 'node:url';
import { fileKit, chipWide, typeKeys, runUntil, runInterrupts, pressKeys, nativeKey, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const CS = [0, 0], SS = [7, 1];
export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const session = () => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 200_000_000 }); F.wait(); };
    const text = (s) => keys([...Buffer.from(s, 'latin1')]);
    // one real press: held for 3 frame interrupts (debounce 2, repeat from 35)
    const press = ({ native = [], matrix = [] }) => {
      pressKeys(m, matrix, true); native.forEach((n) => nativeKey(m, n, true));
      runInterrupts(m, 3);
      pressKeys(m, matrix, false); native.forEach((n) => nativeKey(m, n, false));
      runInterrupts(m, 3); F.wait();
    };
    const cursor = () => { const w = chipWide(m), at = []; for (let r = 0; r < 23; r++) for (let c = 0; c < 64; c++) if (w.cell(r, c).flags & 8) at.push(`${r},${c}`); return at.join(' '); };
    const buf = () => { const b = Buffer.from(peek(m, SY.get('EDIT_LINE_BUF'), 128)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    const prog = () => Buffer.from(F.prog()).toString('latin1');
    return { m, F, keys, text, press, cursor, buf, prog, rows: () => F.rows() };
  };
  const shift = (n) => ({ native: [n], matrix: [CS] });
  const rec = (t) => `${String.fromCharCode(t.length + 1)}\0${t}\r`;

  // F3, F4, F5
  let e = session();
  e.press({ native: [6] }); want('F3: text', e.buf(), 'SAVE '); want('F3: row', e.rows()[0], 'SAVE'); want('F3: cursor', e.cursor(), '0,5');
  e.press({ native: [7] }); want('F4 after F3', e.buf(), 'SAVE LOAD '); want('F4: cursor', e.cursor(), '0,10');
  e.press({ native: [8] }); want('F5: text', e.buf(), ''); want('F5: row', e.rows()[0], ''); want('F5: cursor', e.cursor(), '0,0');
  e.text('ab'); e.keys([SY.get('KEY_CURSOR_LEFT')]); e.press({ native: [7] }); want('F4 at the cursor', e.buf(), 'aLOAD b'); want('F4 at the cursor: cursor', e.cursor(), '0,6');
  e.press({ native: [8] }); e.text('q'.repeat(125)); e.press({ native: [6] }); want('F3 at 125 characters stops at a full line', e.buf(), `${'q'.repeat(125)}SA`);

  // HOME / END on a 127-character line
  e = session(); e.text('a'.repeat(64) + 'b'.repeat(63)); want('127: cursor', e.cursor(), '1,63');
  e.press(shift(0)); want('Shift+LEFT', e.cursor(), '0,0');
  e.press(shift(0)); want('Shift+LEFT again', e.cursor(), '0,0');
  e.press(shift(1)); want('Shift+RIGHT', e.cursor(), '1,63'); want('127: text unchanged', e.buf(), 'a'.repeat(64) + 'b'.repeat(63));
  e.press(shift(0)); e.press({ native: [1] }); want('a plain RIGHT still moves one', e.cursor(), '0,1');

  // delete under the cursor
  e = session(); e.text('abcdef'); e.press(shift(0)); e.press({ native: [1] }); e.press({ native: [1] });
  e.press(shift(10)); want('Shift+DELETE in the middle', e.buf(), 'abdef'); want('Shift+DELETE: cursor stays', e.cursor(), '0,2'); want('Shift+DELETE: row', e.rows()[0], 'abdef');
  e.press(shift(1)); e.press(shift(10)); want('Shift+DELETE at the end', e.buf(), 'abdef'); want('Shift+DELETE at the end: cursor', e.cursor(), '0,5');
  e.press({ native: [10] }); want('a plain DELETE is still backspace', e.buf(), 'abde');
  e = session(); e.F.type('x = 1'); e.press(shift(10)); want('Shift+DELETE on the empty append line deletes no line', e.prog(), rec('x = 1'));
  e.press({ native: [2] }); e.press({ native: [8] }); e.press(shift(10)); want('Shift+DELETE on an emptied stored line deletes no line', e.prog(), rec('x = 1'));

  // F1, F2
  e = session(); e.F.type('PRINT "hi"'); e.text('zz');
  e.press({ native: [4] }); want('F1 on a non-empty line: ignored', e.buf(), 'zz'); e.press({ native: [5] }); want('F2 on a non-empty line: ignored', e.buf(), 'zz');
  want('F1/F2 ignored: still the editor', e.m.added.video.mode, 4);
  e.press({ native: [8] });
  e.press({ native: [4] }); want('F1 on an empty line: the program ran', e.rows()[0], 'hi'); want('F1: in the program screen', e.m.added.video.mode, 2);
  e.keys([32]); want('F1: back in the editor', e.m.added.video.mode, 4); want('F1: no line stored', e.prog(), rec('PRINT "hi"'));
  e.press({ native: [5] }); want('F2 on an empty line: the listing', e.rows()[0], 'PRINT "hi"'); want('F2: no status row (LIST)', (e.rows()[23] ?? '').startsWith('LINE '), false);
  e.keys([32]); want('F2: no line stored', e.prog(), rec('PRINT "hi"')); want('F2: the editor again', e.buf(), '');
  e.press(shift(4)); want('Shift+F1 (P4.7d: go to definition) with no word: nothing runs', e.m.added.video.mode, 4); want('Shift+F1: the buffer stays empty', e.buf(), '');

  // [ ] \ : SYMBOL SHIFT+Y, U, D, the new keys, the new keys with Shift
  e = session();
  e.press({ matrix: [SS, [5, 4]] }); e.press({ matrix: [SS, [5, 3]] }); e.press({ matrix: [SS, [1, 2]] });
  want('SYMBOL SHIFT+Y, U, D', e.buf(), '[]\\');
  for (const n of [20, 21, 22]) e.press({ native: [n] });
  for (const n of [20, 21, 22]) e.press(shift(n));
  const all = '[]\\[]\\[]\\';
  want('[ ] \\ typed three ways', e.buf(), all); want('[ ] \\ on screen', e.rows()[0], all);
  e.keys([13]); want('[ ] \\ in the stored line', e.prog(), rec(all)); want('[ ] \\ on the listed row', e.rows()[0], all);
  notes.push('F1-F5, Shift+LEFT/RIGHT on 127 characters, Shift+DELETE (middle, end, empty line), [ ] \\ by SYMBOL SHIFT+Y/U/D and by the new keys, all by real presses');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-keys');
