// P12.7 (docs/parts/P12.7.md): the shared kit of the p127 units (user windows): the p128b kit (full machine, stored programs, byte-patch mutants) with the chip's window records, the screen's text and pixels.
import { kit as base, bankSym, runFrames, diskHost, patchBank } from './p128.mjs';
import { chipText, chipWide, chipReg } from '../../tools/machine.mjs';

export { bankSym, runFrames, diskHost, patchBank };
export function kit(ctx, opts = {}) {
  const k = base(ctx, opts), m = k.m;
  // the chip's record of window n (1-6) as the program numbers it, and record 0 (the screen's saved state)
  const rec = (n) => [...m.added.video.windowRecord(n ? n + 1 : 0)];
  const rect = (n) => rec(n).slice(0, 4);
  const screen = () => chipText(m);                       // 24 rows of 32 (modes 1-2), trailing blanks cut
  const pix = (x, y) => chipWide(m).pixel(x, y);
  const cell = (row, col) => chipWide(m).cell(row, col);
  const sel = () => chipReg(m, 0x53);
  const state = () => ({ cur: k.byte('UW_CUR'), open: k.byte('UW_OPEN'), pr: [k.byte('PR_COLS'), k.byte('PR_ROWS')], pos: [k.byte('VM_OUTPUT_ROW'), k.byte('VM_OUTPUT_COL')] });
  // columns [c, c + w) of the rows [r, r + h) of the screen's text, trailing blanks cut
  const box = (c, r, w, h) => { const s = screen(); return Array.from({ length: h }, (_, i) => (s[r + i] ?? '').padEnd(32).slice(c, c + w).trimEnd()); };
  // run a stored program that waits at its end (no screen text read, so any mode); done() leaves it
  const run = (lines) => { k.prog([...lines, 'INPUT q$']); k.go(); runFrames(m, 3); return { ce: k.ce(), ve: k.ve() }; };
  return { ...k, run, rec, rect, screen, pix, cell, sel, state, box };
}
export const checker = () => {
  const bad = [];
  return { bad, is: (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }, result: (detail) => ({ pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : detail }) };
};
// patch a byte pattern found once after label in HOME (label from home.sym)
export const patchHome = (label, len, pat, repl) => (banks, home, ctx, S) => {
  const from = S(label);
  for (let i = from; i <= from + len - pat.length; i++) if (pat.every((b, j) => b === null || home[i + j] === b)) { repl.forEach((b, j) => { if (b !== null) home[i + j] = b; }); return; }
  throw new Error(`mutant pattern not found after ${label}`);
};
