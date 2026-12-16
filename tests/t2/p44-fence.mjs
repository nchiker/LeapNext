// P4.4 T2 t2:p44-fence: the phase fence (tests/lib/fence.mjs) faults a fetch that starts no instruction of the shown unit's listing, in bank H, bank 3 and bank 4 (P4.4-2: the editor), and passes the real starts.
// (Every other unit runs under the fence through the footprint recorder.) Planted: an address inside an instruction, and an address of one unit that is mid-instruction in the other.
import { pathToFileURL } from 'node:url';
import { starts, fenceFault, HOME_SRC, BANKS_SRC } from '../lib/fence.mjs';
import { standalone } from '../lib/standalone.mjs';

const MIN_BANK2 = 1000;   // P6.1: measured 1,069 starts in bank 2 (the line store)

export default async function run(ctx) {
  const bad = [];
  ctx.noMachine([ctx.images('build')]);
  const text = (f) => Buffer.from(ctx.file(f)).toString('latin1');
  const H = starts(text('out/build/home.lst')), B = starts(text('out/build/banks/3/bank.lst')), E = starts(text('out/build/banks/4/bank.lst')), N = starts(text('out/build/banks/2/bank.lst'));
  const units = [['bank H', H, B, (a) => fenceFault({ src: HOME_SRC }, a, a)], ['bank 3', B, H, (a) => fenceFault({ src: BANKS_SRC }, 3 * 0x2000 + a - 0x2000, a)],
    ['bank 4', E, H, (a) => fenceFault({ src: BANKS_SRC }, 4 * 0x2000 + a - 0x2000, a)],
    ['bank 2', N, H, (a) => fenceFault({ src: BANKS_SRC }, 2 * 0x2000 + a - 0x2000, a)]];   // P6.1 (bank-2 ruling): the line store
  const seen = [];
  for (const [name, own, other, fault] of units) {
    const mine = [...own].filter((a) => a >= 0x2000 && a <= 0x3FFF);
    if (mine.length < (name === 'bank 2' ? MIN_BANK2 : 500)) bad.push(`${name}: only ${mine.length} instruction starts`);
    for (const a of mine) if (fault(a)) { bad.push(`${name}: a real start $${a.toString(16)} faults`); break; }
    const inside = mine.map((a) => a + 1).find((a) => !own.has(a));
    if (inside === undefined || !fault(inside)) bad.push(`${name}: a fetch inside an instruction passes`);
    const wrong = [...other].find((a) => a >= 0x2000 && a <= 0x3FFF && !own.has(a));
    if (wrong === undefined || !fault(wrong)) bad.push(`${name}: the other unit's address passes`);
    seen.push(`${name}: ${mine.length} starts, planted $${inside?.toString(16)} and $${wrong?.toString(16)} fault`);
  }
  if (fenceFault({ src: HOME_SRC }, 0x1000, 0x1000) || fenceFault({ src: 'other' }, 0x2001, 0x2001)) bad.push('a fetch outside the fenced images faults');
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : seen.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44-fence');
