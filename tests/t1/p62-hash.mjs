// P6.2 t1:p62-hash (plan review M1, D4, D15; note 1.4): (1) the distribution of CS_HASH on the ROM: for four name sets (aa..zz, name0000..name2999, v1..v3000, all 3-letter names) every one of the 128 buckets is used
// and the largest chain is at most twice the mean. (2) The index is built when the log reaches 48 records (flag off at 47, on at 48 with HASH_N = 48, HASH_N follows each add). (3) Equality: with 400 names added, SYM_FIND with the
// hash gives the same answer as the walk (the flag poked off) for every present name, for names that are not there, for Ab / aB / AB, and for the same name in another kind. (4) A stale index (an undone statement: the block of cells
// restored, HASH_N not) is rebuilt by COMPILER_INIT_SESSION, which also writes the terminator, and the finds are right again.
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], R = rig3(ctx), { m, S, add, find, b, call3, put, walk } = R;
  R.reset();
  const buckets = (names, kind = 0) => {
    const n = new Array(128).fill(0);
    for (const nm of names) { const r = call3('CS_HASH', { h: put(nm) >> 8, l: put(nm) & 255, b: nm.length, c: kind }); const i = (r.hl - 0x4000) / 3; if (!Number.isInteger(i) || i < 0 || i > 127) throw new Error(`CS_HASH ${nm}: ${r.hl.toString(16)}`); n[i]++; }
    return n;
  };
  const L = 'abcdefghijklmnopqrstuvwxyz';
  const sets = {
    'aa..zz': [...L].flatMap((a) => [...L].map((c) => a + c)),
    'name0000..name2999': Array.from({ length: 3000 }, (_, i) => `name${String(i).padStart(4, '0')}`),
    'v1..v3000': Array.from({ length: 3000 }, (_, i) => `v${i + 1}`),
    '3-letter names': [...L].flatMap((a) => [...L].flatMap((c) => [...L].map((d) => a + c + d))),
  };
  for (const [nm, names] of Object.entries(sets)) {
    const n = buckets(names), used = n.filter((x) => x).length, mean = names.length / 128, mx = Math.max(...n);
    if (used !== 128) bad.push(`${nm}: ${used} of 128 buckets used`);
    if (mx > 2 * mean) bad.push(`${nm}: the longest chain ${mx}, mean ${mean.toFixed(1)} (limit twice the mean)`);
    notes.push(`${nm}: 128 used, longest ${mx} (mean ${mean.toFixed(1)})`);
  }
  // P12.5b pick 6: CS_HASH is in two banks (bank 3 finds, bank 2 links); if the bodies ever differ, names are lost silently
  {
    const body = (bank, from, to) => { const at = (n) => ctx.sym(`file:out/build/banks/${bank}/bank.sym`, n), bin = ctx.file(`out/build/banks/${bank}/bank.bin`); return Buffer.from(bin.subarray(at(from) - 0x2000, at(to) - 0x2000)).toString('hex'); };
    const b3 = body(3, 'CS_HASH', 'CS_HASH_END'), b2 = body(2, 'CS_HASH_X', 'CS_HASH_X_END');
    if (b3.length < 40 || b3 !== b2) bad.push(`CS_HASH differs between bank 3 (${b3}) and bank 2 (${b2})`);
    notes.push(`CS_HASH: ${b3.length / 2} B, the same in banks 3 and 2`);
  }
  // fold: Ab, aB, AB hash to one bucket
  { const [a, c, d] = ['Ab', 'aB', 'AB'].map((x) => buckets([x]).findIndex((v) => v)); if (a !== c || c !== d) bad.push(`the fold: Ab ${a}, aB ${c}, AB ${d} are in different buckets`); }
  // (2) the threshold
  const flag = () => b('SYM_HASHON'), hn = () => peek(m, S('HASH_N'), 2)[0] + 256 * peek(m, S('HASH_N'), 2)[1];
  R.reset();
  for (let i = 0; i < 49; i++) {
    add(`t${i}`, 0);
    const n = i + 1;
    if (n < 48 && flag() !== 0) bad.push(`the flag is on at ${n} records`);
    if (n >= 48 && (flag() !== 1 || hn() !== n)) bad.push(`at ${n} records: flag ${flag()}, HASH_N ${hn()}`);
  }
  // (3) equality
  R.reset();
  const names = Array.from({ length: 400 }, (_, i) => `n${(i * 7919).toString(36)}${i % 5 ? '' : 'Q'}`);
  names.forEach((nm, i) => { const k = i % 4 === 0 ? 1 : 0; add(nm, k); if (i % 9 === 0) add(nm, 4); });
  const probe = (nm, k) => { const f = find(nm, k); return f.found ? f.idx : -1; };
  const queries = [...names.flatMap((nm, i) => [[nm, i % 4 === 0 ? 1 : 0], [nm.toUpperCase(), 0], [nm, 2], [nm + 'z', 0], [nm, 4]]), ['Ab', 0], ['aB', 0], ['AB', 0]];
  const withHash = queries.map(([nm, k]) => probe(nm, k));
  if (flag() !== 1) bad.push('the flag is off with 400 records');
  poke(m, S('SYM_HASHON'), [0]);
  const withWalk = queries.map(([nm, k]) => probe(nm, k));
  poke(m, S('SYM_HASHON'), [1]);
  const diff = queries.findIndex((_, i) => withHash[i] !== withWalk[i]);
  if (diff >= 0) bad.push(`hash and walk differ for ${queries[diff]}: ${withHash[diff]} vs ${withWalk[diff]}`);
  if (withHash.filter((x) => x >= 0).length < 400) bad.push('too few names found');
  notes.push(`${queries.length} finds equal with the hash and with the walk (${withHash.filter((x) => x >= 0).length} present)`);
  // (4) a stale index
  const cells = ['SYM_COUNTS', 'SYM_NREC', 'SYM_END_V', 'SYM_HASHON'].map((n) => [S(n), n === 'SYM_COUNTS' ? 5 : n === 'SYM_NREC' ? 2 : n === 'SYM_END_V' ? 3 : 1]);
  const snap = cells.map(([a, n]) => Array.from(peek(m, a, n)));
  add('late1', 0); add('late2', 0); add('late3', 1);
  cells.forEach(([a], i) => poke(m, a, snap[i]));
  if (hn() === peek(m, S('SYM_NREC'), 2)[0] + 256 * peek(m, S('SYM_NREC'), 2)[1]) bad.push('the set-up: HASH_N already equals SYM_NREC');
  call3('COMPILER_INIT_SESSION_X');
  if (hn() !== peek(m, S('SYM_NREC'), 2)[0] + 256 * peek(m, S('SYM_NREC'), 2)[1]) bad.push('the stale index was not rebuilt');
  if (probe('late1', 0) !== -1 || probe(names[3], 0) < 0) bad.push('after the rebuild a name that was undone is found, or one that stays is lost');
  const w = walk(); if (w.why.length) bad.push(w.why[0]);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : notes.join('; ') + '; built at 48; stale index rebuilt' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-hash');
