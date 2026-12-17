// P1.2: the one place the 12 T5 benchmark programs are defined. Writes tests/t5/programs/<id>.json (one file per benchmark, so editing or
// adding one reruns only that benchmark). `expect` is computed here, in JavaScript, independently of any ROM; the only observed fact is how
// Leap V2 prints a number (a float variable prints with 4 decimals, a count made from LEN prints as an integer), recorded in `fmt`.
//   node tools/t5-programs.mjs          writes the files (and prints their names)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 't5', 'programs');
let lastRaw = null;   // the untrimmed text of the last f4 call: Leap (the oracle) still prints it, so `expect_leap` carries it
const f4 = (v) => (lastRaw = v.toFixed(4), v.toFixed(4)).replace(/\.?0+$/, '').replace(/^-0$/, '0');   // P6.5c (OD21): the number display trims the trailing zeros of the fraction (and a bare '.')
const P = [];
const add = (id, cls, lines, expect, note) => { const o = { id, class: cls, oracle: true, lines, expect }; if (lastRaw !== null && lastRaw !== expect) o.expect_leap = lastRaw; lastRaw = null; o.note = note; P.push(o); };

{ let n = 0; for (let i = 1; i <= 2000; i++) n += i;
  add('int-for', 'loops', ['n = 0', 'FOR i = 1 TO 2000', 'n = n + i', 'NEXT i', 'PRINT n', 'END'], f4(n), 'FOR loop, integer-valued float arithmetic'); }
{ let n = 0; for (let i = 1; i <= 2000; i++) n += i;
  add('int-goto', 'loops', ['i = 0', 'n = 0', 'top:', 'i = i + 1', 'n = n + i', 'IF i < 2000 THEN GOTO top', 'PRINT n', 'END'], f4(n), 'GOTO loop'); }
{ let n = 0; for (let i = 1; i <= 500; i++) n += i;
  add('proc-call', 'loops', ['n = 0', 'FOR i = 1 TO 500', 'CALL inc(i)', 'NEXT i', 'PRINT n', 'END', 'PROC inc(v):', 'n = n + v', 'ENDP'], f4(n), '500 PROC calls'); }
{ const fib = (k) => (k < 2 ? k : fib(k - 1) + fib(k - 2));
  add('proc-fib', 'loops', ['x = 0', 'DIM hold(30)', 'CALL fib(14)', 'PRINT x', 'END', 'PROC fib(n):', 'IF n < 2 THEN', 'x = n', 'ELSE', 'CALL fib(n - 1)', 'hold(n) = x', 'CALL fib(n - 2)', 'x = x + hold(n)', 'ENDIF', 'ENDP'], String(fib(14)), 'recursive PROC (Leap\'s own fib shape)'); }
{ let f = 0.5; for (let i = 1; i <= 500; i++) f = f * 1.001 + 0.25;
  add('float-arith', 'float', ['f = 0.5', 'FOR i = 1 TO 500', 'f = f * 1.001 + 0.25', 'NEXT i', 'PRINT f', 'END'], f4(f), 'float multiply and add (JS double 162.9015...)'); }
{ let f = 0, c = 0; for (let x = 0; x <= 20 + 1e-9; x += 0.05) { f += x * 0.5; c++; }
  add('float-step', 'float', ['f = 0', 'FOR x = 0 TO 20 STEP 0.05', 'f = f + x * 0.5', 'NEXT x', 'PRINT f', 'END'], f4(f), `FOR with a float step (${c} iterations in JS)`); }
{ let n = 0; for (let i = 1; i <= 300; i++) n += ('ab' + i).length;
  add('str-concat', 'strings', ['n = 0', 'FOR i = 1 TO 300', 'a$ = "ab" + STR$(i)', 'n = n + LEN(a$)', 'NEXT i', 'PRINT n', 'END'], String(n), 'concatenate and STR$'); }
{ const s = 'The quick brown fox jumps'; let n = 0; for (let i = 1; i <= 300; i++) n += (s.slice(0, 9) + s.slice(10, 15)).length;
  add('str-slice', 'strings', ['s$ = "The quick brown fox jumps"', 'n = 0', 'FOR i = 1 TO 300', 't$ = LEFT$(s$, 9) + MID$(s$, 11, 5)', 'n = n + LEN(t$)', 'NEXT i', 'PRINT n', 'END'], String(n), 'LEFT$ / MID$ and concatenate'); }
{ let n = 0; for (let k = 1; k <= 5; k++) for (let i = 0; i <= 200; i++) n += 3;
  add('arr-num', 'arrays', ['DIM g(201)', 'FOR i = 0 TO 200', 'g(i) = 3', 'NEXT i', 'n = 0', 'FOR k = 1 TO 5', 'FOR i = 0 TO 200', 'n = n + g(i)', 'NEXT i', 'NEXT k', 'PRINT n', 'END'], String(n), 'numeric array fill and 5 read passes (DIM g(201) = indexes 0-200)'); }
{ let n = 0; for (let k = 1; k <= 8; k++) for (let i = 0; i <= 49; i++) n += ('w' + i).length;
  add('arr-str', 'arrays', ['DIM w$(50)', 'FOR i = 0 TO 49', 'w$(i) = "w" + STR$(i)', 'NEXT i', 'n = 0', 'FOR k = 1 TO 8', 'FOR i = 0 TO 49', 'n = n + LEN(w$(i))', 'NEXT i', 'NEXT k', 'PRINT n', 'END'], String(n), 'string array fill and 8 read passes'); }
add('print-scroll', 'print', ['FOR i = 1 TO 200', 'PRINT "LINE "; i', 'NEXT i', 'END'], 'LINE 200', '200 PRINT lines; the screen scrolls about 177 times');
{ const lines = []; let x = 0, y = 0, a = '';
  for (let k = 0; k < 40; k++) {
    lines.push(`x = x + ${k}`, 'IF x > 100 THEN', 'x = x - 100', 'ENDIF', 'FOR i = 1 TO 3', `y = y + i * ${k}`, 'NEXT i', 'a$ = "item" + STR$(x)', 'PRINT a$; y');
    x += k; if (x > 100) x -= 100; for (let i = 1; i <= 3; i++) y += i * k; a = 'item' + x + y;
  }
  lines.push('END');
  add('compile-long', 'compile', lines, a, '360 generated lines (40 blocks of 9); the expect is the last PRINT row'); }

mkdirSync(OUT, { recursive: true });
for (const p of P) { writeFileSync(join(OUT, p.id + '.json'), JSON.stringify(p, null, 1) + '\n'); console.log(`${p.id}: ${p.lines.length} lines, expect ${JSON.stringify(p.expect)}`); }
