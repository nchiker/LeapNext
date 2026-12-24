// P12.8b (docs/parts/P12.8b_sprites.md): the shared kit of the p128b units: the p123 kit (full machine, stored programs), a program held at a last INPUT, the live sprite records, and byte-patch mutants of banks 1 and 3.
import { kit as base, bankSym, runFrames, diskHost } from './p123.mjs';

export { bankSym, runFrames, diskHost };
export function kit(ctx, opts = {}) {
  const k = base(ctx, opts), v = k.m.added.video;
  const s16 = (lo, hi) => ((lo | (hi << 8)) << 16) >> 16;
  // sprite n's live record as [x, y, shape, flags]
  const rec = (n) => { const r = v.sprite(n, true); return [s16(r[0], r[1]), s16(r[2], r[3]), r[4], r[5]]; };
  // run a stored program that waits at its end; { rows, ce, ve }; done() leaves it
  const run = (lines) => { k.prog([...lines, 'INPUT q$']); k.go(); runFrames(k.m, 3); return { rows: k.rows(), ce: k.ce(), ve: k.ve() }; };
  const done = () => { k.key(13); k.end(); };
  return { ...k, v, rec, run, done };
}
// "DIM s(r, c)" and the assignments, one line a row
export const fill = (name, rows) => [`DIM ${name}(${rows.length}, ${rows[0].length})`, ...rows.map((r, i) => r.map((x, j) => `${name}(${i}, ${j}) = ${x}`).join(' : '))];
// PRINT of one row of the array, values separated by single spaces
export const show = (name, i, n) => `PRINT ${Array.from({ length: n }, (_, j) => `${name}(${i}, ${j})`).join('; " "; ')}`;
// patch(banks, ...) for kit(): find pat (null = any) once in the bank's [label, label + len) and write repl over it
export const patchBank = (bank, label, len, pat, repl) => (banks, home, ctx) => {
  const from = bank * 8192 + bankSym(ctx, bank, label) - 0x2000;
  for (let i = from; i <= from + len - pat.length; i++) if (pat.every((b, j) => b === null || banks[i + j] === b)) { repl.forEach((b, j) => { if (b !== null) banks[i + j] = b; }); return; }
  throw new Error(`mutant pattern not found after ${label}`);
};
