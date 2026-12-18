// P8.3 t2:p83-handles (the note's p83-three, -owner and -new-flush, docs/parts/P8.1.md 9): three user handles (0, 1, 2; the lowest closed; a fourth is 27), the wrong handle numbers (27) and states (30),
// COPY with three open (27), the owner rules (an error leaves the handles open; the start of RUN, NEW, LOAD of a program and the normal end of a program close them), and H2: a user write
// still queued in a slow host when NEW comes is finished (the file holds every byte).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, rowsOf } from '../lib/p81.mjs';
import { partHandle, peek } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ files: { 'A.TXT': Uint8Array.from(Buffer.from('a\r')), 'B.TXT': Uint8Array.from(Buffer.from('b\r')), 'C.TXT': Uint8Array.from(Buffer.from('c\r')), 'S.DAT': Uint8Array.from([1, 2, 3]) } });
  const k = kit(ctx, { disk: d });
  const go = (lines) => { k.program(lines); k.run(); return k.err(); };
  // three handles and a fourth
  let e = go(['a = OPEN("A.TXT", "r")', 'b = OPEN("B.TXT", "r")', 'c = OPEN("C.TXT", "r")', 'PRINT a; b; c', 'x = OPEN("D.TXT", "w")']);
  const t = rowsOf(k).join('|');
  if (e !== 27 || k.user() !== 7) bad.push(`a fourth OPEN: error ${e}, FS_USER ${k.user()}`);
  if (!/0\s*1\s*2/.test(t) && !/012/.test(t.replace(/\s/g, ''))) bad.push(`the handle numbers: ${t}`);
  notes.push('OPEN gives 0, 1, 2; a fourth is 27 and the three stay open after the error');
  // COPY with three open (the handles are still open after the error: a typed immediate statement)
  k.key([...Buffer.from(':COPY "S.DAT" TO "T.DAT"', 'latin1'), 13]); k.wait(); k.ran = true;
  if (k.err() !== 27 || d.get('T.DAT')) bad.push(`COPY with three open: error ${k.err()}`);
  notes.push('COPY with three open is 27');
  // wrong numbers and states
  e = go(['h = OPEN("A.TXT", "r")', 'CLOSE 3']);
  if (e !== 27) bad.push(`CLOSE 3: ${e}`);
  e = go(['h = OPEN("A.TXT", "r")', 'CLOSE 0 - 1']);
  if (e !== 27) bad.push(`CLOSE -1: ${e}`);
  e = go(['h = OPEN("A.TXT", "r")', 'CLOSE h', 'CLOSE h']);
  if (e !== 30) bad.push(`CLOSE twice: ${e}`);
  e = go(['h = OPEN("A.TXT", "r")', 'FPRINT h, "x"']);
  if (e !== 30) bad.push(`FPRINT to a read handle: ${e}`);
  e = go(['h = OPEN("W.TXT", "w")', 'a$ = FLINE$(h)']);
  if (e !== 30) bad.push(`FLINE$ of a write handle: ${e}`);
  e = go(['a$ = FLINE$(1)']);
  if (e !== 30) bad.push(`FLINE$ of a closed handle: ${e}`);
  e = go(['x = FEOF(7)']);
  if (e !== 27) bad.push(`FEOF(7): ${e}`);
  e = go(['h = OPEN("A.TXT", "x")']);
  if (e !== 14) bad.push(`mode x: ${e}`);
  e = go(['h = OPEN("NONE.TXT", "r")']);
  if (e !== 22) bad.push(`missing file: ${e}`);
  notes.push('handle 3 and -1 are 27, a closed handle or the wrong direction 30, mode x 14, a missing file 22');
  // owner rules
  e = go(['h = OPEN("O.TXT", "w")', 'FPRINT h, "kept"', 'x = 1 / 0']);
  if (k.user() !== 1 || !partHandle(k.m, 0).state) bad.push(`after an error the handle stays open: FS_USER ${k.user()}`);
  e = go(['PRINT 1']);
  if (k.user() !== 0 || e !== 0) bad.push(`the start of the next RUN closes it: FS_USER ${k.user()}`);
  if (!d.get('O.TXT') || Buffer.from(d.get('O.TXT')).toString('latin1') !== 'kept\r') bad.push(`its data: ${d.get('O.TXT') && Buffer.from(d.get('O.TXT')).toString('latin1')}`);
  e = go(['h = OPEN("E.TXT", "w")', 'FPRINT h, "end"']);
  if (k.user() !== 0 || Buffer.from(d.get('E.TXT') || []).toString('latin1') !== 'end\r') bad.push(`the normal end closes: FS_USER ${k.user()}, file ${d.get('E.TXT')}`);
  go(['h = OPEN("N.TXT", "w")', 'FPRINT h, "new"', 'x = 1 / 0']);
  k.program(['PRINT 6']);                   // (NEW)
  if (k.user() !== 0 || Buffer.from(d.get('N.TXT') || []).toString('latin1') !== 'new\r') bad.push(`NEW closes: FS_USER ${k.user()}, file ${d.get('N.TXT')}`);
  d.put('P.BAS', Uint8Array.from(Buffer.from('PRINT 5\r')));
  e = go(['h = OPEN("L.TXT", "w")', 'FPRINT h, "load"', 'x = 1 / 0']);
  if (e !== 5) bad.push(`the LOAD set-up: error ${e}`);
  k.key([32]); k.wait(); k.ran = false;   // (what k.program does before its NEW: the message away, the cursor to the append line)
  { const idx = k.S('CUR_EDIT_INDEX'), cnt = k.S('SRC_LINES'), pgdn = k.S('KEY_PAGE_DOWN');
    for (let i = 0; i < 400 && peek(k.m, idx, 2).join() !== peek(k.m, cnt, 2).join(); i++) { k.key([pgdn]); k.wait(); } }
  if (k.user() !== 1) bad.push(`before LOAD: FS_USER ${k.user()}`);
  k.type('LOAD "P"');
  if (k.user() !== 0 || Buffer.from(d.get('L.TXT') || []).toString('latin1') !== 'load\r') bad.push(`LOAD of a program closes: FS_USER ${k.user()}, file ${d.get('L.TXT')}`);
  notes.push('an error leaves the handles open; the next RUN, the normal end, NEW and LOAD of a program close them with their data');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p83-handles');
