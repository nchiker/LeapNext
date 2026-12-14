// P3.2 t2:p32-list-<case>: LIST cases (short, a wrapped long line, bold keywords, 30 lines, 60 lines to the page end, the second page, BREAK at the page end, empty) on LeapNext against the oracle
// Leap recorded on the plain machine (tools/p32-cases.json; the program is put in the line store, LIST is typed). Same procedure, decoder and rules as t2:p32-ex-*.
import { exampleUnit, wideUnit } from '../lib/manual-ex.mjs';

// P4.7a: the one case with a line of more than 32 characters, pinned in 64 columns (hand-checked).
const WIDE = { wrapped: { rows: ['PRINT "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND KEEPS', 'RUNNING ON AND ON FOREVER"', 'PRINT 1'], bold: [[0, 0, 5], [2, 0, 5]], red: [[0, 6, 58], [1, 0, 27]] } };

export function cases() { return ['short', 'wrapped', 'bold', '30', '60', '60-next', '60-break', 'empty'].map((c) => `p32-list-${c}`); }
export async function run(ctx, id) { const w = WIDE[id.slice('p32-list-'.length)]; return w ? wideUnit(ctx, 'cases', id.replace(/^p32-/, ''), w) : exampleUnit(ctx, 'cases', id.replace(/^p32-/, '')); }
