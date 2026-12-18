// P8.3 t2:p83-log (docs/parts/P8.1.md 9): a text log. FPRINT writes the string and a CR; FLINE$ reads lines ended by CR, LF or CRLF (a CR then a byte that is not LF keeps the byte),
// a line of 255 characters whole and one of 300 cut at 255; FEOF is 0 until the last line is read and 1 after; a file of the empty lines; reading past the end gives "".
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, rowsOf } from '../lib/p81.mjs';

const bytes = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
const eq = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);

export default async function run(ctx) {
  const bad = [], notes = [];
  const long255 = 'ab'.repeat(127) + 'c', long300 = 'x'.repeat(300);
  const d = diskHost({ files: {
    'LF.TXT': bytes('one\ntwo\nthree\n'), 'CRLF.TXT': bytes('one\r\ntwo\r\nthree\r\n'), 'CR.TXT': bytes('one\rtwo\rthree\r'), 'MIX.TXT': bytes('a\r\nb\rc\nd'),
    'L255.TXT': bytes(long255 + '\r'), 'L300.TXT': bytes(long300 + '\r'), 'EMPTY.TXT': bytes('\r\r\r'),
  } });
  const k = kit(ctx, { disk: d });
  // writing
  k.program(['h = OPEN("W.TXT", "w")', 'FPRINT h, "ONE"', 'FPRINT h, ""', 'FPRINT h, "THREE 3"', 'CLOSE h', 'PRINT "done"']);
  k.run();
  if (k.err() !== 0 || !eq(d.get('W.TXT'), bytes('ONE\r\rTHREE 3\r'))) bad.push(`write: error ${k.err()}, file ${d.get('W.TXT') && Buffer.from(d.get('W.TXT')).toString('latin1').replace(/\r/g, '|')}`);
  if (k.user() !== 0) bad.push(`after CLOSE FS_USER = ${k.user()}`);
  // appending
  k.program(['h = OPEN("W.TXT", "a")', 'FPRINT h, "FOUR"', 'CLOSE h']);
  k.run();
  if (k.err() !== 0 || !eq(d.get('W.TXT'), bytes('ONE\r\rTHREE 3\rFOUR\r'))) bad.push(`append: error ${k.err()}`);
  notes.push('FPRINT writes text and CR, "a" appends');
  const rd = (name, n) => {
    k.program([`h = OPEN("${name}", "r")`, `FOR i = 1 TO ${n}`, 'a$ = FLINE$(h)', 'PRINT FEOF(h); LEN(a$); a$', 'NEXT i', 'CLOSE h']);
    k.run();
    return rowsOf(k);
  };
  for (const [name, want] of [['LF.TXT', ['03one', '03two', '15three']], ['CRLF.TXT', ['03one', '03two', '15three']], ['CR.TXT', ['03one', '03two', '15three']], ['MIX.TXT', ['01a', '01b', '01c', '11d']]]) {
    const got = rd(name, want.length).map((r) => r.replace(/\s+/g, ''));
    if (k.err() !== 0 || got.join() !== want.join()) bad.push(`${name}: error ${k.err()}, rows ${got.join('|')} want ${want.join('|')}`);
  }
  notes.push('LF, CRLF, CR and a mix of the three: lines and FEOF');
  const rd2 = (name, n) => {
    k.program([`h = OPEN("${name}", "r")`, `FOR i = 1 TO ${n}`, 'a$ = FLINE$(h)', 'PRINT FEOF(h); " "; LEN(a$); " "; RIGHT$(a$, 1)', 'NEXT i', 'CLOSE h']);
    k.run();
    return rowsOf(k).map((r) => r.trim());
  };
  const g = rd2('L255.TXT', 2);
  if (k.err() !== 0 || g.join('|') !== '1 255 c|1 0') bad.push(`255 characters: error ${k.err()}, ${g.join('|')}`);
  const g3 = rd2('L300.TXT', 3);
  if (k.err() !== 0 || g3.join('|') !== '0 255 x|1 45 x|1 0') bad.push(`300 characters: error ${k.err()}, ${g3.join('|')}`);
  const e = rd2('EMPTY.TXT', 4);
  if (k.err() !== 0 || e.join('|') !== '0 0|0 0|1 0|1 0') bad.push(`empty lines: error ${k.err()}, ${e.join('|')}`);
  notes.push('255 characters whole, 300 cut at 255 (then 45), empty lines, and "" past the end');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p83-log');
