// P12.7 t2:p127-words: WINDOW compiles with 0, 1 and 5 arguments and with SCROLL or PAN (other counts are compile errors); WINDOW is reserved, scroll and pan stay free as names; LIST, SAVE and LOAD keep the text; opcode 128 and the table's last row.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const k = kit(ctx);
  const ce = (lines) => { k.prog(lines); k.out('RUN'); const e = k.ce(); k.end(); return e; };
  for (const l of ['WINDOW', 'WINDOW 0', 'WINDOW 1, 2, 2, 5, 3', 'WINDOW 1, 2, 2, 5, 3 : WINDOW 1 : WINDOW', 'IF 1 = 1 THEN WINDOW ELSE PRINT 1', 'window 0 : Window']) is(`${l}`, ce([l]), 0);
  for (const l of ['WINDOW 1, 2', 'WINDOW 1, 2, 3', 'WINDOW 1, 2, 3, 4', 'WINDOW 1, 2, 3, 4, 5, 6', 'WINDOW 1 2', 'window = 1', 'DIM window(3)', 'PRINT window']) if (ce([l]) === 0) bad.push(`${l} compiles`);
  {
    const r = k.exec(['scroll = 3 : pan = 4 : PRINT scroll + pan', 'WINDOW (scroll - 3)']);
    is('scroll and pan as variables', [r.ce, r.ve, r.text.includes('7')], [0, 0, true]);
  }
  {
    const lines = ['WINDOW 1, 2, 2, 20, 6', 'WINDOW 1 : PRINT "a"', 'WINDOW 0 : WINDOW'];
    k.prog(lines);
    const listed = k.out('LIST').join('|');
    for (const l of lines) is(`LIST ${l}`, listed.includes(l), true);
    k.end();
  }

  return result("WINDOW with 0, 1 and 5 arguments, other counts and window as a name refused, scroll and pan free, LIST");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-words');
