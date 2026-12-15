// P5.3 t2:p53-arr-roundtrip (docs/parts/P5.3.md 1.5, 8; review L2, M4): SAVE ... ARRAY writes the LNA1 bytes a host builds (c:), LOAD reads them back (c: and m:, numeric 1-D and 4-D, string, over 8 KiB),
// and host-built files LOAD without any SAVE.
import { pathToFileURL } from 'node:url';
import { session, int, flt, str, lna } from '../lib/p53.mjs';
import { partFormat } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const A = [int(-32768), flt(2.5), flt(-0.75), flt(90000), flt(100000)], B = Array.from({ length: 24 }, (_, i) => int(i - 12));
  const S = ['one', '', 'ninechars'].map((t) => str(t, 10)), BIG = Array.from({ length: 2000 }, (_, i) => int(i === 1999 ? 77 : i));
  const want = { 'A.ARR': lna(2, [5], 5, A), 'B.ARR': lna(2, [2, 3, 2, 2], 5, B), 'S.ARR': lna(3, [3], 10, S), 'BIG.ARR': lna(2, [2000], 5, BIG) };
  const s = session(ctx, { files: { 'H4.ARR': want['B.ARR'], 'HS.ARR': want['S.ARR'] } });
  const { F, run, d } = s;
  F.setProgram(['DIM a(5)', 'a(0) = 0 - 32767 - 1', 'a(1) = 2.5', 'a(2) = 0 - 0.75', 'a(3) = 90000', 'a(4) = 100000',
    'DIM b(2, 3, 2, 2)', 'n = 0', 'FOR i = 0 TO 1', 'FOR j = 0 TO 2', 'FOR k = 0 TO 1', 'FOR l = 0 TO 1', 'b(i, j, k, l) = n - 12', 'n = n + 1', 'NEXT l', 'NEXT k', 'NEXT j', 'NEXT i',
    'DIM s$(3, 10)', 's$(0) = "overwritten"', 's$(0) = "one"', 's$(2) = "ninechars"',
    'DIM w(2000)', 'FOR i = 0 TO 1999', 'w(i) = i', 'NEXT i', 'w(1999) = 77', 'PRINT "ran"']);
  const first = run(); if (first[0] !== 'ran') bad.push('RUN: ' + JSON.stringify(first.slice(-4)));
  for (const [file, name] of [['A', 'a'], ['B', 'b'], ['S', 's$'], ['BIG', 'w']]) {
    const msg = F.cmd(`SAVE "c:${file}" ARRAY ${name}`);
    if (msg !== 'SAVED') bad.push(`SAVE ${name}: ${msg}`);
    const got = d.get(`${file}.ARR`), w = want[`${file}.ARR`];
    if (!got || Buffer.compare(Buffer.from(got), Buffer.from(w)) !== 0) bad.push(`${file}.ARR: ${got ? got.length : 'no'} bytes, want ${w.length}${got ? `, first difference at ${Buffer.from(w).findIndex((v, i) => got[i] !== v)}` : ''}`);
  }
  partFormat(s.m, 16);                                   // m: is made by FORMAT_VOLUME, as t2:p25-stock-code does
  if (F.cmd('SAVE "m:r" ARRAY a') !== 'SAVED') bad.push('SAVE to m: failed');
  if (F.cmd('SAVE "m:big" ARRAY w') !== 'SAVED') bad.push('SAVE of the large array to m: failed');   // more than one 256-byte piece
  // LOAD into new names and the old ones; a program reads them without assigning
  for (const [line, what] of [['LOAD "m:r" ARRAY r', 'm:'], ['LOAD "c:BIG" ARRAY w', 'big'], ['LOAD "H4" ARRAY h', 'host 4-D'], ['LOAD "HS" ARRAY t$', 'host string'], ['LOAD "m:big" ARRAY v', 'm: big']]) {
    const msg = F.cmd(line);
    if (msg !== 'LOADED') bad.push(`${what}: ${msg}`);
  }
  const names = s.store().map((e) => e.name.toLowerCase()).join();
  if (names !== 'r,w,h,t,v') bad.push(`the store holds ${names}`);
  if (!s.store().find((e) => e.name.toLowerCase() === 'v')?.data.equals(Buffer.from(BIG.flat()))) bad.push('the large array from m: is not the saved one');
  bad.push(...s.check());
  F.type('NEW');
  // NEW empties the store: load again, then run a program that only reads
  for (const line of ['LOAD "m:r" ARRAY r', 'LOAD "c:BIG" ARRAY w', 'LOAD "H4" ARRAY h', 'LOAD "HS" ARRAY t$']) F.cmd(line);
  F.setProgram(['DIM r(5)', 'DIM h(2, 3, 2, 2)', 'DIM t$(3, 10)', 'DIM w(2000)', 'PRINT r(0); " "; r(1); " "; r(2)', 'PRINT r(4)', 'PRINT h(0,0,0,0); " "; h(1,2,1,1)', 'PRINT t$(0); "-"; t$(1); "-"; t$(2)', 'PRINT w(101); " "; w(1999)']);
  const rows = run();
  for (const w of ['-32768 2.5000 -0.7500', '100000.0000', '-12 11', 'one--ninechars', '101 77']) if (!rows.includes(w)) bad.push(`after LOAD the program prints ${JSON.stringify(rows.slice(0, 5))}, missing "${w}"`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'SAVE writes the host-built LNA1 bytes (numeric 1-D with floats, 4-D, string, 10,010 B); LOAD from c: and m: (10,010 B) and of host files reads them back' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p53-arr-roundtrip');
