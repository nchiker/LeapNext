// P2.1: GFX_SET_MODE is mode 0 only (the MODE 1 refusal, .highres and .clear_highres are gone). Called with A = 0, 1, 2 on a full machine: port $FF mode bits 0, GFX_MODE 0, and the
// colour area $6000-$77FF is not touched (the old .clear_highres cleared it). Lifetime: P3.3 (the new MODE) replaces this unit.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, callRoutine } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, problems = [];
  if (runUntil(m, [S.get('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  poke(m, 0xFE00, [0x18, 0xFE]);
  for (const a of [0, 1, 2]) {
    poke(m, 0x6000, Array.from({ length: 0x1800 }, (_, i) => (i * 7 + a + 1) & 0xFF));
    const before = Uint8Array.from(peek(m, 0x6000, 0x1800));
    callRoutine(m, S.get('GFX_SET_MODE'), { retTo: 0xFE00 }); st.a = a;
    if (runUntil(m, [0xFE00], { maxInstr: 100_000 }).status !== 'HIT') { problems.push(`A=${a}: GFX_SET_MODE did not return`); continue; }
    const port = peek(m, S.get('PORT_FF_SHADOW'))[0], mode = peek(m, S.get('GFX_MODE'))[0], after = peek(m, 0x6000, 0x1800);
    if ((port & 7) !== 0) problems.push(`A=${a}: port $FF shadow is $${port.toString(16)}, mode bits not 0`);
    if (mode !== 0) problems.push(`A=${a}: GFX_MODE is ${mode}`);
    if (!before.every((b, i) => b === after[i])) problems.push(`A=${a}: $6000-$77FF changed`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : 'GFX_SET_MODE with A = 0, 1, 2: mode bits 0, GFX_MODE 0, $6000-$77FF untouched' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-mode0-only');
