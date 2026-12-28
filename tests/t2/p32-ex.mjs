// P3.2 t2:p32-ex-<id>: the 27 manual `keys` and `session` examples (19 + 8) on LeapNext (images 'build', full machine, the editor drawing on the chip) against the oracle recorded from Leap's
// release ROM on the plain machine (out/baseline/examples.json, locked by examples.lock.json; tools/oracle-examples.mjs). Rows 0-23 of text (one shared decoder, tests/lib/t3.mjs leapScreenBold /
// leapScreen), the attributes and the pixel hash of rows 0-22 and of row 23 are compared EXACTLY (session steps: also ce, ve and the status). A difference is excused only through `classify`
// (tests/lib/classes.mjs) and each unit pins how many fields it may excuse (none here). Input as Leap's runner: key codes at IO_READ_KEY (the real native presses are t2:p32-ex-native).
import { exampleIds, exampleUnit } from '../lib/manual-ex.mjs';

// Owner, 2026-12-13 (docs/parts/P4.7b.md 15): ONE expected difference. expected_diffs.json is generated and these units do not read it, so it is named here.
// And (docs/parts/ramdisk-msg.md) a typed line that leaves the screen blank shows OK on row 23: the steps (from 0) listed in ok().
const ok = (...steps) => steps.flatMap((i) => [['rows[23]', '', 'OK'], ['attrs23', '38'.repeat(32), '07'.repeat(29) + '102008'],
  ['pixels23', '5341e6b2646979a70e57653007a1f310169421ec9bdd9f1a5648f75ade005af1', 'bd5b4afbe83b0ffcbeaa64dd132de5c283e7072cc6af73fd3372b47cb87c1924']].map(([f, want, got]) => ({ field: `s${i}.${f}`, want, got, reason: 'typed OK' })));
const EXPECTED = { 'guide.sess.1': ok(3), 'con.sess.1': ok(3), 'con.sess.2': ok(1, 3), 'con.sess.5': ok(0),
  'con.break.2': [{ field: 's1.status', want: 'OK', got: 'WAIT',
  reason: 'a message waits for a fresh key, so the BREAK press is no longer latched after its message; the record reads OK only because that latch was consumed by the next step\'s final key wait' }] };

// P4.10 (owner, 2026-12-14): the screens after a compile error from RUN, approved as expected differences (p410-screens.json; P4.12's indented lines: p412-screens.json names each field and both values).
const p410 = (ctx) => Object.assign({}, JSON.parse(Buffer.from(ctx.file('tests/t2/p410-screens.json')).toString('utf8')), JSON.parse(Buffer.from(ctx.file('tests/t2/p412-screens.json')).toString('utf8')));

export function cases() { return exampleIds().map((id) => `p32-ex-${id}`); }
export async function run(ctx, id) { const ex = id.slice('p32-ex-'.length); return exampleUnit(ctx, 'examples', ex, { expected: [...(EXPECTED[ex] ?? []), ...(p410(ctx)[ex] ?? [])] }); }
