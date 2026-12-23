// P6.2b t1:p62b-ops (docs/parts/P6.2b.md 6.2, 3.2): each wide opcode against its narrow twin on the same values. A body of statements (INT, float, negative, string up to 255 chars, 1-D / 2-D / float / string
// array elements, FOR with step and down step, a PROC parameter, INPUT of a number and a string) is run with its names at wide ids (252 = h 1 lo 0, 251, 503 = h 1 lo 251, 504, 903 numbers and strings;
// arrays 255, 256, 4,092 (the last id a 2-array program can reach below the 4,095 cap)) and with the same names at narrow ids; the screens must be equal. The value and the temp index never exceed one byte (the screen is the proof: no wrong result at id 252 = lo 0).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill, sfill, dimfill } from '../lib/p62b.mjs';

// the body: T (a number), U (another), S$ (a string), A (a 1-D array), B (a 2-D array), C$ (a string array) are the names under test
const body = [
  'T = 1234: U = -56: PRINT T; U; T + U; T * U',
  'T = 3.25: U = T / 4: PRINT T; U; INT(T)',
  'T = 32767: T = T + 1: PRINT T',
  'S$ = "abc": S$ = S$ + S$ + "!": PRINT S$; LEN(S$)',
  'S$ = "": FOR k = 1 TO 255: S$ = S$ + "x": NEXT k: PRINT LEN(S$)',
  'DIM A(6): FOR k = 0 TO 5: A(k) = k * 3.5: NEXT k: PRINT A(0); A(3); A(5)',
  'DIM B(4, 5): B(1, 2) = 7: B(2, 3) = -2: PRINT B(1, 2); B(2, 3); B(0, 0)',
  'DIM C$(5, 8): C$(2) = "two": C$(3) = "three": PRINT C$(2); C$(3); LEN(C$(1))',
  'FOR T = 10 TO 1 STEP -3: PRINT T;: NEXT T: PRINT',
  'FOR T = 1 TO 2 STEP 0.5: U = U + T: NEXT T: PRINT U',
];
const defs = [];
const CASES = [['T', 'U', 'S$', 'A', 'B', 'C$']];

export default async function run(ctx) {
  const bad = [], notes = [];
  const sub = (str, nm) => str.replace(/\bT\b/g, nm.T).replace(/\bU\b/g, nm.U).replace(/\bS\$/g, nm.S).replace(/\bA\(/g, nm.A + '(').replace(/\bB\(/g, nm.B + '(').replace(/\bC\$\(/g, nm.C + '(').replace(/\bk\b/g, nm.k);
  const prog = (nm, nums, strs, arrs, sarrs) => [...fill(nums), ...sfill(strs), ...dimfill(arrs, 1), ...sarrs, ...defs.map((x) => sub(x, nm)), ...body.map((x) => sub(x, nm)), 'END'];
  // the narrow twin: names at ids 0..5 (no filler); the wide runs put the same logical names at the edge ids
  const rows = (lines) => { const s = session(ctx); s.F.setProgram(lines); const r = s.run(); return `${s.byte('COMPILE_ERROR_CODE')}/${s.byte('VM_ERROR_CODE')}/${r.join('|').replace(/LINE \d+/g, 'LINE n')}`; };
  const narrow = rows([...defs.map((x) => sub(x, { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' })), ...body.map((x) => sub(x, { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' })), 'END']);
  if (!/^0\/0\//.test(narrow) || narrow.length < 60) bad.push(`the narrow twin did not run: ${narrow.slice(0, 80)}`);
  for (const id of [251, 252, 253, 503, 504, 903]) {   // 903 (h 3), was 1,003: PLAY's 800 B below the run tables (P12.4, RT_FLOOR) leave 1,003 numbers and the 2-D arrays out of memory
    // numbers T, U, k at ids id, id+1, id+2 (after `id` fillers); strings / arrays at their own edge ids
    const nm = { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' };
    const lines = [...fill(id, 'f'), ...sfill(id, 'g'), ...dimfill(Math.min(id + 4, 4094), 1, 'h'), ...defs.map((x) => sub(x, nm)), ...body.map((x) => sub(x, nm)), 'END'];
    // the fillers must come first; the first body statement then creates tn at id `id`
    const got = rows(lines);
    if (got !== narrow) bad.push(`ids ${id}: "${got.slice(0, 90)}" want "${narrow.slice(0, 90)}"`);
  }
  // arrays at the edge ids 255, 256 and 4,094 (numbers at 0..2)
  for (const na of [255, 256, 4092]) {
    const nm = { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' };
    const lines = [...dimfill(na, 1, 'h'), ...defs.map((x) => sub(x, nm)), ...body.map((x) => sub(x, nm)), 'END'];
    const got = rows(lines);
    if (got !== narrow) bad.push(`array ids from ${na}: "${got.slice(0, 90)}" want "${narrow.slice(0, 90)}"`);
  }
  // ---- code review M2: the families the first block does not reach, each against its narrow twin: a wide string array (load, store, a DIM$ truncation), DIMN of a wide array, a wide re-DIM, a wide PROC
  // parameter, error 10 for a wide array that was never DIM'd, and a completed INPUT of a wide number and a wide string (typed keys). The names P (number), Q$ (string), W (array), X$ (string array) sit at the
  // edge ids: numbers / strings 252 and 503, arrays and string arrays 255 and 256 (fillers f / g / h / j before them).
  const body2 = [
    'P = 7: Q$ = "qq"',
    'DIM X$(5, 4): X$(1) = "abcdefgh": X$(2) = "xy": PRINT X$(1); X$(2); LEN(X$(1)); LEN(X$(3))',
    'DIM W(3, 4): W(2, 3) = 8.5: W(1, 1) = -1: PRINT W(2, 3); W(1, 1); W(0, 0)',
    'FOR k = 1 TO 2',
    'DIM V(4)',
    'PRINT V(1);',
    'V(1) = 9',
    'NEXT k',
    'PRINT V(1)',
    'CALL pp(5)',
    'IF 0 THEN',
    'DIM Z(3)',
    'ENDIF',
    'PRINT Z(1)',
    'END',
    'PROC pp(P):',
    'PRINT P * 2; P',
    'ENDP',
  ];
  const sub2 = (str, nm) => str.replace(/\bP\b/g, nm.P).replace(/\bQ\$/g, nm.Q).replace(/\bX\$/g, nm.X).replace(/\bW\b/g, nm.W).replace(/\bV\b/g, nm.V).replace(/\bk\b/g, nm.k).replace(/\bZ\b/g, nm.Z).replace(/\bpp\b/g, 'pp');
  const nmN = { P: 'pn', Q: 'qn$', X: 'xn$', W: 'wn', V: 'vn', Z: 'zn', k: 'kn' };   // (a re-DIM in one program is compile error 38; a re-DIM at run time, in a loop, clears the array)
  const narrow2 = rows(body2.map((x) => sub2(x, nmN)));
  if (!/^0\/10\/.*(abc|xy)/.test(narrow2)) bad.push(`the second narrow twin did not run as designed (error 10 at the end expected): ${narrow2.slice(0, 120)}`);
  const sj = (n, pre) => Array.from({ length: n }, (_, i) => `DIM ${pre}${i}$(1, 2)`);
  for (const [nn, na] of [[252, 255], [503, 256], [504, 600]]) {
    const lines = [...fill(nn, 'f'), ...sfill(nn, 'g'), ...dimfill(na - 1, 1, 'h'), ...sj(na, 'j'), ...body2.map((x) => sub2(x, nmN))];   // pn / qn$ at id nn, wn / vn at ids na.., xn$ at id na
    const got = rows(lines);
    if (got !== narrow2) bad.push(`second block, ids ${nn}/${na}: "${got.slice(0, 100)}" want "${narrow2.slice(0, 100)}"`);
  }
  // a completed INPUT of a wide number and a wide string through typed keys, against the narrow twin
  { const inRows = (pre) => {
      const s = session(ctx);
      s.F.setProgram([...pre, 'INPUT pn', 'INPUT qn$', 'PRINT pn * 2; qn$; LEN(qn$)', 'END']);
      s.F.type('RUN'); s.key(52, 50, 13); s.key(0x68, 0x69, 13);
      return s.F.rows().map((r) => r.trim()).filter(Boolean).join('|').replace(/^.*?(84)/, '$1');
    };
    const a = inRows([]), b = inRows([...fill(300, 'f'), ...sfill(300, 'g')]);
    if (!/84hi2/.test(a)) bad.push(`INPUT narrow twin printed "${a}" (want 84hi2)`);
    if (a !== b) bad.push(`INPUT of a wide number and string: "${b}", narrow "${a}"`); }
  notes.push('wide string array (load, store, DIM$ truncation), DIMN, re-DIM, PROC parameter, error 10 for an un-DIMmed wide array and a completed wide INPUT equal their narrow twins');
  notes.push(`the 11 wide opcode families equal the narrow twin (${narrow.length} chars of screen) at ids 251 / 252 / 253 / 503 / 504 / 903 and arrays 255 / 256 / 4,092`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-ops');
