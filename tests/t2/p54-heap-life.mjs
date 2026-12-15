// P5.4 t2:p54-heap-life (docs/parts/P5.4.md 1.2, 8; review L5): the string heap's pages are the data holder's: released by RUN, CLEAR, an edit and NEW (the locators are zeroed with them); kept across END, a run-time error and immediate
// statements; a session statement that adds a string variable keeps the others' values; a DIM between heap pages; the bank bitmap rebuilds equal at each step.
import { pathToFileURL } from 'node:url';
import { peek, watchFetches, atHome } from '../../tools/machine.mjs';
import { session, int, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const s = session(ctx), { F, out, run: runP, byte, check, k } = s;
  const must = (what, rows, text) => { if (!rows.includes(text)) bad.push(`${what}: ${JSON.stringify(rows.slice(-3))}, missing "${text}"`); const why = check(); if (why.length) bad.push(`${what}: ${why[0]}`); };
  const data = (what, n) => { if (byte('MGR_DATA_N') !== n) bad.push(`${what}: ${byte('MGR_DATA_N')} data banks, want ${n}`); };
  F.setProgram(['a$ = "hello"', 'PRINT a$']);
  must('first RUN', runP(), 'hello'); data('after RUN', 1);
  must('kept across END', out(':PRINT a$ + "!"'), 'hello!');
  out(':c$ = "new"');
  { const rows = out(':PRINT a$; c$'); if (!rows.includes('hellonew')) bad.push(`session variable: ${JSON.stringify(rows.slice(-3))}`); }
  must('second RUN', runP(), 'hello'); data('after the second RUN', 1);
  // an edit releases them
  F.type('x = 1');
  data('after an edit', 0);
  F.setProgram(['a$ = "kept"', 'PRINT a$', 'x = 1 / 0']);
  { const rows = out('RUN'); if (byte('VM_ERROR_CODE') === 0) bad.push('no run-time error'); else if (byte('VM_ERROR_CODE') !== 5) bad.push(`error ${byte('VM_ERROR_CODE')}, want 5 (x = 1 / 0, as the build gives)`); void rows; }
  for (let i = 0; i < 4; i++) { try { s.key(s.SY.get('KEY_PAGE_DOWN')); } catch { /* */ } }
  must('kept across a run-time error', out(':PRINT a$'), 'kept');
  // kept across BREAK: a loop that grows a$ is stopped (the halt request set at the 20th store), the value stays, one more growth works, the bitmap is equal
  {
    F.setProgram(['a$ = ""', 'FOR i = 1 TO 100', 'a$ = a$ + "k"', 'NEXT i']);
    let n = 0, fired = false;
    watchFetches(s.m, [s.S('STR_STORE')], () => { if (atHome(s.m, s.S('STR_STORE')) && ++n === 20 && !fired) { fired = true; s.m.memory.ram[s.S('VM_HALTED')] = 1; } });
    out('RUN');
    for (let i = 0; i < 4; i++) { try { s.key(s.SY.get('KEY_PAGE_DOWN')); } catch { /* */ } }
    if (!fired) bad.push('BREAK: the halt was not requested');
    { const rows = out(':PRINT LEN(a$)'); const len = Number(rows.find((r) => /^\d+$/.test(r))); if (!(len >= 1 && len < 100)) bad.push(`BREAK: LEN(a$) ${JSON.stringify(rows.slice(-2))}`); }
    must('grown once more after BREAK', out(':a$ = a$ + "Z" : PRINT RIGHT$(a$, 2)'), 'kZ');
  }
  // CLEAR releases them
  F.setProgram(['a$ = "x"', 'b$ = a$ + "y"', 'CLEAR', 'PRINT LEN(a$); LEN(b$)', 'a$ = "again"', 'PRINT a$']);
  { const rows = runP(); if (!rows.includes('00') || !rows.includes('again')) bad.push(`CLEAR: ${JSON.stringify(rows.slice(-3))}`); const why = check(); if (why.length) bad.push(`CLEAR: ${why[0]}`); }
  // a DIM between heap pages: four 256 B strings fill a page, the array takes banks, the next string is on a later page
  const long = (v, n) => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "k"`, 'NEXT i'];
  F.setProgram([...long('p', 200), 'q$ = p$ + "1"', 'r$ = p$ + "2"', 's$ = p$ + "3"', 'DIM w(3000)', 't$ = p$ + "4"', 'w(2999) = 7', 'PRINT LEN(t$); " "; RIGHT$(t$, 2); " "; LEN(s$); " "; w(2999)', 'u = t$ = p$ + "4"', 'PRINT u']);
  { const rows = runP(); if (!rows.includes('201 k4 201 7') || !rows.includes('1')) bad.push(`DIM between pages: ${JSON.stringify(rows.slice(-3))}`); const why = check(); if (why.length) bad.push(`DIM between pages: ${why[0]}`); }
  F.type('NEW'); data('after NEW', 0);
  { const why = check(); if (why.length) bad.push(`after NEW: ${why[0]}`); }
  // LOAD ... ARRAY releases them (its stage resets the data space) and a later string starts a fresh heap
  {
    const t = session(ctx, { files: { 'K.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]) } });
    t.F.setProgram(['a$ = "before"', 'PRINT a$']);
    if (!t.run().includes('before')) bad.push('LOAD ARRAY: the first run');
    if (t.F.cmd('LOAD "K" ARRAY k') !== 'LOADED') bad.push('LOAD ARRAY failed');
    const zero = () => { const o = []; if (t.byte('MGR_DATA_N') !== 0) o.push(`${t.byte('MGR_DATA_N')} data banks`); if (peek(t.m, t.S('HEAP_BUMP'), 3).some((v) => v) || peek(t.m, t.S('HEAP_FREE'), 15).some((v) => v)) o.push('heap state not zero'); return o; };
    { const z = zero(); if (z.length) bad.push(`straight after LOAD ARRAY: ${z.join(', ')}`); }
    t.F.setProgram(['DIM k(3)', 'PRINT LEN(a$); " "; k(1); " "; k(2)', 'a$ = "after"', 'PRINT a$']);
    const rows = t.run();
    if (!rows.includes('0 2 3') || !rows.includes('after')) bad.push(`after LOAD ARRAY: ${JSON.stringify(rows.slice(-3))}`);
    const why = t.check(); if (why.length) bad.push(`after LOAD ARRAY: ${why[0]}`);
  }
  // the same lifetime on a 1,792K machine, once
  {
    const t = session(ctx, { memory: 'plus-1792k' });
    t.F.setProgram(['a$ = "big"', 'FOR i = 1 TO 150', 'a$ = a$ + "k"', 'NEXT i', 'b$ = a$ + "!"', 'PRINT LEN(b$)']);
    { const rows = t.run(); if (!rows.includes('154')) bad.push(`1,792K: ${JSON.stringify(rows.slice(-2))}`); }
    const why = t.check(); if (why.length) bad.push(`1,792K: ${why[0]}`);
  }
  void k;
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'heap pages (also BREAK, 1,792K, LOAD ARRAY read straight after): released by RUN, an edit, CLEAR and NEW; kept across END, an error and immediate statements; a DIM between pages; the bitmap rebuilds equal' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-heap-life');
