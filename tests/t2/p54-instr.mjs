// P5.4 t2:p54-instr (docs/parts/P5.4.md 1.5, 8): INSTR(a$, b$) against a host reference: found at the start, middle, end; absent; needle longer; equal; both empty; overlapping prefix; case; variables, literals and temporaries
// on either side; 255 in 255. The first match from 1; 0 = none; an empty needle = 1 (V1 Leap's rule).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const ref = (h, n) => (n === '' ? 1 : h.indexOf(n) + 1);
const q = (s) => `"${s}"`;

export default async function run(ctx) {
  const bad = [];
  const env = ctxEnv(ctx);
  const go = (id, lines, want) => {
    const r = runCase(env, { set: 'p54', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== 0) bad.push(`${id}: ce ${r.ce} ve ${r.ve}`);
    else if (rows.join('/') !== want.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(want)}`);
  };
  // the table (literals and variables mixed; each result on its own PRINT)
  const table = [['hello world', 'hello'], ['hello world', 'o w'], ['hello world', 'world'], ['hello world', 'xyz'], ['abc', 'abcd'], ['abc', 'abc'], ['', ''], ['abc', ''], ['', 'a'],
    ['aab', 'ab'], ['aaab', 'aab'], ['abcabc', 'cab'], ['Hello', 'hello'], ['a', 'a'], ['ab', 'b'], ['mississippi', 'issip'], ['mississippi', 'ssi'], ['xx', 'xxx']];
  const lines = [], want = [];
  table.forEach(([h, n], i) => {
    lines.push(`a$ = ${q(h)}`, `b$ = ${q(n)}`);
    lines.push(`PRINT INSTR(a$, b$); " "; INSTR(${q(h)}, b$); " "; INSTR(a$, ${q(n)}); " "; INSTR(${q(h)}, ${q(n)})`);
    const r = ref(h, n);
    want.push(`${r} ${r} ${r} ${r}`);
    void i;
  });
  go('table', lines, want);
  // temporaries on either side
  go('temporaries', ['a$ = "xxabcxx"', 'b$ = "abc"', 'PRINT INSTR(a$ + "yy", b$); " "; INSTR(a$, LEFT$(b$, 2) + "c"); " "; INSTR(LEFT$(a$, 5) + b$, MID$(b$, 2, 2) + "x"); " "; INSTR(UPPER$(a$), "ABC")'], ['3 3 0 3']);
  // 255 in 255, and the last place of 255
  const big = [];
  big.push('a$ = ""', 'FOR i = 1 TO 25', 'a$ = a$ + "0123456789"', 'NEXT i', 'a$ = a$ + "ABCDE"', 'b$ = a$', 'PRINT LEN(a$); " "; INSTR(a$, b$); " "; INSTR(a$, "E"); " "; INSTR(a$, "9A"); " "; INSTR(b$, a$ + "x"); " "; INSTR(a$, RIGHT$(a$, 7))');
  go('255', big, ['255 1 255 250 1 249']);
  // in a condition, with a string-array element, and a bad needle type is a compile error (not run)
  go('use', ['DIM w$(3, 20)', 'w$(2) = "keyword"', 'a$ = "a keyword here"', 'IF INSTR(a$, w$(2)) = 3 THEN', 'PRINT "found"', 'ELSE', 'PRINT "no"', 'ENDIF', 'PRINT INSTR(w$(2), "word") + INSTR("x", "x") * 10'], ['found', '14']);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `${table.length} table rows x 4 shapes against indexOf, temporaries, 255 in 255, a string-array needle` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-instr');
