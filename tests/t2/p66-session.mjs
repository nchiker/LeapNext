// P6.6b t2:p66-session (docs/parts/P6.6.md 3, 6): SAVE "x" ALL and LOAD "x" ALL: the file's layout, the text part with its padding, the program brought back, and what a plain LOAD makes of a session file.
import { pathToFileURL } from 'node:url';
import { ticks, pressKeys, runFrames, runUntil, typeKeys, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { kit, lns, parse, text, latin, int, arr, num, str, sval, entry, reset, TICKS_PER_FRAME } from '../lib/p66.mjs';

// RUN, then BREAK while the program's loop runs (it prints "go" first)
function breakInLoop(k, bad, tag) {
  typeKeys(k.m, k.SY, [...latin('RUN'), 13], { maxInstr: 300_000_000 });
  for (let i = 0; i < 100 && !k.F.rows().slice(0, 23).includes('go'); i++) runFrames(k.m, 5);
  if (!k.F.rows().slice(0, 23).includes('go')) bad.push(`${tag}: the loop never started: ${k.F.rows().filter((x) => x).join('|').slice(-120)}`);
  pressKeys(k.m, [[0, 0], [7, 0]], true); runFrames(k.m, 5);
  if (runUntil(k.m, [k.S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push(`${tag}: BREAK did not stop the loop`);
  pressKeys(k.m, [[0, 0], [7, 0]], false);
  if (!k.F.row23().startsWith('BREAK')) bad.push(`${tag}: "${k.F.row23()}", wanted BREAK; ${k.F.rows().filter((x) => x).join('|')}`);
  k.F.dismiss();
}

export default async function run(ctx) {
  const bad = [], notes = [];
  // ---- the text part ----
  {
    const k = kit(ctx, bad);
    for (const n of [255, 256, 257, 512]) {
      // one line, or two, whose text and CRs are n bytes
      const lines = n <= 256 ? ['REM ' + 'a'.repeat(n - 5)] : n === 257 ? ['REM ' + 'b'.repeat(195), 'REM ' + 'c'.repeat(52)] : ['REM ' + 'b'.repeat(195), 'REM ' + 'c'.repeat(195), 'REM ' + 'd'.repeat(107)];
      k.F.setProgram(lines);
      k.chk(`SAVE "t${n}" ALL`, 'SAVED, NO VARIABLES');
      const f = k.d.get(`T${n}.LNS`);
      if (!f) { bad.push(`T${n}.LNS was not made`); continue; }
      const want = lns({ lines });
      if (!want.equals(Buffer.from(f))) bad.push(`${n} B of text: the file is ${f.length} B, wanted ${want.length}`);
      k.F.setProgram(['PRINT 9']);
      k.chk(`LOAD "t${n}" ALL`, 'NO VARIABLES');
      if (k.F.prog().toString('latin1') !== Buffer.concat(lines.map((l) => Buffer.from([(l.length + 1) & 255, (l.length + 1) >> 8, ...latin(l), 13]))).toString('latin1')) bad.push(`${n} B of text: the program is not back`);
    }
    notes.push('255, 256, 257 and 512 B of text: the file byte for byte, and the program back');
    // a program of no lines
    k.F.type('NEW'); k.chk('SAVE "none" ALL', 'SAVED, NO VARIABLES');
    if (!lns({ lines: [] }).equals(Buffer.from(k.d.get('NONE.LNS') ?? []))) bad.push('no lines: the file differs');
    k.F.setProgram(['PRINT 9']); k.chk('LOAD "none" ALL', 'NO VARIABLES');
    if (k.F.prog().length !== 0) bad.push('no lines: LOAD ALL left a program');
    notes.push('a program of no lines saves and loads');
    // names, volumes, VERIFY
    k.F.setProgram(['PRINT 1']);
    k.chk('SAVE "a.dat" all', 'SAVED, NO VARIABLES'); if (!k.d.get('A.DAT')) bad.push('a typed extension was not used');
    k.chk('VERIFY "a.dat" ALL', 'SYNTAX ERROR'); k.chk('SAVE "a" ALLX', 'SYNTAX ERROR'); k.chk('SAVE "a" ALL 1', 'SYNTAX ERROR'); k.chk('SAVE "w:a" ALL', 'RUNTIME ERROR 23'); k.chk('LOAD "nothing" ALL', 'RUNTIME ERROR 22');
    k.chk('SAVE "m:a" ALL', 'RUNTIME ERROR 21');
    notes.push('a typed extension is used; VERIFY ALL, ALLX: SYNTAX ERROR; w: 23');
  }
  // ---- what is refused, and what a newer file gives ----
  {
    const lines = ['PRINT 1', 'PRINT 2'];
    const k = kit(ctx, bad, { files: { 'S.LNS': lns({ lines }), 'NEW.LNS': lns({ lines, fmt: 2, store: [Buffer.from([9, 9, 9])] }), 'MAGIC.LNS': lns({ lines, magic: 'LNX' }), 'ZERO.LNS': lns({ lines, fmt: 0 }), 'TXT.LNS': text(lines), 'EMPTY.BAS': new Uint8Array(0) } });
    const old = () => { k.F.setProgram(['REM old']); return k.F.prog().toString('latin1'); };
    for (const f of ['MAGIC', 'ZERO', 'TXT']) { const p = old(); k.chk(`LOAD "${f}" ALL`, 'BAD FILE'); if (k.F.prog().toString('latin1') !== p) bad.push(`${f}: the old program went`); }
    { const p = old(); k.chk('LOAD "s.lns"', 'BAD FILE'); if (k.F.prog().toString('latin1') !== p) bad.push('a plain LOAD of a session file dropped the old program'); }
    old(); k.chk('LOAD "empty"', 'LOADED'); if (k.F.prog().length !== 0) bad.push('an empty .BAS did not give an empty program');
    old(); k.chk('LOAD "new" ALL', 'NO VARIABLES'); if (!k.F.prog().toString('latin1').includes('PRINT 2')) bad.push('a newer format: the text did not load');
    notes.push('a wrong magic, format 0, plain LOAD of a session file: refused, program kept; format 2: the text only');
  }
  // ---- SAVE: every kind of value by name, and the store (3.2) ----
  {
    const k = kit(ctx, bad, { files: { 'K.ARR': arr(2, [3], 5, [int(10), int(20), int(30)]) } });
    k.chk('LOAD "k" ARRAY kept', 'LOADED');
    k.F.setProgram(['a = 6', 'b = -32768', 'c = 32767', 'z = 0', 'd = 1.5', 'e = 1.5 - 1.5', 't$ = "hello"', 'u$ = ""', 'DIM kept(3)', 'DIM n(3)', 'DIM g(2,2,2,2)', 'DIM s$(3,8)', 'n(2) = 42', 'g(1,0,1,0) = 2.5', 's$(2) = "ab"', 'IF a = 0 THEN DIM never(2)', 'PRINT "ran"']);
    k.F.type('RUN'); const ran = k.F.rows().filter((r) => r).join('|'); k.F.dismiss();
    if (!ran.includes('ran')) bad.push(`the program did not run: ${ran}`);
    k.chk('SAVE "v" ALL', 'SAVED');
    if (!k.d.get('V.LNS')) return { pass: false, detail: bad.join('; ') };
    const p = parse(k.d.get('V.LNS')), by = new Map(p.vars.map((v) => [v.name.toLowerCase() + (v.kind === 1 || v.kind === 3 ? '$' : ''), v]));
    if (p.rest !== 0 || p.flag !== 1) bad.push(`V.LNS: flag ${p.flag}, ${p.rest} B after the end`);
    if (p.store.length !== 1 || p.store[0].name.toLowerCase() !== 'kept' || !Buffer.concat(p.store[0].data).equals(Buffer.concat([int(10), int(20), int(30)]))) bad.push('the store entry is not in the file as it was loaded');
    for (const [n, v] of [['a', 6], ['b', -32768], ['c', 32767], ['z', 0]]) if (!by.get(n)?.value.equals(int(v))) bad.push(`${n}: ${by.get(n)?.value?.toString('hex')}`);
    for (const n of ['d', 'e']) if (!by.has(n)) bad.push(`${n} is not in the file`);
    if (by.get('e')?.value.toString('hex') !== '0000000001') bad.push(`e, a decimal zero in the small form: ${by.get('e')?.value.toString('hex')}, wanted 0000000001`);
    if (by.get('t$')?.value !== 'hello' || by.get('u$')?.value !== '') bad.push('the strings differ');
    if (by.has('kept') || by.has('never')) bad.push('an array bound to the store, or not DIM\'d, was written as a variable');
    if (by.get('n')?.data[2].toString('hex') !== int(42).toString('hex') || by.get('g')?.dims.join() !== '2,2,2,2' || by.get('s$')?.width !== 8) bad.push(`the arrays differ: ${p.vars.filter((v) => v.kind > 1).map((v) => `${v.name} ${v.dims} w${v.width} ${v.data.slice(0, 3).map((x) => x.toString('hex'))}`).join('; ')}`);
    notes.push('SAVE ALL: whole numbers, decimals, strings, arrays of 1 and 4 dimensions, a string array, and the store entry once');
    // ---- and back ----
    const shown = `:PRINT a; " "; b; " "; c; " "; z; " "; d; " "; e; " "; t$; " "; LEN(u$); " "; n(2); " "; g(1,0,1,0); " "; s$(2); " "; kept(1)`;
    const out = () => { k.F.type(shown); const r = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss(); return r; };
    const before = out();
    if (!before.includes('6 -32768 32767 0 1.5 0 hello 0 42 2.5 ab 20')) bad.push(`set-up: ${before}`);
    const free = () => { k.F.type(':PRINT FREE()'); const r = k.F.rows().slice(0, 23).filter((x) => x).join('|'); k.F.dismiss(); return r; };
    const free0 = free(), store = k.F.prog().toString('latin1');
    k.F.type('NEW');
    k.chk('LOAD "v" ALL', 'LOADED');
    const after = out();
    if (after !== before) bad.push(`after LOAD ALL: ${after}, wanted ${before}`);
    if (k.F.prog().toString('latin1') !== store) bad.push('after LOAD ALL the program differs');
    if (free() !== free0) bad.push('FREE() differs after LOAD ALL');
    notes.push('NEW, LOAD ALL: the program, every value, the arrays and the stored array are back; FREE() as before');
    // after an edit there is no session
    k.F.type('REM edited');
    k.chk('SAVE "v" ALL', 'SAVED, NO VARIABLES');
    const q = parse(k.d.get('V.LNS'));
    if (q.flag !== 0 || q.store.length !== 1 || q.rest !== 0) bad.push(`after an edit: flag ${q.flag}, ${q.store.length} store entries, ${q.rest} B after the end`);
    notes.push('after an edit: the text and the store only');
  }
  // ---- H1: a file whose records are in another order than the names in the program (and a name the program does not use) ----
  {
    const dec = (...b) => Buffer.from(b);   // the calculator's form: exponent, mantissa (bit 7 = sign); the small form of zero has byte 4 = 1
    const lines = ['p = 1', 'q = 2', 'r = 3', 's = 4', 'u = 5', 'v = 6', 'w$ = "x"', 'x$ = "y"', 'DIM h(1)'];
    const vars = [sval('x', 'second'), num('v', dec(0x81, 0xA0, 0, 0, 0)), entry(2, 'ghost', arr(2, [4], 5, [int(1), int(2), int(3), int(4)])), num('u', dec(0, 0, 0, 0, 1)), num('gone', dec(0x82, 0x20, 0, 0, 0)),
      num('s', int(0)), num('r', int(32767)), sval('ghost', 'skip'), num('Q', int(-32768)), num('p', dec(0x82, 0x20, 0, 0, 0)), entry(2, 'h', arr(2, [1], 5, [int(77)])), sval('w', 'first')];
    const k = kit(ctx, bad, { files: { 'O.LNS': lns({ lines, vars }) } });
    k.chk('LOAD "o" ALL', 'LOADED');
    k.F.type(':PRINT p; " "; q; " "; r; " "; s; " "; u; " "; v; " "; w$; " "; x$; " "; h(0)'); const got = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss();
    if (!got.includes('2.5 -32768 32767 0 0 -1.25 first second 77')) bad.push(`another record order: ${got.slice(-80)}`);
    k.F.type(':p = p + q : PRINT p'); const sum = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss();
    if (!sum.includes('-32765.5')) bad.push(`arithmetic on a loaded decimal: ${sum.slice(-40)}`);
    // an edit ends the session, as after a RUN
    if (k.F.w16(k.S('SESS_VALID')) % 256 !== 1) bad.push('no session after LOAD ALL');
    k.F.type('REM edit');
    if (k.F.w16(k.S('SESS_VALID')) % 256 !== 0) bad.push('the session survived an edit');
    notes.push('records in another order, unknown names skipped, decimals and whole numbers: every value right (H1); an edit ends the session');
  }
  // ---- L1: the small form's mark is in the file and not in the variable ----
  {
    const k = kit(ctx, bad);
    k.F.setProgram(['e = 1.5 - 1.5']); k.F.type('RUN'); k.F.dismiss();
    const slot = () => Buffer.from(peek(k.m, k.F.w16(k.S('RT_FLOATTAB_PTR')), 5)).toString('hex'), before = slot();
    if (before !== '0000000000') bad.push(`mark set-up: the slot is ${before}`);
    k.chk('SAVE "z" ALL', 'SAVED');
    const e = k.d.get('Z.LNS') && parse(k.d.get('Z.LNS')).vars[0];
    if (e?.value.toString('hex') !== '0000000001') bad.push(`mark: the file has ${e?.value.toString('hex')}`);
    k.F.type('NEW'); k.chk('LOAD "z" ALL', 'LOADED');
    if (slot() !== before) bad.push(`mark: the loaded slot is ${slot()}, wanted ${before}`);
    notes.push('a decimal zero: marked in the file, not in the variable');
  }
  // ---- L1: array ids over 255 ----
  {
    const k = kit(ctx, bad);
    const n = 300, lines = [];
    for (let i = 0; i < n; i++) lines.push(`DIM a${i}(2)`, `a${i}(1) = ${i}`);
    for (let i = 0; i < n; i++) lines.push(`DIM s${i}$(2,6)`, `s${i}$(1) = "t${i}"`);
    k.F.setProgram(lines); k.F.type('RUN'); k.F.dismiss();
    k.chk('SAVE "ids" ALL', 'SAVED');
    const ask = ':PRINT a0(1); " "; a255(1); " "; a256(1); " "; a299(1); " "; s0$(1); " "; s256$(1); " "; s299$(1)';
    const out = () => { k.F.type(ask); const r = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss(); return r; };
    const before = out();
    if (!before.includes('0 255 256 299 t0 t256 t299')) bad.push(`array ids set-up: ${before.slice(-60)}`);
    k.F.type('NEW'); k.chk('LOAD "ids" ALL', 'LOADED');
    const after = out(); if (after !== before) bad.push(`array ids: ${after.slice(-60)}, wanted ${before.slice(-60)}`);
    notes.push('300 number arrays and 300 string arrays (ids over 255): all back');
  }
  // ---- H1 of the code review: sizes over 32,767, by SAVE ALL and by SAVE ... ARRAY ----
  {
    const k = kit(ctx, bad, { memory: 'plus-1792k' });
    k.F.setProgram(['x = 5', 'DIM b(40000)', 'DIM s$(40000,2)', 'b(0) = 2.5', 'b(32767) = 7', 's$(32767) = "z"']); k.F.type('RUN'); k.F.dismiss();     // (a subscript is at most 32,767)
    const ask = ':PRINT x; " "; b(0); " "; b(32767); " "; s$(32767)';
    const out = () => { k.F.type(ask); const r = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss(); return r; };
    const before = out();
    if (!before.includes('5 2.5 7 z')) bad.push(`40,000 set-up: ${before.slice(-60)}`);
    k.chk('SAVE "huge" ALL', 'SAVED');
    const len = k.d.get('HUGE.LNS')?.length ?? 0;
    if (len < 40000 * 5 + 40000 * 2) bad.push(`40,000: HUGE.LNS is ${len} B`);
    k.chk('SAVE "bn" ARRAY b', 'SAVED'); k.chk('SAVE "bs" ARRAY s$', 'SAVED');
    k.F.type('NEW'); k.chk('LOAD "huge" ALL', 'LOADED');
    const after = out(); if (after !== before) bad.push(`40,000: ${after.slice(-60)}, wanted ${before.slice(-60)}`);
    k.F.type('NEW'); k.chk('LOAD "bn" ARRAY p', 'LOADED'); k.chk('LOAD "bs" ARRAY q$', 'LOADED');
    k.F.setProgram(['DIM p(40000)', 'DIM q$(40000,2)', 'PRINT p(0); " "; p(32767); " "; q$(32767)']); k.F.type('RUN');
    const got = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss();
    if (!got.includes('2.5 7 z')) bad.push(`40,000 by SAVE ... ARRAY: ${got}`);
    notes.push('number and string arrays of 40,000: back from SAVE ALL and from SAVE ... ARRAY (H1)');
  }
  // ---- M1 of the code review: after BREAK in a PROC whose own array has a stored array's name, the stored one is loaded ----
  for (const [tag, main, head, own] of [['a parameter', ['DIM m(3)', 'm(1) = 5', 'CALL f(m())'], 'PROC f(a())', []], ['a local', ['CALL f()'], 'PROC f(; a())', ['DIM a(6)', 'a(1) = 5']]]) {
    const k = kit(ctx, bad, { files: { 'K.ARR': arr(2, [3], 5, [int(10), int(20), int(30)]) } });
    k.chk('LOAD "k" ARRAY a', 'LOADED');
    k.F.setProgram(['DIM a(3)', ...main, 'END', head, ...own, 'PRINT "go"', 'FOR i = 1 TO 30000', 'NEXT i', 'ENDP']);
    breakInLoop(k, bad, tag);
    k.chk('SAVE "own" ALL', 'SAVED');
    const p = k.d.get('OWN.LNS') && parse(k.d.get('OWN.LNS'));
    if (!p || p.store.length !== 1 || !p.vars.some((v) => v.kind === 2 && v.name.toLowerCase() === 'a')) bad.push(`${tag}: the file does not hold both the stored a and the variable a`);
    k.F.type('NEW'); k.chk('LOAD "own" ALL', 'LOADED');
    k.F.type(':PRINT a(0); " "; a(1); " "; a(2)'); const got = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss();
    if (!got.includes('10 20 30')) bad.push(`${tag}: after LOAD ALL a is ${got.slice(-40)}, wanted the stored 10 20 30`);
    notes.push(`BREAK in a PROC with ${tag} under a stored array's name: LOADED, the stored values`);
  }
  // ---- M2 of the code review: every entry of the store, one of them over a bank edge ----
  {
    const many = (n, from) => Array.from({ length: n }, (_, i) => int(from + i));
    const img = [['one', arr(2, [3], 5, many(3, 1))], ['two', arr(2, [2000], 5, many(2000, 0))], ['three', arr(2, [7], 5, many(7, 100))], ['four', arr(3, [3], 7, [str('ab', 7), str('', 7), str('cdefg', 7)])]];
    const k = kit(ctx, bad, { files: Object.fromEntries(img.map(([n, b]) => [`${n.toUpperCase()}.ARR`, b])) });
    for (const [n] of img) k.chk(`LOAD "${n}" ARRAY ${n}${n === 'four' ? '$' : ''}`, 'LOADED');
    k.chk('SAVE "many" ALL', 'SAVED, NO VARIABLES');
    const same = (tag) => {
      const p = k.d.get('MANY.LNS') && parse(k.d.get('MANY.LNS'));
      const got = p?.store.map((e) => `${e.name.toLowerCase()} ${Buffer.concat(e.data).toString('hex')}`), want = img.map(([n, b]) => `${n} ${b.subarray(7 + 2 * b[5]).toString('hex')}`);
      if (got?.join() !== want.join() || p.rest !== 0) bad.push(`${tag}: the store in the file is ${p?.store.map((e) => `${e.name} ${e.data.length}`).join()}`);
    };
    same('store walk');
    k.F.type('NEW'); k.chk('LOAD "many" ALL', 'NO VARIABLES');
    k.d.put('MANY.LNS', new Uint8Array(0)); k.chk('SAVE "many" ALL', 'SAVED, NO VARIABLES'); same('store loaded and saved again');
    notes.push('four stored arrays, one over a bank edge: all in the file, and all back');
  }
  // ---- M2 of the code review: a Reset during the variables, and after LOADED, keeps the program ----
  {
    const lines = ['x = 1', 'DIM big(8000)', 'PRINT "ok"'];
    const k = kit(ctx, bad, { files: { 'R.LNS': lns({ lines, vars: [num('x', int(5)), entry(2, 'big', arr(2, [8000], 5, Array.from({ length: 8000 }, () => int(4))))] }) } });
    const want = Buffer.concat(lines.map((l) => Buffer.from([(l.length + 1) & 255, (l.length + 1) >> 8, ...latin(l), 13]))).toString('latin1');
    const after = (tag) => { reset(k.m, k.S); if (k.F.prog().toString('latin1') !== want) bad.push(`Reset ${tag}: ${k.F.prog().length} B of program, wanted ${want.length}`); };
    k.chk('LOAD "r" ALL', 'LOADED');
    after('after LOADED');
    k.F.type('NEW');
    typeKeys(k.m, k.SY, [...latin('LOAD "r" ALL'), 13], { maxInstr: 300_000_000 });
    let i = 0; while (peek(k.m, k.S('MGR_DATA_N'))[0] === 0 && i++ < 3_000_000) k.m.stepInstruction();
    if (i >= 3_000_000) bad.push('Reset set-up: the load never claimed its data banks');
    after('during the variables');
    notes.push('a Reset during the variables, and after LOADED: the program is there');
  }
  // ---- more than 252 numbers and strings (ids of two bytes), 1,000 variables timed ----
  {
    const k = kit(ctx, bad);
    const n = 300, lines = [];
    for (let i = 0; i < n; i++) lines.push(`a${i} = ${i % 7 === 0 ? i + '.5' : i}`);
    for (let i = 0; i < n; i++) lines.push(`s${i}$ = "t${i}"`);
    k.F.setProgram(lines); k.F.type('RUN'); k.F.dismiss();
    k.chk('SAVE "wide" ALL', 'SAVED');
    const ask = ':PRINT a0; " "; a251; " "; a252; " "; a259; " "; a299; " "; s251$; " "; s252$; " "; s299$';
    const out = () => { k.F.type(ask); const r = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss(); return r; };
    const before = out();
    if (!before.includes('0.5 251 252.0 259.5 299') && !before.includes('0.5 251 252')) bad.push(`wide set-up: ${before.slice(-60)}`);
    k.F.type('NEW'); k.chk('LOAD "wide" ALL', 'LOADED');
    const after = out(); if (after !== before) bad.push(`wide: ${after.slice(-60)}, wanted ${before.slice(-60)}`);
    notes.push('300 numbers and 300 strings (ids over 252): all back');
  }
  // ---- after BREAK inside a PROC: parameters, locals and array parameters as PRINT shows them (3.1, L7) ----
  {
    const k = kit(ctx, bad);
    k.F.setProgram(['x = 7', 's$ = "out"', 'DIM m(3)', 'DIM w$(2,4)', 'CALL f(1, "in", m(), w$())', 'END', 'PROC f(x, s$, q(), r$(); y)', 'y = 9', 'q(1) = 5', 'r$(1) = "ab"', 'PRINT "go"', 'FOR i = 1 TO 30000', 'NEXT i', 'ENDP']);
    breakInLoop(k, bad, 'PROC');
    const ask = ':PRINT x; " "; s$; " "; y; " "; m(1); " "; w$(1); " "; q(1); " "; r$(1)';
    const out = () => { k.F.type(ask); const r = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss(); return r; };
    const before = out();
    if (!before.includes('1 in 9 5 ab 5 ab')) bad.push(`PROC set-up: ${before.slice(-60)}`);
    k.chk('SAVE "proc" ALL', 'SAVED');
    k.F.type('NEW'); k.chk('LOAD "proc" ALL', 'LOADED');
    const after = out(); if (after !== before) bad.push(`PROC: ${after.slice(-60)}, wanted ${before.slice(-60)}`);
    notes.push('after BREAK in a PROC with a number, a string, two array parameters and a local: as PRINT showed them');
  }
  // ---- time: 1,000 variables, and a large program with large arrays (frames at 1x, less what the typing alone takes) ----
  {
    const k = kit(ctx, bad);
    const time = (line) => { const t0 = ticks(k.m); k.F.type(line); const f = (ticks(k.m) - t0) / TICKS_PER_FRAME, msg = k.F.row23(); k.F.dismiss(); return { f, msg }; };
    const timed = (name, want) => { const base = time(`VERIFY "${name}" ALL`).f, r = time(`${want === 'SAVED' ? 'SAVE' : 'LOAD'} "${name}" ALL`); if (r.msg !== want) bad.push(`${name}: "${r.msg}", wanted "${want}"`); return Math.round(r.f - base); };
    const small = [];
    for (let i = 0; i < 500; i++) small.push(`n${i} = ${i}`);
    for (let i = 0; i < 500; i++) small.push(`t${i}$ = "v${i}"`);
    k.F.setProgram(small); k.F.type('RUN'); k.F.dismiss();
    const s1 = timed('k1', 'SAVED'), l1 = timed('k1', 'LOADED');
    const big = [...small, 'DIM big(20000)', 'DIM grid(100,100)', 'DIM names$(1000,32)', 'big(20000 - 1) = 7'];
    k.F.type('NEW'); k.F.setProgram(big); k.F.type('RUN'); k.F.dismiss();
    const s2 = timed('k2', 'SAVED'), l2 = timed('k2', 'LOADED');
    k.F.type(':PRINT big(19999); " "; t499$'); const got = k.F.rows().slice(0, 23).filter((x) => x).join(''); k.F.dismiss();
    if (!got.includes('7 v499')) bad.push(`large case: ${got.slice(-40)}`);
    notes.push(`frames at 1x: 1,000 variables SAVE ${s1}, LOAD ${l1}; with arrays of 30,000 numbers and 1,000 strings (${k.d.get('K2.LNS')?.length} B) SAVE ${s2}, LOAD ${l2}`);
  }
  // ---- M3: a RUN out of memory while the tables are made leaves SESS_VALID set ----
  {
    const k = kit(ctx, bad);
    k.F.setProgram(Array.from({ length: 2100 }, (_, i) => `v${i} = 1`));
    k.F.type('RUN'); const msg = k.F.row23(); k.F.dismiss();
    if (!msg.startsWith('OUT OF MEMORY')) bad.push(`M3 set-up: the RUN says "${msg}"`);
    if (k.F.w16(k.S('SESS_VALID')) % 256 !== 1) bad.push('M3 set-up: no session flag');
    k.chk('SAVE "oom" ALL', 'SAVED, NO VARIABLES');
    const p = k.d.get('OOM.LNS') && parse(k.d.get('OOM.LNS'));
    if (!p || p.flag !== 0 || p.rest !== 0) bad.push(`M3: flag ${p?.flag}`);
    notes.push('a RUN out of memory, then SAVE ALL: no variables (M3)');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-session');
