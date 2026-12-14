// P3.2 t2:p32-ex-<id>: the 27 manual `keys` and `session` examples (19 + 8) on LeapNext (images 'build', full machine, the editor drawing on the chip) against the oracle recorded from Leap's
// release ROM on the plain machine (out/baseline/examples.json, locked by examples.lock.json; tools/oracle-examples.mjs). Rows 0-23 of text (one shared decoder, tests/lib/t3.mjs leapScreenBold /
// leapScreen), the attributes and the pixel hash of rows 0-22 and of row 23 are compared EXACTLY (session steps: also ce, ve and the status). A difference is excused only through `classify`
// (tests/lib/classes.mjs) and each unit pins how many fields it may excuse (none here). Input as Leap's runner: key codes at IO_READ_KEY (the real native presses are t2:p32-ex-native).
import { exampleIds, exampleUnit } from '../lib/manual-ex.mjs';

// Owner, 2026-12-13 (docs/parts/P4.7b.md 15): ONE expected difference. expected_diffs.json is generated and these units do not read it, so it is named here.
const EXPECTED = { 'con.break.2': [{ field: 's1.status', want: 'OK', got: 'WAIT',
  reason: 'a message waits for a fresh key, so the BREAK press is no longer latched after its message; the record reads OK only because that latch was consumed by the next step\'s final key wait' }] };

export function cases() { return exampleIds().map((id) => `p32-ex-${id}`); }
export async function run(ctx, id) { const ex = id.slice('p32-ex-'.length); return exampleUnit(ctx, 'examples', ex, { expected: EXPECTED[ex] ?? [] }); }
