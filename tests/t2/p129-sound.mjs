// P12.9 t2:p129-sound (docs/parts/P12.9.md 2, 5): the SOUND stop rules on both chips. A stored run's end: a dying envelope is left, anything else gets volume 0; a tune keeps its voices unless it loops.
// Error, BREAK, RUN's start, BREAK in the editor and NEW: all silent. A typed line, a trapped error and CLEAR keep the sound. R7 of chip 1 is never written by any of these.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { peek, pressKeys } from '../../tools/machine.mjs';

const DIES = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9, 15]);
export default async function run(ctx) {
  const bad = [], k = kit(ctx), m = k.m;
  const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
  const vols = () => [k.ay1().slice(8, 11), k.ay2().slice(8, 11)];
  const pl = (n) => peek(m, k.S(n), 1)[0];
  const both = (r, v) => [`SOUND 1,${r},${v}`, `SOUND 2,${r},${v}`];
  const r7 = () => k.log1.filter((w) => w[0] === 7).length;
  const stored = (what, lines, err = 0) => { k.program(lines); k.clear(); k.run(); same(`${what}: error`, k.err(), err); same(`${what}: R7 writes on chip 1`, r7(), 0); };
  const done = () => k.dismiss();
  // 1. every shape, both chips: voice A on the envelope, B steady, C at 0
  for (let s = 0; s < 16; s++) {
    stored(`shape ${s}`, [...both(13, s), ...both(8, 16), ...both(9, 12), ...both(10, 0)]);
    const a = DIES.has(s) ? 16 : 0;
    same(`shape ${s}: volumes at the end`, vols(), [[a, 0, 0], [a, 0, 0]]);
    done();
  }
  // voices B and C on a dying and a repeating envelope (one shape a chip)
  stored('B and C', [...both(13, 9), ...both(9, 16), ...both(10, 16)]); same('B and C, dying', [vols()[0].slice(1), vols()[1].slice(1)], [[16, 16], [16, 16]]); done();
  stored('B and C repeating', [...both(13, 14), ...both(9, 16), ...both(10, 16)]); same('B and C, repeating', [vols()[0].slice(1), vols()[1].slice(1)], [[0, 0], [0, 0]]); done();
  const LOUD = [...both(13, 9), ...both(8, 16), ...both(9, 12), ...both(10, 15)];
  const SILENT = [[0, 0, 0], [0, 0, 0]], HELD = [[16, 12, 15], [16, 12, 15]];
  // 2. an error in a stored run and BREAK: all silent, the dying ones too
  stored('error', [...LOUD, 'x = 1 / 0'], 5); same('error', vols(), SILENT); done();
  k.program([...LOUD, 'FOR i = 1 TO 100000', 'NEXT i']); k.clear(); k.go(); k.frames(20); same('BREAK: held while running', vols(), HELD);
  k.breakKey(); same('BREAK', [k.err(), ...vols(), r7()], [66, ...SILENT, 0]); done();
  // 3. a typed line keeps; a compile error, CLEAR keep; RUN's start silences
  const typed = (line) => { k.type(line); k.key([32]); k.wait(); };
  const loud = () => typed(':' + LOUD.join(' : '));
  loud(); same('a typed line', vols(), HELD);
  typed(':PRINT ('); same('a compile error', vols(), HELD);
  typed(':CLEAR'); same('CLEAR', vols(), HELD);
  typed(':x = 1 / 0'); same('a typed line with an error', vols(), SILENT);
  k.program(['INPUT a$']); loud(); same('before RUN', vols(), HELD); k.clear(); k.run(); same('RUN starts silent', [...vols(), r7()], [...SILENT, 0]); k.enter(); k.enter();
  // 4. BREAK as the first key after a typed line (the run's own key wait) and at a message's wait (code review M1): no space before it
  const chord = [[0, 0], [7, 0]];
  const firstBreak = (what) => { k.clear(); pressKeys(m, chord, true); k.frames(6); pressKeys(m, chord, false); k.frames(6); same(what, [...vols(), r7()], [...SILENT, 0]); k.wait(); };
  k.type(':' + LOUD.join(' : ')); same('at the run\'s key wait', vols(), HELD); firstBreak('BREAK as the first key after a typed line');
  loud(); k.type(':PRINT ('); same('at a compile error\'s message', [k.cell('COMPILE_ERROR_CODE')[0] > 0, ...vols()], [true, ...HELD]); firstBreak('BREAK at a compile error\'s message');
  // 4b. BREAK in the editor, and NEW
  loud(); typed(':PLAY "c))"'); same('before BREAK at the prompt', [pl('PL_ON'), vols()[0]], [1, HELD[0]]);
  k.clear(); pressKeys(m, chord, true); k.frames(6); pressKeys(m, chord, false); k.frames(6); same('BREAK in the editor', [pl('PL_ON'), ...vols(), r7()], [0, ...SILENT, 0]);
  k.wait(); loud(); same('before NEW', vols(), HELD); k.clear(); k.type('NEW'); same('NEW', [...vols(), r7()], [...SILENT, 0]);
  // 5. a trapped error keeps both chips
  k.program([...LOUD, 'WHEN ERROR e', 'x = 1 / 0', 'ELSE', 'PRINT e', 'END WHEN', 'INPUT a$']); k.run(); same('a trapped error', vols(), HELD); k.enter(); same('and the end after it', vols(), [[16, 0, 0], [16, 0, 0]]); k.enter();
  // 6. tunes and SOUND 2 on the free voices 2 and 3
  const LONG = '"9cccccccccccccccccccccccc"';
  const free = (shape) => [`SOUND 2,13,${shape}`, 'SOUND 2,9,12', 'SOUND 2,10,16', 'SOUND 1,8,12'];
  const tune = () => [pl('PL_ON'), k.ay2()[8] > 0, ...k.ay2().slice(9, 11), k.ay1()[8]];
  stored('a tune without a loop', [`PLAY ${LONG}`, ...free(9)]); k.frames(3); same('no loop, a dying free voice', tune(), [1, true, 0, 16, 0]); done();
  stored('a tune without a loop, repeating', [`PLAY ${LONG}`, ...free(14)]); k.frames(3); same('no loop, a repeating free voice', tune(), [1, true, 0, 0, 0]); done();
  typed(':PLAY ""');
  stored('a looped tune', ['PLAY "c))"', ...free(9)]); same('a looped tune: the whole second chip', [pl('PL_ON'), k.sil(), k.ay1()[8]], [0, '255,0,0,0', 0]); done();
  // 7. a looped tune stopped by BREAK leaves PL_LOOP set: a later run with only a dying SOUND 2 keeps it
  k.program(['PLAY "c))"', 'FOR i = 1 TO 100000', 'NEXT i']); k.go(); k.frames(20); k.breakKey(); done();
  same('the control: PL_LOOP is stale', [pl('PL_ON'), pl('PL_LOOP')], [0, 1]);
  stored('after a stopped loop', ['SOUND 2,13,9', 'SOUND 2,8,16']); same('a dying SOUND 2 after a stopped looped tune', k.ay2()[8], 16); done();
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join(' | ') : 'both chips: 16 shapes, steady and zero voices at a run\'s end; error, BREAK, RUN, BREAK as the first key and at a message, BREAK in the editor, NEW silent; typed line, compile error, CLEAR, trapped error keep; tunes with and without a loop beside SOUND 2; a stale PL_LOOP; R7 of chip 1 never written' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p129-sound');
