// P6.2 t2:p62-labels-3000 (plan review L5; stage A has one-byte ids, so "3,000 names" is the narrow maxima at once plus labels): 250 numbers and the loop counter, 140 strings, 100 numeric arrays and 100 string arrays, and
// 2,900 labels (300 forward GOTOs, each to its own label, 2,600 more labels, one backward loop; the bytecode limit of 8 KB bounds the GOTOs), 3,000+ names in all: it compiles (the log fills several compile banks, the hash index is on), RUNs and prints the
// right numbers, and an immediate statement afterwards finds the names (the hash and the walk agree). The 3,000 VARIABLE names are P6.2b.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { cs } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const L = [];
  for (let i = 0; i < 250; i++) L.push(`n${i} = ${i}`);
  for (let i = 0; i < 140; i++) L.push(`s${i}$ = "x"`);
  for (let i = 0; i < 100; i++) L.push(`DIM a${i}(2)`);
  for (let i = 0; i < 100; i++) L.push(`DIM t${i}$(1, 3)`);
  for (let i = 0; i < 300; i++) { L.push(`GOTO f${String(i).padStart(4, '0')}`); L.push(`f${String(i).padStart(4, '0')}:`); }
  for (let i = 0; i < 2600; i++) L.push(`b${String(i).padStart(4, '0')}:`);
  L.push('k = 0', 'again:', 'k = k + 1', 'IF k < 3 THEN GOTO again', 'a7(1) = n249 + k', 'PRINT "ok "; k; " "; n249; " "; a7(1);', 'END');
  const s = session(ctx), { F, run: go, out, m, S } = s;
  F.setProgram(L);
  const rows = go();
  if (!rows.includes('ok 3 249 252')) bad.push(`RUN printed ${JSON.stringify(rows.slice(-3))}, want "ok 3 249 252"`);
  const c = cs(m, S);
  if (c.csp < 2) bad.push(`only ${c.csp} compile banks claimed for ${c.nrec} records`);
  if (!c.hash || c.hashN !== c.nrec) bad.push(`hash flag ${c.hash}, HASH_N ${c.hashN}, records ${c.nrec}`);
  if (c.nrec < 3000) bad.push(`${c.nrec} records, want at least 3,000`);
  const r2 = out(':PRINT n17 + k').at(-1);
  if (r2 !== '20') bad.push(`an immediate statement against the table printed "${r2}", want 20`);
  const why = s.check(); if (why.length) bad.push(why[0]);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${c.nrec} records (${c.csp} compile banks claimed beyond bank 255, log ends in bank ${c.endL}), hash on with HASH_N = ${c.hashN}; RUN prints "ok 3 249 252"; an immediate statement finds n17 and k` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62-labels-3000');
