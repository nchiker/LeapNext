// P12.5b t2:p125b-local-arrays (docs/parts/P12.5b.md 1, 3, 9.1): local arrays of a PROC: not DIM'd on entry, a global of the name kept, their blocks released (also in the other order: the hole), a trap releases them,
// a local of 10,000 B then a new DIM and string (claimed banks stay claimed), recursion handing a local on, a second DIM. Expected output worked out by hand.
import { pathToFileURL } from 'node:url';
import { kit, bankSym, patchAt } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');
const calls = (n, body) => ['CALL round()', 'f = FREE()', 'CALL round()', 'CALL round()', 'PRINT f - FREE()', 'END', 'PROC round(; j):', `FOR j = 1 TO ${n}`, 'CALL p()', 'NEXT j', 'ENDP', ...body];
const TWO = ['PROC p(; t(), u()):', 'DIM u(20)', 'DIM t(30)', 't(29) = 1 : u(19) = 2', 'ENDP'];

export default async function run(ctx) {
  const bad = [];
  const is = (name, lines, want, k = kit(ctx)) => { const r = k.exec(lines), got = printed(r.text); if (got !== want) bad.push(`${name}: "${got.slice(-90)}" (ce ${r.ce} ve ${r.ve}), want "${want}"`); return k; };
  is('4 calls, DIM t(100)', calls(4, ['PROC p(; t()):', 'DIM t(100)', 't(99) = 3', 'ENDP']), '0');
  is('1,000 calls, two locals, the second DIM first', calls(1000, TWO), '0');
  is('three locals, DIM order 2 3 1', calls(100, ['PROC p(; a(), b(), c()):', 'DIM b(9) : DIM c(9) : DIM a(9)', 'ENDP']), '0');
  is('a string array local', calls(100, ['PROC p(; w$()):', 'DIM w$(5, 20)', 'w$(4) = "z"', 'ENDP']), '0');
  is('a local of a global\'s name', ['DIM t(3) : t(1) = 8', 'CALL p()', 'PRINT t(1); " "; DIMN(t)', 'END', 'PROC p(; t()):', 'DIM t(7)', 't(1) = 2', 'PRINT DIMN(t); " "; t(1)', 'ENDP'], '7 2|8 3');
  is('DIM twice in one call', ['CALL p()', 'END', 'PROC p(; t()):', 'DIM t(3)', 'DIM t(9)', 'PRINT DIMN(t)', 'DIM t(2)', 'PRINT DIMN(t)', 'ENDP'], '9|2');
  is('DIM of one size twice in a call keeps nothing', calls(10, ['PROC p(; t()):', 'DIM t(100)', 'DIM t(100)', 'ENDP']), '0');
  is('not DIM\'d on entry', ['DIM t(3)', 'CALL p()', 'END', 'PROC p(; t()):', 'PRINT t(0)', 'ENDP'], 'RUNTIME ERROR 10 LINE 5');
  is('recursion handing its local on', ['DIM s(1)', 'CALL r(100, s())', 'f = FREE()', 'CALL r(100, s())', 'PRINT f - FREE()', 'END', 'PROC r(n, a(); t()):', 'DIM t(3)', 't(0) = a(0) + 1', 'IF n > 1 THEN', 'CALL r(n - 1, t())', 'ELSE', 'PRINT t(0)', 'ENDIF', 'ENDP'], '100|100|0');
  is('a trap out of two local arrays', ['CALL once()', 'f = FREE()', 'CALL once()', 'CALL once()', 'PRINT c; " "; f - FREE()', 'END', 'PROC once():', 'WHEN ERROR c', 'CALL p()', 'END WHEN', 'ENDP', 'PROC p(; t(), u()):', 'DIM u(20)', 'DIM t(30)', 'PRINT 1 / 0', 'ENDP'], '5 0');
  const BIG = ['CALL p()', 'CALL p()', 'CALL p()', 'DIM s(5)', 'a$ = "xyz" : s(4) = 6', 'PRINT a$; s(4)', 'END', 'PROC p(; t()):', 'DIM t(2000)', 't(1999) = 4', 'ENDP'];
  is('10,000 B locals, then a DIM and a string', BIG, 'xyz6');
  // a name with a global DIM: the local is another array, the global's stays
  is('a local inside a PROC that also has a global', ['DIM t(2) : t(0) = 1', 'CALL p()', 'CALL p()', 'PRINT t(0)', 'END', 'PROC p(; t()):', 'DIM t(4)', 't(0) = 9', 'ENDP'], '1');
  {
    // control: no hole (ARR_B_RELEASE's way for a block that is not the last returns at once)
    const k = kit(ctx, { patch: (banks) => { banks[bankSym(ctx, 0, 'ARR_B_RELEASE.inner') - 0x2000] = 0xC9; } });
    const r = k.exec(calls(100, TWO));
    if (printed(r.text) === '0') bad.push('control: no hole was not seen');
  }
  {
    // control: the guard for claimed banks removed (the DIM's "jr c,.have" after "jr z,.have")
    const k = kit(ctx, { patch: (banks) => patchAt(banks, bankSym(ctx, 0, 'ARR_B_DIM') - 0x2000, 0x140, [0x28, null, 0x38, null], [null, null, 0, 0]) });
    const r = k.exec(BIG);
    if (printed(r.text) === 'xyz6') bad.push('control: the guard removed was not seen');
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'not DIM\'d on entry, released in both orders, trap, 10,000 B, recursion, a second DIM, two controls' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-local-arrays');
