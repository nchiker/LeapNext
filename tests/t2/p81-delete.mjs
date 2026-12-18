// P8.1 t2:p81-delete: DELETE removes a file on c: and on m:; a missing file is error 22, a bad name 23 (a quote or a zero byte inside the string too), a name over 40 characters 23, a read-only disk 25, a missing disk 21.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { partPut } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ files: { 'A.BAS': Uint8Array.from([1]), 'B.TXT': Uint8Array.from([2]), 'KEEP': Uint8Array.from([3]) } });
  const k = kit(ctx, { disk: d });
  const go = (line) => { k.program([line]); k.run(); return k.err(); };
  if (go('DELETE "a.bas"') !== 0 || d.get('A.BAS')) bad.push('DELETE "a.bas" (lower case) did not remove A.BAS');
  if (go('DELETE "c:B.TXT"') !== 0 || d.get('B.TXT')) bad.push('DELETE "c:B.TXT" did not remove B.TXT');
  if (go('N$ = "KEEP" : DELETE N$') !== 0 || d.get('KEEP')) bad.push('DELETE of a string variable did not remove KEEP');
  notes.push('c: by name, with prefix, by variable');
  if (go('DELETE "NONE.BAS"') !== 22) bad.push(`missing file: ${k.err()}`);
  for (const [s, e] of [['DELETE "A B"', 23], ['DELETE "w:X"', 23], ['DELETE ""', 23], ['DELETE "ABCDEFGHIJ.TXT"', 23], ['DELETE "' + 'X'.repeat(41) + '"', 23], ['DELETE "A" + CHR$(34) + "B"', 23], ['DELETE "A" + CHR$(0) + "B"', 23]]) {
    const got = go(s); if (got !== e) bad.push(`${s.slice(0, 30)}: error ${got}, want ${e}`);
  }
  notes.push('missing file 22; bad names 23 (space, w:, empty, over 8.3, over 40, a quote, a zero byte)');
  d.setReadOnly(true); d.put('R.TXT', Uint8Array.from([9]));
  if (go('DELETE "R.TXT"') !== 25) bad.push(`read-only: ${k.err()}`);
  d.setReadOnly(false); d.setMedia(false);
  if (go('DELETE "R.TXT"') !== 21) bad.push(`no media: ${k.err()}`);
  d.setMedia(true);
  notes.push('read-only 25, no media 21');
  // m:
  k.ram(64); partPut(k.m, 1, 'M1.TXT', Uint8Array.from([1, 2, 3]));
  if (go('DELETE "m:M1.TXT"') !== 0) bad.push(`DELETE on m: gave ${k.err()}`);
  if (go('FILES "m:"') !== 0 || k.text().filter((r) => /M1\.TXT/.test(r)).length) bad.push('M1.TXT still on m:');
  if (go('DELETE "m:M1.TXT"') !== 22) bad.push(`second DELETE on m: gave ${k.err()}`);
  notes.push('m: removes and then reports 22');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-delete');
