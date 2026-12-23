// P12.5b t2:p125b-unwind (docs/parts/P12.5b.md 4, 9.1; strings, part 7): a trap restores string parameters and locals, spilled frames too, and frees their blocks; error 64 inside a string bind, trapped; a GOTO
// between PROCs meets the other kind of frame (error 7); CLEAR inside: the callers' strings are empty (control: the generation not counted); GOTO out; an uncaught error, BREAK and END leave the inner value.
import { pathToFileURL } from 'node:url';
import { kit, bankSym } from '../lib/p123.mjs';
import { runFrames, pressKeys, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

export default async function run(ctx) {
  const bad = [];
  const is = (name, lines, want, k = kit(ctx)) => { const r = k.exec(lines), got = printed(r.text); if (got !== want) bad.push(`${name}: "${got.slice(-90)}" (ce ${r.ce} ve ${r.ve}), want "${want}"`); return k; };
  const clean = (name, k) => { if (k.word('VM_CSP') !== k.word('RT_BOT')) bad.push(`${name}: the control stack holds ${k.word('RT_BOT') - k.word('VM_CSP')} B after the run`); if (k.byte('SPILL_NB') !== 0) bad.push(`${name}: SPILL_NB ${k.byte('SPILL_NB')}`); };
  clean('trap', is('a trapped error restores strings', ['a$ = "A" : t$ = "T" : n = 7', 'WHEN ERROR c', 'CALL p("in", 1)', 'END WHEN', 'PRINT c; " "; a$; t$; n', 'END', 'PROC p(a$, n; t$):', 't$ = a$ + "l"', 'a$ = t$ + t$', 'PRINT 1 / 0', 'ENDP'], '5 AT7'));
  // 600 levels, spilled; the same twice: nothing more is used (the blocks are freed)
  clean('deep trap', is('600 levels, trapped', ['a$ = "main"', 'CALL once()', 'f = FREE()', 'CALL once()', 'CALL once()', 'PRINT c; " "; a$; " "; f - FREE()', 'END', 'PROC once():', 'WHEN ERROR c', 'CALL r(600, a$)', 'END WHEN', 'ENDP',
    'PROC r(n, a$; b$):', 'b$ = a$ + "b"', 'IF n > 1 THEN', 'CALL r(n - 1, b$)', 'ELSE', 'PRINT 1 / 0', 'ENDIF', 'ENDP'], '5 main 0'));
  // error 64 while a bind copies its string: three 255-character parameters a level until the heap is full
  clean('error 64', is('error 64 in a string bind, trapped', ['a$ = ""', 'FOR i = 1 TO 255', 'a$ = a$ + "x"', 'NEXT i', 'WHEN ERROR c', 'CALL r(a$, a$, a$)', 'END WHEN', 'PRINT c; " "; LEN(a$)', 'b$ = a$ + "y"', 'PRINT LEN(b$)', 'END',
    'PROC r(a$, b$, c$):', 'CALL r(a$, b$, c$)', 'ENDP'], '64 255|255'));
  // a GOTO into another PROC: the unbind of one kind meets the frame of the other: error 7; RUN again is the same
  for (const [name, call, outer, inner] of [['a string unbind meets a number frame', 'CALL o()', 'PROC o(; t$, k):', 'CALL i(1, 2)|PROC i(a, b):'], ['a number unbind meets a string frame', 'CALL o()', 'PROC o(; x):', 'CALL i("a", "b")|PROC i(a$, b$):']]) {
    const [callIn, head] = inner.split('|');
    const lines = [call, 'PRINT "no"', 'END', outer, callIn, 'done:', 'ENDP', head, 'GOTO done', 'ENDP'];
    const k = kit(ctx);
    for (let i = 0; i < 2; i++) { const r = k.exec(lines); if (r.ve !== 7) bad.push(`${name}, run ${i + 1}: ce ${r.ce} ve ${r.ve} "${r.text}"`); }
    clean(name, is(`${name}: the next program`, ['CALL p("z")', 'PRINT "ok"', 'END', 'PROC p(a$):', 'ENDP'], 'ok', k));
  }
  const CLEAR = ['a$ = "one"', 'CALL p(a$)', 'PRINT "["; a$; "]"', 'b$ = "new" : c$ = b$ + "er"', 'PRINT b$; " "; c$; " ["; a$; "]"', 'END', 'PROC p(a$):', 'CALL q(a$)', 'ENDP', 'PROC q(a$):', 'CLEAR', 'a$ = "mid"', 'ENDP'];
  clean('CLEAR', is('CLEAR inside: the strings come back empty', CLEAR, '[]|new newer []'));
  {
    // control: ARR_B_RESET's INC HL of the generation made a NOP: the saved blocks of before CLEAR go back
    const k = kit(ctx, { patch: (banks) => {
      const at = bankSym(ctx, 0, 'ARR_B_RESET') - 0x2000;
      if (banks[at] !== 0x2A || banks[at + 3] !== 0x23) throw new Error('control: ARR_B_RESET does not start with ld hl,(RAM_GEN) / inc hl');
      banks[at + 3] = 0;
    } });
    const r = k.exec(CLEAR);
    if (printed(r.text) === '[]|new newer []') bad.push('control: the generation not counted was not seen');
  }
  {
    const k2 = kit(ctx), r2 = k2.exec(['a$ = "top"', 'CALL p("in")', 'PROC p(a$):', 'CALL p(a$)', 'ENDP']);
    if (r2.ve !== 6 && r2.ve !== 64) bad.push(`runaway recursion with a string: ve ${r2.ve}`);
    is('after it, RUN is clean', ['a$ = "top"', 'CALL p("in")', 'PRINT a$', 'END', 'PROC p(a$):', 'ENDP'], 'top', k2);
  }
  {
    const k = is('GOTO out of a PROC, 100 times', ['n = 0 : a$ = "x"', 'again: n = n + 1', 'IF n <= 100 THEN CALL p("y" + a$)', 'PRINT n; " "; LEN(a$)', 'END', 'PROC p(a$):', 'GOTO again', 'ENDP'], '101 101');
    const held = k.word('RT_BOT') - k.word('VM_CSP');
    if (held !== 100 * 13) bad.push(`GOTO out: ${held} B of frames held, want 100 x (4 + 9)`);
    is('after GOTO out: RUN is clean', ['PRINT 6 * 7'], '42', k);
  }
  for (const [name, body] of [['error', 'PRINT 1 / 0'], ['END', 'END']]) {
    const k = kit(ctx);
    k.exec(['a$ = "out"', 'CALL p("in")', 'END', 'PROC p(a$):', body, 'ENDP']);
    const r = printed(k.out(':PRINT a$').join('|'));
    if (r !== 'in') bad.push(`${name} inside a PROC leaves "${r}", want the inner value "in"`);
    is(`after ${name}: RUN is clean`, ['a$ = "out"', 'CALL p("in")', 'PRINT a$', 'END', 'PROC p(a$):', 'ENDP'], 'out', k);
  }
  {
    const k = kit(ctx);
    k.prog(['a$ = "out"', 'CALL p("in")', 'END', 'PROC p(a$):', 'FOR i = 1 TO 100000', 'NEXT i', 'ENDP']);
    typeKeys(k.m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 });
    runFrames(k.m, 30); pressKeys(k.m, [[0, 0], [7, 0]], true); runFrames(k.m, 30); k.F.wait(); pressKeys(k.m, [[0, 0], [7, 0]], false);
    if (k.ve() !== 66) bad.push(`BREAK: ve ${k.ve()}`);
    k.F.dismiss(); k.end();
    const r = printed(k.out(':PRINT a$').join('|'));
    if (r !== 'in') bad.push(`BREAK inside a PROC leaves "${r}", want "in"`);
  }
  // arrays (part 8): a trap puts the parameter's own array back, 600 deep and spilled too
  is('a trapped error restores arrays', ['DIM s(3) : DIM a(2)', 'a(0) = 5 : s(0) = 1', 'WHEN ERROR c', 'CALL p(s())', 'END WHEN', 'PRINT c; " "; a(0); DIMN(a); s(0)', 'END', 'PROC p(a()):', 'a(0) = a(0) + 1', 'PRINT 1 / 0', 'ENDP'], '5 522');
  clean('deep array trap', is('600 levels with arrays, trapped', ['DIM a(2) : DIM b(3) : DIM w$(2, 4)', 'a(0) = 1 : b(0) = 2 : w$(0) = "w"', 'WHEN ERROR c', 'CALL r(600, b(), w$())', 'END WHEN', 'PRINT c; " "; a(0); b(0); DIMN(a); " "; w$(0)', 'END',
    'PROC r(n, a(), v$()):', 'IF n > 1 THEN', 'CALL r(n - 1, a(), v$())', 'ELSE', 'PRINT 1 / 0', 'ENDIF', 'ENDP'], '5 122 w'));
  // CLEAR inside: the parameters come back not DIM'd; a stored array bound outside stays
  clean('CLEAR with arrays', is('CLEAR inside: the arrays are not DIM\'d', ['DIM s(3) : DIM a(2)', 'CALL p(s())', 'PRINT "out"', 'PRINT a(0)', 'END', 'PROC p(a()):', 'CLEAR', 'ENDP'], 'out|RUNTIME ERROR 10 LINE 4'));
  // a GOTO between PROCs: a number unbind that meets an array's frame is error 7; a string unbind meets the same frame kind, which restores its own name
  {
    const k = kit(ctx), lines = ['DIM s(2)', 'CALL o()', 'PRINT "no"', 'END', 'PROC o(; x):', 'CALL i(s())', 'done:', 'ENDP', 'PROC i(a()):', 'GOTO done', 'ENDP'];
    for (let i = 0; i < 2; i++) { const r = k.exec(lines); if (r.ve !== 7) bad.push(`a number unbind meets an array frame, run ${i + 1}: ce ${r.ce} ve ${r.ve} "${r.text}"`); }
    clean('after the error 7', is('after the error 7: the next program', ['PRINT "ok"'], 'ok', k));
  }
  clean('string unbind, array frame', is('a string unbind meets an array frame', ['DIM s(2) : t$ = "T"', 's(0) = 3', 'CALL o()', 'PRINT t$; s(0)', 'END', 'PROC o(; t$):', 't$ = "in"', 'CALL i(s())', 'done:', 'ENDP', 'PROC i(a()):', 'GOTO done', 'ENDP'], 'T3'));
  // the M1 program: a GOTO from a callee with array parameters back into the caller's body, which has local arrays and a number local: error 7, then RUN is clean
  {
    const k = kit(ctx), lines = ['CALL outer()', 'PRINT "no"', 'END', 'PROC outer(; t(), n):', 'DIM t(3)', 'CALL inner(t(), t())', 'done:', 'ENDP', 'PROC inner(a(), b()):', 'GOTO done', 'ENDP'];
    for (let i = 0; i < 2; i++) { const r = k.exec(lines); if (r.ve !== 7) bad.push(`M1, run ${i + 1}: ce ${r.ce} ve ${r.ve} "${r.text}"`); }
    clean('M1', is('M1: the next program', ['CALL p()', 'PRINT "ok"', 'END', 'PROC p(; t()):', 'DIM t(9)', 'ENDP'], 'ok', k));
  }
  clean('CLEAR with a local array', is('CLEAR inside a PROC with a local array', ['CALL p()', 'DIM s(3) : s(2) = 4 : PRINT s(2)', 'END', 'PROC p(; t()):', 'DIM t(100)', 'CLEAR', 'DIM t(5)', 'ENDP'], '4'));
  {
    // control: the cache not emptied after a bind (ARR_B_UNCACHE returns at once)
    const k = kit(ctx, { patch: (banks) => { banks[bankSym(ctx, 0, 'ARR_B_UNCACHE') - 0x2000] = 0xC9; } });
    const r = k.exec(['DIM s(2) : DIM t(2)', 's(0) = 1 : t(0) = 2', 'CALL p(s())', 'END', 'PROC p(a()):', 'PRINT a(0)', 'CALL q(t())', 'PRINT a(0)', 'ENDP', 'PROC q(a()):', 'PRINT a(0)', 'ENDP']);
    if (printed(r.text) === '1|2|1') bad.push('control: a cache not emptied was not seen');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'strings restored by a trap (600 deep too, blocks freed), error 64 in a bind, GOTO between PROCs, CLEAR (with its control), runaway, GOTO out, error, END, BREAK' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-unwind');
