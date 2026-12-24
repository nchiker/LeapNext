// Night fixes code review M2, t2:fix-keypoll: a key the interrupt accepts while B4_KEYPOLL runs is not lost. B4_KEYPOLL is called with "a" latched; at each instruction boundary in turn, if interrupts are on there, the
// interrupt's writes for "n" are made (KBD_LASTK, KBD_REPEAT, KBD_KEYHIT). Afterwards "n" must be in the ring or still latched ("a" may be overwritten only before the latch is taken: the interrupt keeps one key).
import { pathToFileURL } from 'node:url';
import { fileKit, textKit, homeShown, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [];
  const POLL = ctx.sym('file:out/build/banks/4/bank.sym', 'B4_KEYPOLL');
  const m = ctx.machine('full', { images: 'build' }); fileKit(m, SY).boot();
  const T = textKit(m, S), byte = (n) => peek(m, S(n))[0];
  const STUB = 0xF940, END = POLL + 0x60;   // CALL FARCALL / DB 4 / DW B4_KEYPOLL / RET
  poke(m, STUB, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 4, POLL & 255, POLL >> 8, 0xC9]);
  // an instruction of bank 4's poll (the boundaries counted); HOME has other code at these addresses
  const inPoll = (pc) => pc >= POLL && pc < END && !homeShown(m);
  // one call with "a" latched and an empty ring; at = the boundary number where "n" arrives (-1: never)
  const once = (at, queued) => {
    poke(m, S('KQ_BUF'), [...Buffer.from('x'.repeat(queued))]); poke(m, S('KQ_R'), [0]); poke(m, S('KQ_W'), [queued]);
    poke(m, S('KBD_LASTK'), [97]); poke(m, S('KBD_REPEAT'), [35]); poke(m, S('KBD_KEYHIT'), [1]);
    let sent = false, n = 0;
    T.call(STUB, {}, { iff: 1, each: (k, pc) => { if (inPoll(pc) && n++ === at && m.cpu.state.iff1) { sent = true; poke(m, S('KBD_LASTK'), [110]); poke(m, S('KBD_REPEAT'), [35]); poke(m, S('KBD_KEYHIT'), [1]); } } });
    const r = byte('KQ_R'), w = byte('KQ_W'), ring = peek(m, S('KQ_BUF'), w);
    let keys = String.fromCharCode(...ring.slice(r, w));
    if (byte('KBD_KEYHIT')) keys += String.fromCharCode(byte('KBD_LASTK'));
    return { sent, keys: keys.slice(queued), steps: n };
  };
  let both = 0, tried = 0;
  for (const queued of [0, 1]) {
    const clean = once(-1, queued);
    if (clean.keys !== 'a') bad.push(`ring of ${queued}, no second key: "${clean.keys}", want "a"`);
    for (let at = 0; at < clean.steps; at++) {
      const r = once(at, queued);
      if (!r.sent) continue;
      tried++;
      if (r.keys === 'an') both++;
      else if (r.keys !== 'n') bad.push(`ring of ${queued}, "n" at instruction ${at}: kept "${r.keys}", want "an" or "n"`);
    }
  }
  if (tried < 20 || both < 4) bad.push(`only ${tried} boundaries tried, ${both} with both keys: the test proves nothing`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `a second key at each of ${tried} boundaries of B4_KEYPOLL is never lost (${both} keep both)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-keypoll');
