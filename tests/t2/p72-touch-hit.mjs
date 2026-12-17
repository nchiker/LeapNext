// P7.2 t2:p72-touch-hit: TOUCH 0-3 within two frames, the other sprites' bits kept, MODE clears them; HIT only with both shown; a BRIGHT paper is background; 16 colours.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p71.mjs';

const MAKE = ['PAPER 0 : CLS : INK 2 : BLOCK 0, 0, 15, 15', 'GRAB 1, 0, 0', 'PAPER 7 : CLS'];

export default async function run(ctx) {
  const bad = [];
  // the program leaves its answers in a, b, ... and prints them on a cleared screen
  const ask = (tag, lines, names, want) => {
    const k = kit(ctx);
    k.program([...lines, 'PAPER 7 : BRIGHT 0 : INK 0 : CLS', ...names.map((n) => `PRINT ${n}`), 'INPUT z$']); k.run();
    const got = k.text().map((r) => r.trim()).filter((r) => /^\d+$/.test(r)).slice(0, names.length).join(' ');
    if (got !== want) bad.push(`${tag}: ${got || '(none), error ' + k.cell('VM_ERROR_CODE')[0]} want ${want}`);
  };
  ask('alone and pairs', [...MAKE,
    'SPRITE 0, 100, 50, 1 : PAUSE 2 : a = TOUCH(0)',
    'SPRITE 1, 108, 50, 1 : PAUSE 2 : b = HIT(0, 1) : c = HIT(1, 0)',
    'MOVE 1, 200, 50 : PAUSE 2 : d = HIT(0, 1)',
    'e = TOUCH(0) : f = TOUCH(0) : g = TOUCH(1) : h = TOUCH(1)',
  ], [...'abcdefgh'], '0 1 1 0 1 0 1 0');
  ask('picture and both', [...MAKE,
    'INK 2 : BLOCK 96, 40, 140, 80',
    'SPRITE 0, 100, 50, 1 : PAUSE 2 : a = TOUCH(0)',
    'SPRITE 1, 108, 50, 1 : PAUSE 2 : b = TOUCH(0)',
    'HIDE 1 : c = HIT(0, 1) : HIDE 0 : d = HIT(0, 0) : SHOW 0 : e = HIT(0, 0) : f = HIT(0, 63)',
  ], [...'abcdef'], '2 3 0 0 1 0');
  ask('MODE clears the held bits', [...MAKE,
    'SPRITE 0, 100, 50, 1 : SPRITE 1, 108, 50, 1 : PAUSE 2 : a = TOUCH(1)',
    'MODE 2 : b = TOUCH(0)',
  ], ['a', 'b'], '1 0');
  ask('BRIGHT paper', [...MAKE, 'BRIGHT 1 : PAPER 6 : CLS', 'SPRITE 0, 100, 50, 1 : PAUSE 2 : a = TOUCH(0)'], ['a'], '0');
  ask('16 colours', ['MODE 1', ...MAKE, 'BRIGHT 1 : PAPER 6 : CLS', 'SPRITE 0, 100, 50, 1 : PAUSE 2 : a = TOUCH(0)', 'INK 2 : BLOCK 96, 40, 140, 80 : PAUSE 2 : b = TOUCH(0)'], ['a', 'b'], '0 2');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'TOUCH none, sprite, picture, both; untold bits kept and MODE clears them; HIT needs both shown; BRIGHT paper and 16 colours' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-touch-hit');
