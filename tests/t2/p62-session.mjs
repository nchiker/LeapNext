// P6.2 t2:p62-session (note 6; plan review D5, M4): after a RUN the symbol table persists in the compile space and immediate statements add names to it. (1) A statement that adds names and then fails to compile
// is undone (V2_SESSION_UNDO restores the counts, SYM_END_V and the hash flag; COMPILER_INIT_SESSION writes the terminator and rebuilds a stale hash): the next statement sees the restored table. Done with the table at
// 45, 46, 47 and 48 records, so the hash index is built (at the 48th record) inside a statement that is then undone, and again by the next one. (2) M4: a failed statement that crosses the bank edge (bank 255 -> 254)
// leaves bank 254 held after the undo; the next good statement that crosses it again claims no second bank (MGR_CSP_N stays 1) and its values are right. Label error 71 (a label defined by a statement) is unchanged.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { labels, cs } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  // (1) the hash threshold inside a session: pad = 44 labels + x, y (46 records after a RUN of "x = 1: y = 2" etc.)
  for (const pad of [43, 44, 45, 46]) {
    const s = session(ctx), { F, out, run: go, m, S } = s;
    F.setProgram([...labels(pad), 'x = 1', 'y = 2', 'PRINT x + y', 'END']);
    go();
    const c0 = cs(m, S);
    const fail = out(':p1 = 1: p2 = 2: p3 = 3: PRINT )').at(-1);
    const c1 = cs(m, S);
    if (!/ERROR|TOKEN/.test(fail)) bad.push(`pad ${pad}: the bad statement gave "${fail}"`);
    if (c1.nrec !== c0.nrec || c1.endLo !== c0.endLo || c1.hash !== c0.hash) bad.push(`pad ${pad}: undo left nrec ${c1.nrec}/${c0.nrec} end ${c1.endLo}/${c0.endLo} hash ${c1.hash}/${c0.hash}`);
    // L1 (review R2 case c): two undos in a row, the second statement adding other names, then a good one
    const fail2 = out(':p4 = 4: p5 = 5: p6 = 6: PRINT )').at(-1);
    const c1b = cs(m, S);
    if (!/ERROR|TOKEN/.test(fail2)) bad.push(`pad ${pad}: the second bad statement gave "${fail2}"`);
    if (c1b.nrec !== c0.nrec || c1b.endLo !== c0.endLo || c1b.hash !== c0.hash) bad.push(`pad ${pad}: the second undo left nrec ${c1b.nrec}/${c0.nrec} end ${c1b.endLo}/${c0.endLo} hash ${c1b.hash}/${c0.hash}`);
    const ok = out(':p1 = 10: p2 = 20: p3 = 30: PRINT p1 + p2 + p3 + x + y').at(-1);
    if (ok !== '63') bad.push(`pad ${pad}: the next statement printed "${ok}", want 63`);
    const ok2 = out(':PRINT p2 + x').at(-1);
    if (ok2 !== '21') bad.push(`pad ${pad}: a later statement printed "${ok2}", want 21`);
    const c2 = cs(m, S);
    if (c2.hash && c2.hashN !== c2.nrec) bad.push(`pad ${pad}: hash on with HASH_N ${c2.hashN}, records ${c2.nrec}`);
    // label error 71: a label defined by a statement
    const l71 = out(':zz: PRINT 1').slice(-1)[0];
    if (!/71|LABEL|ERROR/.test(l71)) bad.push(`pad ${pad}: a label in a statement gave "${l71}"`);
    const after71 = out(':q1 = 7: PRINT q1 + p3 + y').at(-1);   // L1: one statement after the 71 undo
    if (after71 !== '39') bad.push(`pad ${pad}: the statement after the 71 undo printed "${after71}", want 39`);
    const why = s.check(); if (why.length) bad.push(`pad ${pad}: ${why[0]}`);
    notes.push(`${c0.nrec}->${c2.nrec} records hash ${c0.hash}->${c2.hash}`);
  }
  // (2) M4: the bank edge
  {
    const s = session(ctx), { F, out, run: go, m, S } = s;
    F.setProgram([...labels(520), 'x = 1', 'PRINT x', 'END']);
    go();
    const c0 = cs(m, S);
    if (c0.csp > 1) bad.push(`set-up: ${c0.csp} banks held`);
    const names = (a, v) => Array.from({ length: 9 }, (_, i) => `${a}${i} = ${v + i}`).join(': ');
    out(`:${names('q', 100)}: PRINT )`);
    const c1 = cs(m, S);
    if (c1.endL !== c0.endL || c1.nrec !== c0.nrec) bad.push(`M4: the failed statement left L ${c1.endL}/${c0.endL}, records ${c1.nrec}/${c0.nrec}`);
    const held = c1.csp;
    const ok = out(`:${names('q', 100)}: PRINT q0 + q8 + x`).at(-1);
    const c2 = cs(m, S);
    if (c2.csp !== Math.max(held, 1)) bad.push(`M4: banks held ${held} before, ${c2.csp} after the good statement (a second claim)`);
    if (ok !== '209') bad.push(`M4: the good statement printed "${ok}", want 209`);
    if (c2.endL >= 255) bad.push('M4: the statement did not cross the bank edge (the test does not test)');
    const why = s.check(); if (why.length) bad.push(`M4: ${why[0]}`);
    notes.push(`M4: the log crossed 255 -> ${c2.endL} twice with ${c2.csp} claimed bank`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62-session');
