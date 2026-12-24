// Night fixes J, t2:fix-nosprite: a chip without sprites refuses questions $83 / $84 ($52 bit 0) and leaves the old answer bytes; TOUCH and HIT are then 0. The board is stood in for by the ROM's question number
// patched to one the lab chip does not know (the lab chip then does what the refusal does: status bit 0, the answers unchanged), after a real question has left non-zero answers.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p71.mjs';

// question number q of bank 5 (ld a,q : out ($2F),a) becomes $8F, a number no chip knows
const refuse = (q) => (banks) => {
  const at = [];
  for (let i = 5 * 8192; i < 6 * 8192 - 3; i++) if (banks[i] === 0x3E && banks[i + 1] === q && banks[i + 2] === 0xD3 && banks[i + 3] === 0x2F) at.push(i);
  if (at.length !== 1) throw new Error(`question ${q}: ${at.length} places`);
  banks[at[0] + 1] = 0x8F;
};
const TWO = ['PAPER 7 : CLS', 'SPRITE 0, 100, 50, 1 : SPRITE 1, 100, 50, 1', 'SPRITE 8, 200, 50, 1 : SPRITE 9, 200, 50, 1', 'PAUSE 2'];
const SHAPE = ['PAPER 0 : CLS : INK 2 : BLOCK 0, 0, 15, 15', 'GRAB 1, 0, 0'];

export default async function run(ctx) {
  const bad = [];
  const ask = (tag, patch, lines, names, want) => {
    const k = kit(ctx, { patch });
    k.program([...SHAPE, ...TWO, ...lines, 'PAPER 7 : BRIGHT 0 : INK 0 : CLS', ...names.map((n) => `PRINT ${n}`), 'INPUT z$']); k.run();
    const got = k.text().map((r) => r.trim()).filter((r) => /^\d+$/.test(r)).slice(0, names.length).join(' ');
    if (got !== want) bad.push(`${tag}: ${got || '(none), error ' + k.cell('VM_ERROR_CODE')[0]} want ${want}`);
  };
  ask('the chip answers', null, ['a = TOUCH(0) : b = HIT(0, 1) : c = TOUCH(8)'], ['a', 'b', 'c'], '1 1 1');
  ask('HIT refused, after TOUCH left answers', refuse(0x84), ['a = TOUCH(0) : b = HIT(0, 1) : c = HIT(0, 63)'], ['a', 'b', 'c'], '1 0 0');
  ask('TOUCH refused, after HIT left answers', refuse(0x83), ['a = HIT(0, 1) : b = TOUCH(0) : c = TOUCH(1) : d = TOUCH(8)'], ['a', 'b', 'c', 'd'], '1 0 0 0');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'a refused question $83 or $84 answers 0 whatever the answer bytes hold; an accepted one answers as before' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-nosprite');
