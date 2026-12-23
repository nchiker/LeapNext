// P12.5b t2:p125b-arrays (docs/parts/P12.5b.md 1, 3, 9.1): array parameters of PROC and DEF FN, by reference: the caller's own array, the parameter's own array put back; a(,) and w$(); swap; the same array twice;
// the descriptor cache; wide ids; DIMN; a descriptor at data address $10000; run errors 10 and 65; a name only in a head takes no stored array. Expected output worked out by hand.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { session, int, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want, ve = 0) => {
    const r = runCase(env, { set: 'p125b', id, lines, keys: [], maxi: 3_000_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== ve || (want && rows.join('/') !== want.join('/'))) bad.push(`${id}: ce ${r.ce} ve ${r.ve} ${JSON.stringify(rows)}, want ve ${ve} ${JSON.stringify(want)}`);
  };
  go('by reference', ['DIM s(3) : DIM a(3)', 'a(1) = 5', 'CALL put(s())', 'PRINT s(1); " "; a(1)', 'END', 'PROC put(a()):', 'PRINT a(1)', 'a(1) = 7', 'ENDP'], ['0', '7 5']);
  go('a(,) w$() and spaces', ['DIM g(2, 3) : DIM n$(2, 8)', 'g(1, 2) = 4 : n$(0) = "ab"', 'CALL p( g ( , ) , n$ ( ) )', 'PRINT g(0, 0); " "; n$(1)', 'END', 'PROC p(m ( , ) , w$ ( ) ):', 'PRINT m(1, 2); " "; w$(0)', 'm(0, 0) = 9 : w$(1) = "cd"', 'ENDP'], ['4 ab', '9 cd']);
  go('swap', ['DIM a(2) : DIM b(2) : DIM a$(2, 4) : DIM b$(2, 4)', 'a(0) = 1 : b(0) = 2 : a$(0) = "x" : b$(0) = "y"', 'CALL sw(b(), a(), b$(), a$())', 'PRINT a(0); b(0); a$(0); b$(0)', 'END', 'PROC sw(a(), b(), a$(), b$()):', 'PRINT a(0); b(0); a$(0); b$(0)', 'ENDP'], ['21yx', '12xy']);
  go('the same array twice', ['DIM s(2)', 'CALL p(s(), s())', 'PRINT s(0); s(1)', 'END', 'PROC p(a(), b()):', 'a(0) = 3', 'b(1) = b(0) + 1', 'PRINT a(1)', 'ENDP'], ['4', '34']);
  go('the cache', ['DIM s(2) : DIM t(2)', 's(0) = 1 : t(0) = 2', 'CALL p(s())', 'END', 'PROC p(a()):', 'PRINT a(0)', 'CALL q(t())', 'PRINT a(0)', 'ENDP', 'PROC q(a()):', 'PRINT a(0)', 'ENDP'], ['1', '2', '1']);
  go('DIMN of a parameter', ['DIM s(2)', 's(0) = 8', 'CALL p(s())', 'PRINT s(0); " "; DIMN(s)', 'END', 'PROC p(a()):', 'PRINT DIMN(a)', 'ENDP'], ['2', '8 2']);
  // a DIM by a callee on a bound name acts on the caller's array, and DIM empties the descriptor cache (narrow, then wide ids)
  const dimBound = (a, others) => ['DIM s(9) : s(1) = 5', ...others, 'CALL p(s())', 'PRINT DIMN(s); s(1)', 'END', `PROC p(${a}()):`, `PRINT ${a}(1); s(1)`, 'CALL q()', `PRINT DIMN(${a}); ${a}(1); DIMN(s); s(1)`, 'ENDP', 'PROC q():', `DIM ${a}(3)`, `${a}(1) = 7`, 'ENDP'];
  go('DIM on a bound name by a callee', dimBound('a', []), ['55', '3737', '37']);
  go('DIM on a bound name by a callee, wide id', dimBound('aa', Array.from({ length: 258 }, (_, i) => `DIM q${i}(1)`)), ['55', '3737', '37']);
  go('forward call, DIMN and a recursion 3,000 deep', ['DIM s(5)', 'CALL r(s(), 3000)', 'PRINT s(0); " "; DIMN(s)', 'END', 'PROC r(a(), n):', 'a(0) = a(0) + 1', 'IF n > 1 THEN CALL r(a(), n - 1)', 'ENDP'], ['3000 5']);
  go('DEF FN', ['DIM s(3) : DIM w$(2, 5)', 's(2) = 6 : w$(0) = "hi"', 'PRINT FN f(s(), 2); " "; FN g(w$())', 'DEF FN f(a(), i) = a(i) + DIMN(a)', 'DEF FN g(w$()) = LEN(w$(0))'], ['9 2']);
  // the descriptor of z is at data address $10000: DIM b(13100) takes 16 + 65,504 bytes of a data space that starts at 16
  go('a descriptor at $10000', ['DIM b(13100) : DIM z(3)', 'z(0) = 1', 'CALL p(z())', 'PRINT z(0)', 'END', 'PROC p(a()):', 'PRINT a(0)', 'a(0) = 2', 'ENDP'], ['1', '2']);
  // string and array ids of 256 and up
  go('wide ids', [...Array.from({ length: 260 }, (_, i) => `DIM q${i}(1)`), 'DIM v$(2, 4) : q258(0) = 3', 'CALL p(q258(), v$())', 'PRINT q258(0); " "; q259(0); " "; v$(1)', 'END', 'PROC p(q259(), q260$()):', 'PRINT q259(0)', 'q259(0) = 5 : q260$(1) = "ww"', 'ENDP'], ['3', '5 0 ww']);
  go('run error 10: a head-only name as an argument', ['PROC p(h()):', 'ENDP', 'CALL p(h())'], null, 10);
  go('run error 10: an argument before its DIM ran', ['GOTO lab', 'DIM s(3)', 'lab: CALL p(s())', 'END', 'PROC p(a()):', 'ENDP'], null, 10);
  go('run error 10: main code reads a head-only name', ['PROC p(a()):', 'ENDP', 'x = a(1)'], null, 10);
  go('run error 65: forward call, other dimensions', ['DIM s(2, 2)', 'CALL p(s(,))', 'END', 'PROC p(a()):', 'ENDP'], null, 65);
  go('a number array and a number of one name', ['DIM a(2) : a = 4 : a(0) = 5', 'CALL p(a, a())', 'PRINT a; " "; a(0)', 'END', 'PROC p(a, a()):', 'a = a + 1 : a(0) = a(0) + a', 'PRINT a; " "; a(0)', 'ENDP'], ['5 10', '4 10']);
  // a name only in a head takes no stored array, whatever its shape; with a DIM in the text it does (error 65 then)
  {
    const s = session(ctx, { files: { 'K.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]) } }), { F, run: runIt } = s;
    const msg = F.cmd('LOAD "K" ARRAY a');
    if (msg !== 'LOADED') bad.push(`LOAD K: ${msg}`);
    F.setProgram(['DIM s(2, 2)', 'CALL p(s(,))', 'PRINT "ran"', 'END', 'PROC p(a(,)):', 'ENDP']);
    const rows = runIt();
    if (!rows.includes('ran')) bad.push(`a head-only name with a stored array of another shape: ${JSON.stringify(rows.slice(-3))}`);
    F.setProgram(['DIM a(3)', 'CALL p(a())', 'PRINT "v "; a(1)', 'END', 'PROC p(a()):', 'PRINT a(2)', 'ENDP']);
    const rows2 = runIt();
    if (!rows2.includes('v 2') || !rows2.includes('3')) bad.push(`a stored array as an argument: ${JSON.stringify(rows2.slice(-3))}`);
    ctx.release(s.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'by reference, shapes, swap, twice, cache, DIMN, DEF FN, a descriptor at $10000, wide ids, errors 10 and 65, the stored arrays' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-arrays');
