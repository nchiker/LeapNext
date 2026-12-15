// P5.4 t2:p54-strarr-width (docs/parts/P5.4.md 1.5, 8; OD-1): string arrays keep width = length byte + content, so width w holds w - 1 (2 -> 1, 16 -> 15, 254 -> 253, 255 -> 254); a longer value is cut, the neighbours stay.
// An array of width 255 saved and loaded: a host-built LNA1 file with 254 characters loads and prints; a 255-character record is BAD FILE.
import { pathToFileURL } from 'node:url';
import { session, str, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const files = { 'W.ARR': lna(3, [3], 255, [str('abc', 255), str('x'.repeat(254), 255), str('', 255)]), 'BADW.ARR': lna(3, [1], 255, [[255, ...new Array(254).fill(120)]]) };
  const s = session(ctx, { files }), { F, out, run: runP, check } = s;
  for (const [w, cap] of [[2, 1], [16, 15], [254, 253], [255, 254]]) {
    F.setProgram([`DIM s$(3, ${w})`, 's$(0) = "first"', 'a$ = ""', 'FOR i = 1 TO 255', 'a$ = a$ + "k"', 'NEXT i', 's$(1) = a$', 's$(2) = "last"', 'b$ = s$(1)', 'PRINT LEN(b$); " "; LEN(s$(0)); " "; s$(2); " "; LEN(s$(1) + "z")']);
    const rows = runP(), want = `${cap} ${Math.min(5, w - 1)} ${w === 2 ? 'l' : 'last'} ${cap + 1}`;
    if (!rows.includes(want)) bad.push(`width ${w}: ${JSON.stringify(rows.slice(-2))}, want "${want}"`);
  }
  // a wide array from a file
  if (F.cmd('LOAD "W" ARRAY w$') !== 'LOADED') bad.push('LOAD W ARRAY did not load');
  F.setProgram(['DIM w$(3, 255)', 'PRINT w$(0); " "; LEN(w$(1)); " "; LEN(w$(2))', 'w$(2) = w$(1) + "z"', 'PRINT LEN(w$(2))']);
  { const rows = runP(); if (!rows.includes('abc 254 0') || !rows.includes('254')) bad.push(`wide file: ${JSON.stringify(rows.slice(-3))}`); const why = check(); if (why.length) bad.push(`wide file: ${why[0]}`); }
  const t = F.cmd('LOAD "BADW" ARRAY b$'); if (t === 'LOADED') bad.push('a 255-character record loaded into a width-255 array');
  void out;
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'widths 2, 16, 254, 255 hold 1, 15, 253, 254 and cut longer values; a width-255 file loads at 254 characters, 255 is refused' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-strarr-width');
