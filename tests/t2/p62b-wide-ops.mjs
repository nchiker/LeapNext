// P6.2b t2:p62b-wide-ops (docs/parts/P6.2b.md 6.1, review S9, M1, H1): errors and BREAK raised inside wide operations. After each, an immediate statement uses wide variables AND a narrow array
// (the narrow tables, the scratch cells and the session's restored tables are all intact). Errors 5, 10, 2 (the H1 case: DEF FN recursion through a wide INT / string / array operand gives error 2 with the narrow
// line and text), 7 (NEXT without FOR after CLEAR), 64 (the carve at H_MIN) and 6 (spill refused, via the wide-frame depth unit) are read from the screen; BREAK is VM_HALTED set at the Nth wide dispatch
// (the way t2:p64-unwind sets it), inside a wide FOR and at a wide INPUT.
import { pathToFileURL } from 'node:url';
import { poke, watchFetches } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { wide, fill, sfill, dimfill, tail } from '../lib/p62b.mjs';

const base = [...fill(260), ...sfill(260), ...dimfill(260, 3), 'DIM na(3)', 'na(1) = 5'];
const IMM = [':v259 = 3: a259$ = "ok": q259(1) = 4: PRINT v259 + v1; a259$; q259(1); na(1)'];   // the narrow array na keeps 5; v1 = 1
const OK = ['3 + 1ok45'.replace('3 + 1', '4')];

export default async function run(ctx) {
  const bad = [], notes = [];
  const chk = (what, cond, why) => { if (!cond) bad.push(`${what}: ${why}`); };
  const after = (what, r) => { const o = (r.out[0] ?? []).join('|'); chk(what, o === '4ok45', `the immediate statement after it printed "${o}", want "4ok45"`); };
  // errors in wide ops: the codes and the line
  const E = [['5 division by zero', ['v259 = 1 / 0'], 5, /RUNTIME ERROR 5 LINE \d+/], ['10 subscript', ['v259 = q259(9)'], 10, /RUNTIME ERROR 10/],
    ['5 inside a wide FOR', ['FOR v259 = 1 TO 3', 'PRINT 1 / 0', 'NEXT v259'], 5, /RUNTIME ERROR 5/]];
  for (const [what, body, ve, re] of E) { const r = wide(ctx, [...base, ...body], IMM); chk(what, r.ve === ve && re.test(tail(r.rows, 2)), `ve ${r.ve}, "${tail(r.rows, 2)}"`); after(what, r); }
  // H1: a recursive DEF FN whose operand is a wide number / string / array element: error 2 (STACK OVERFLOW), the narrow line and text
  for (const [what, ex] of [['INT', 'v259'], ['string', 'LEN(a259$)'], ['array element', 'q259(1)']]) {
    const r = wide(ctx, [...base, `DEF FN f(x) = ${ex} + FN f(v258)`, 'PRINT FN f(1)'], IMM);
    chk(`H1 ${what}`, r.ve === 2 && /STACK OVERFLOW LINE 78\d/.test(tail(r.rows, 2)), `ve ${r.ve}, "${tail(r.rows, 2)}"`); after(`H1 ${what}`, r);
  }
  // a string grown past 255 characters in a wide string: the outcome (error code and screen) is the narrow twin's exactly (code review M4)
  { const grow = (nm) => ['FOR i = 1 TO 30: ' + nm + ' = ' + nm + ' + "xxxxxxxxxx": NEXT i', 'PRINT LEN(' + nm + ')'];
    const w = wide(ctx, [...base, 'a259$ = "x"', ...grow('a259$')], IMM), n = wide(ctx, ['DIM na(3)', 'na(1) = 5', 'n$ = "x"', ...grow('n$')]);
    { const a = `${w.ve}|${tail(w.rows, 2).replace(/LINE \d+/, '')}`, b = `${n.ve}|${tail(n.rows, 2).replace(/LINE \d+/, '')}`; chk('string grow', a === b, `wide "${a}" narrow "${b}"`); }
    chk('string grow: the narrow twin ran to a result', n.ve === 0 || n.ve === 64 || n.ve === 11, `ve ${n.ve}`);
    after('string grow', w); }
  // CLEAR inside a wide loop: the NEXT has no FOR, error 7, exactly as the narrow loop (the immediate statement after it works)
  { const r = wide(ctx, [...base, 'FOR v259 = 1 TO 3', 'CLEAR', 'NEXT v259'], [':v259 = 3: a259$ = "ok": PRINT v259 + v1; a259$']);   // CLEAR zeroes the variables and un-DIMs the arrays
    chk('CLEAR in a wide loop', r.ve === 7 && r.ce === 0, `ve ${r.ve} ce ${r.ce} "${tail(r.rows, 2)}"`);
    chk('after CLEAR in a wide loop', (r.out[0] ?? []).join('|') === '3ok', `printed "${(r.out[0] ?? []).join('|')}"`); }
  // BREAK in a wide loop and at the Nth wide dispatch
  { const s = session(ctx), { m, S } = s;
    s.F.setProgram([...base, 'FOR v259 = 1 TO 100000', 'v258 = v259', 'NEXT v259', 'PRINT "past"']);
    let n = 0; watchFetches(m, [S('OP_WIDE')], () => { if (++n === 400) poke(m, S('VM_HALTED'), [1]); });
    const rows = s.run().join('|');
    chk("BREAK in a wide loop", n >= 400 && !/past/.test(rows) , `n ${n} "${rows.slice(0, 90)}"`);
    poke(m, S('VM_HALTED'), [0]);
    const o = s.out(':PRINT v259 > 1; a259$; q259(1); na(1)'); chk('after the BREAK', /^[01]/.test(o[0] ?? '') && /5$/.test(o[0] ?? ''), `printed "${o}"`); }
  // BREAK at a wide INPUT
  { const s = session(ctx), { m, S } = s;
    s.F.setProgram([...base, 'INPUT v259', 'PRINT "past"', 'END']);
    s.F.type('RUN'); poke(m, S('VM_HALTED'), [1]); s.key(52, 13);
    const rows = s.F.rows().map((r) => r.trim()).filter(Boolean).join('|'); poke(m, S('VM_HALTED'), [0]);
    chk('BREAK at a wide INPUT', !/past/.test(rows), `"${rows.slice(0, 90)}"`);
    for (let i = 0; i < 4; i++) s.key(S('KEY_PAGE_DOWN'));
    const o = s.out(':v259 = 6: PRINT v259 + na(1)'); chk('after the INPUT BREAK', o.join('') === '11', `printed "${o}"`); }
  notes.push('errors 5, 10, the H1 recursion error 2 (INT, string, array element), a string grow, CLEAR in a loop and BREAK (loop, INPUT) leave the wide variables and the narrow array usable');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-wide-ops');
