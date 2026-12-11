// P3.2 t2:p32-list-<case>: LIST cases (short, a wrapped long line, bold keywords, 30 lines, 60 lines to the page end, the second page, BREAK at the page end, empty) on LeapNext against the oracle
// Leap recorded on the plain machine (tools/p32-cases.json; the program is put in the line store, LIST is typed). Same procedure, decoder and rules as t2:p32-ex-*.
import { exampleUnit } from '../lib/manual-ex.mjs';

export function cases() { return ['short', 'wrapped', 'bold', '30', '60', '60-next', '60-break', 'empty'].map((c) => `p32-list-${c}`); }
export async function run(ctx, id) { return exampleUnit(ctx, 'cases', id.replace(/^p32-/, '')); }
