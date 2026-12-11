// P3.2 t2:p32-edit-<case>: typed editing cases (tools/p32-cases.json: type, wrap at 32 columns, insert, DELETE, delete line, insert line, up/down, left/right, ENTER in the middle, bold keywords,
// LINE n/m, a message then the cursor, a long program view) on LeapNext against the oracle Leap recorded on the plain machine. Same procedure, decoder and rules as t2:p32-ex-*.
import { exampleUnit } from '../lib/manual-ex.mjs';

export function cases() { return ['type', 'wrap', 'insert', 'delete', 'delline', 'insline', 'updown', 'leftright', 'enter-mid', 'bold', 'linenm', 'error-message', 'error-cursor', 'error-then-key', 'long', 'long-up'].map((c) => `p32-edit-${c}`); }
export async function run(ctx, id) { return exampleUnit(ctx, 'cases', id.replace(/^p32-/, '')); }
