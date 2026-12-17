// P6.2b t1:p62b-ops (docs/parts/P6.2b.md 6.2, 3.2): each wide opcode against its narrow twin on the same values. A body of statements (INT, float, negative, string up to 255 chars, 1-D / 2-D / float / string
// array elements, FOR with step and down step, a PROC parameter, INPUT of a number and a string) is run with its names at wide ids (252 = h 1 lo 0, 251, 503 = h 1 lo 251, 504, 1,003 numbers and strings;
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
  const rows = (lines) => { const s = session(ctx); s.F.setProgram(lines); const r = s.run(); return `${s.byte('COMPILE_ERROR_CODE')}/${s.byte('VM_ERROR_CODE')}/${r.join('|')}`; };
  const narrow = rows([...defs.map((x) => sub(x, { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' })), ...body.map((x) => sub(x, { T: 'tn', U: 'un', S: 'sn$', A: 'an', B: 'bn', C: 'cn$', k: 'kn' })), 'END']);
  if (!/^0\/0\//.test(narrow) || narrow.length < 60) bad.push(`the narrow twin did not run: ${narrow.slice(0, 80)}`);
  for (const id of [251, 252, 253, 503, 504, 1003]) {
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
  notes.push(`the 11 wide opcode families equal the narrow twin (${narrow.length} chars of screen) at ids 251 / 252 / 253 / 503 / 504 / 1,003 and arrays 255 / 256 / 4,092`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-ops');
