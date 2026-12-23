// P12.5b t1:p125b-close (size pick 3; size review section 3): CODE_CLOSE_X (bank 2) with 0, 3, 4, 5 and 20 B between EMIT_PTR and the line map. Under CODE_FAR_JMP (4) it sets error 55 and writes nothing; from 4 B up
// it writes JMP [$8000][next], fills the rest up to the map with opcode 34 (never the map itself), moves to the next bank and writes its trailer [$FF][1][line].
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { bankBytes, poke, peek, w16 } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig3(ctx), { m, S, b, K, STUB } = R;
  const at = ctx.sym('file:out/build/banks/2/bank.sym', 'CODE_CLOSE_X'), far = S('FARCALL');
  const w = (n, v) => poke(m, S(n), [v & 255, v >> 8]);
  for (const room of [0, 3, 4, 5, 20]) {
    R.call3('COMPILER_INIT');   // releases the last pass's bank; a fresh chain: trailer $FF, slot 4 shows the first bank
    const head = b('CODE_HEAD'), top = S('CODE_MAP_TOP'), lm = top - 6, emit = lm - room;
    const lo = emit - 0x8000 - 2;   // two bytes before EMIT_PTR, then the room, then the map
    const sentinel = [0xAA, 0xAA, ...Array(room).fill(0xBB), 1, 2, 3, 4, 5, 6];
    R.call3('CMAP_E');
    poke(m, 0x8000 + lo, sentinel);
    w('EMIT_PTR', emit); w('LM_PTR', lm); w('LEX_LINE', 7); poke(m, S('COMPILE_ERROR_CODE'), [0]);
    poke(m, STUB, [0xCD, far & 255, far >> 8, 2, at & 255, at >> 8, 0xC9]);
    K.call(STUB, {}, { maxInstr: 10_000_000 });
    const err = b('COMPILE_ERROR_CODE'), old = Array.from(bankBytes(m, head).subarray(lo, lo + sentinel.length));
    const map = old.slice(2 + room);
    if (map.join() !== '1,2,3,4,5,6') bad.push(`room ${room}: the map bytes are ${map}`);
    if (old[0] !== 0xAA || old[1] !== 0xAA) bad.push(`room ${room}: wrote below EMIT_PTR`);
    if (room < 4) {
      if (err !== 55) bad.push(`room ${room}: error ${err}, want 55`);
      if (old.slice(2, 2 + room).some((x) => x !== 0xBB)) bad.push(`room ${room}: bytes written ${old.slice(2, 2 + room)}`);
      if (b('EMIT_IDX') !== 0) bad.push(`room ${room}: moved to the next bank`);
    } else {
      const next = bankBytes(m, head)[0x1FFC], want = [6, 0, 0x80, next, ...Array(room - 4).fill(34)];
      if (err !== 0) bad.push(`room ${room}: error ${err}`);
      if (old.slice(2, 2 + room).join() !== want.join()) bad.push(`room ${room}: ${old.slice(2, 2 + room)}, want ${want}`);
      const nb = Array.from(bankBytes(m, next).subarray(0x1FFC, 0x2000));
      if (next === 0xFF || b('EMIT_BANK') !== next || b('EMIT_IDX') !== 1 || nb.join() !== '255,1,7,0') bad.push(`room ${room}: next ${next}, EMIT_BANK ${b('EMIT_BANK')}, IDX ${b('EMIT_IDX')}, trailer ${nb}`);
      if (w16(m, S('EMIT_PTR')) !== 0x8000 || w16(m, S('LM_PTR')) !== top) bad.push(`room ${room}: EMIT_PTR/LM_PTR not reset`);
    }
    notes.push(`${room} B: ${err ? 'error ' + err : 'closed'}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join(', ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p125b-close');
