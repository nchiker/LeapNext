// P3.2 t2:p32-edit-<case>: typed editing cases (tools/p32-cases.json: type, wrap at 32 columns, insert, DELETE, delete line, insert line, up/down, left/right, ENTER in the middle, bold keywords,
// LINE n/m, a message then the cursor, a long program view) on LeapNext against the oracle Leap recorded on the plain machine. Same procedure, decoder and rules as t2:p32-ex-*.
import { exampleUnit, wideUnit } from '../lib/manual-ex.mjs';

// P4.7a: the one case with a line of more than 32 characters, pinned in 64 columns (hand-checked: the break is at the last space in the first 64 characters; the cursor follows the closing quote).
const WIDE = { wrap: { rows: ['PRINT "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG AND KEEPS', 'RUNNING ON AND ON"'], cursor: '1,18' } };   // no bold span: this is the line being edited, which is drawn plain

export function cases() { return ['type', 'wrap', 'insert', 'delete', 'delline', 'insline', 'updown', 'leftright', 'enter-mid', 'bold', 'linenm', 'error-message', 'error-cursor', 'error-then-key', 'long', 'long-up'].map((c) => `p32-edit-${c}`); }
export async function run(ctx, id) { const w = WIDE[id.slice('p32-edit-'.length)]; return w ? wideUnit(ctx, 'cases', id.replace(/^p32-/, ''), w) : exampleUnit(ctx, 'cases', id.replace(/^p32-/, '')); }
