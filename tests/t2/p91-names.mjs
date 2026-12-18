// P9.1 t2:p91-names: the name path. The longest string is 255 characters, so a w: name of 253 characters passes (OPEN: the text stays at LN_CHUNK_BUF, nothing is copied to LN_DETOK_BUF, so the mode, COPY's
// destination and FW_TMP are intact: OPEN "r" still reads, and a following COPY of a 253-character source to a c: name makes that file); W: in capitals works; a zero or a quote byte in the name is 23; "w:" and
// nothing is 23; "wx:y" is 23; n:3 (P9.2) is a name, and a host with no link answers 50 ("this host does not link"); a 41-character c: name is still 23 (the 40-character rule of the other names); DELETE, FILES and SAVE/LOAD ... PICTURE on w: are 23; typed LOAD ... CODE and ... ARRAY on w: are 23;
// typed SAVE "w:..." is 25 and VERIFY reads the page (as a program, FS_VOLN 2).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, createPretendWeb, rowsOf, latin, str } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const addr = 'h.test/' + 'q'.repeat(246);
  const d = diskHost({ files: { 'KEEP.TXT': latin('keep\r') } });
  const k = kit(ctx, { disk: d, net: createPretendWeb({ [addr]: 'one\ntwo\n', 'h.test/x': 'PRINT 1\n' }) });
  const e1 = (lines) => { k.program(lines); k.run(); return k.err(); };
  const longStr = ['a$ = "w:h.test/"', 'FOR i = 1 TO 246', 'a$ = a$ + "q"', 'NEXT i'];
  let e = e1([...longStr, 'PRINT LEN(a$)', 'h = OPEN(a$, "r")', 'PRINT FLINE$(h); FLINE$(h)', 'CLOSE h']);
  if (e !== 0 || !rowsOf(k).some((r) => r.replace(/\s+/g, '') === 'onetwo')) bad.push(`253-character address: error ${e} ${rowsOf(k).join('|')}`);
  if (!rowsOf(k).some((r) => r.trim() === '255')) bad.push(`the string is not 255 characters: ${rowsOf(k).join('|')}`);
  e = e1([...longStr, 'COPY a$ TO "c:LONG.TXT"', 'h = OPEN("c:KEEP.TXT", "r")', 'PRINT FLINE$(h)', 'CLOSE h']);
  if (e !== 0 || str(d.get('LONG.TXT')) !== 'one\ntwo\n' || !rowsOf(k).some((r) => r.trim() === 'keep')) bad.push(`COPY of a long source: error ${e}, LONG.TXT ${str(d.get('LONG.TXT'))}`);
  notes.push('a 255-character string ("w:" and 253): OPEN reads it, COPY copies it; the mode and the destination are intact');
  e = e1(['h = OPEN("W:h.test/x", "R")', 'PRINT FLINE$(h)', 'CLOSE h']);
  if (e !== 0 || !rowsOf(k).some((r) => r.trim() === 'PRINT 1')) bad.push(`capitals: error ${e}`);
  const names = [['a zero byte', 'OPEN("w:h.test/x" + CHR$(0) + "y", "r")', 23], ['a quote byte', 'OPEN("w:h.test/x" + CHR$(34), "r")', 23], ['w: alone', 'OPEN("w:", "r")', 23], ['wx:y', 'OPEN("wx:y", "r")', 23],
    ['n:3 (P9.2: a name now; this host has no link: 50)', 'OPEN("n:3", "r")', 50], ['n:3 mode w', 'OPEN("n:3", "w")', 50], ['a 41-character c: name', 'OPEN("c:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "r")', 23], ['a 12-character c: name that does not exist', 'OPEN("c:ABCDEFGH.TXT", "r")', 22]];
  for (const [what, call, want] of names) {
    const x = e1([`h = ${call}`]);
    if (x !== want) bad.push(`${what}: error ${x}, want ${want}`);
  }
  notes.push('a zero byte, a quote, "w:", "wx:y", a 41-character c: name: 23; n:3 on a host without a link: 50');
  for (const [what, line] of [['DELETE', 'DELETE "w:h.test/x"'], ['FILES', 'FILES "w:"'], ['SAVE PICTURE', 'SAVE "w:h.test/x" PICTURE'], ['LOAD PICTURE', 'LOAD "w:h.test/x" PICTURE'], ['DELETE (zero)', 'DELETE "w:" + CHR$(0)']]) {
    const x = e1([line]);
    if (x !== 23) bad.push(`${what} on w:: error ${x}`);
  }
  if (str(d.get('KEEP.TXT')) !== 'keep\r') bad.push('DELETE "w:" touched a c: file');
  notes.push('DELETE, FILES, SAVE/LOAD PICTURE on w: are 23 (no c: file was touched)');
  // typed words
  k.program(['PRINT 4']); k.run(); k.key([32]); k.wait();
  const typed = (s) => { k.type(s); const t = k.text().join('|'); k.key([32]); k.wait(); return t; };
  for (const [s, want] of [['LOAD "w:h.test/x" CODE', 'RUNTIME ERROR 23'], ['LOAD "w:h.test/x" ARRAY a', 'RUNTIME ERROR 23'], ['SAVE "w:h.test/x"', 'RUNTIME ERROR 25'], ['LOAD "n:3"', 'RUNTIME ERROR 50'], ['LOAD "w:h.test/none"', 'RUNTIME ERROR 42']]) {
    const t = typed(s);
    if (!t.includes(want)) bad.push(`typed ${s}: ${t}`);
  }
  const v = typed('VERIFY "w:h.test/x"');
  if (!v.includes('VERIFY FAILED')) bad.push(`typed VERIFY of a page that differs: ${v}`);
  notes.push('typed LOAD CODE/ARRAY 23, SAVE 25, n:3 on a host without a link 50, 404 42; VERIFY reads the page (it differs: VERIFY FAILED)');
  if (k.user() !== 0 || k.own() !== 0 || k.netu() !== 0) bad.push(`cells at the end: FS_USER ${k.user()} FS_OWN ${k.own()} FS_NETU ${k.netu()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-names');
