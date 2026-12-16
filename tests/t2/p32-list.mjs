// P3.2 t2:p32-list-<case>: LIST cases (short, a wrapped long line, bold keywords, 30 lines, 60 lines to the page end, the second page, BREAK at the page end, empty) on LeapNext against the oracle
// Leap recorded on the plain machine (tools/p32-cases.json; the program is put in the line store, LIST is typed). Same procedure, decoder and rules as t2:p32-ex-*.
import { exampleUnit, wideUnit } from '../lib/manual-ex.mjs';

// P4.7a: the one case with a line of more than 32 characters, pinned in 64 columns (hand-checked).
const WIDE = { wrapped: { rows: ['PRINT "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND KEEPS', 'RUNNING ON AND ON FOREVER"', 'PRINT 1'], bold: [[0, 0, 5], [2, 0, 5]], red: [[0, 6, 58], [1, 0, 27]] } };

export function cases() { return ['short', 'wrapped', 'bold', '30', '60', '60-next', '60-break', 'empty'].map((c) => `p32-list-${c}`); }
// P6.1 (Opus, P6.1_cursor_ruling.md, nighttime rule 1): list-60-break, two pinned differences (attrs and pixels: the cursor cell at (0,0) and Leap's guard-row cell at (22,0); confinement proved:
// swapping cells 0 and 704 of the attrs gives Leap's, and cells (1,0)-(1,4) copied over (0,0)-(0,4) give Leap's pixel hash). Full values in p32-list-screens.json.
const screens = (ctx) => JSON.parse(Buffer.from(ctx.file('tests/t2/p32-list-screens.json')).toString('utf8'));
export async function run(ctx, id) { const c = id.slice('p32-list-'.length), w = WIDE[c]; return w ? wideUnit(ctx, 'cases', id.replace(/^p32-/, ''), w) : exampleUnit(ctx, 'cases', id.replace(/^p32-/, ''), { expected: screens(ctx)[`list-${c}`] ?? [] }); }
