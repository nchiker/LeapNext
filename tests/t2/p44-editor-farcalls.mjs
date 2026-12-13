// P4.4-2 T2 t2:p44-editor-farcalls (note step 4; PLAN 6.2): the editor is bank 4 and the shell is bank H, so typing and LIST cross the gate. The far calls with a bank switch (fetches at FARCALL_FAR)
// are counted per frame (the FRAMES cell) while a 20-line program is typed and edited (keys, cursor moves, delete) and while it is LISTed: no frame may hold more than 100.
// P4.4-2 code review H1: one typed character on that full screen must take the editor's fast redraw (V2_FAST_REDRAW in bank 4): under one frame and under 20 far calls from the key to the next key wait.
// A full-screen redraw per key (the define missing) spreads its calls over many frames and passes the ceiling above.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, runUntil, watchFetches, w16, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const CEILING = 100, KEY_TICKS = 469_504, KEY_CALLS = 20;   // one frame

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
  F.boot();
  let perFrame = new Map(), total = 0;
  watchFetches(m, [S('FARCALL_FAR')], () => { const f = w16(m, S('FRAMES')); perFrame.set(f, (perFrame.get(f) ?? 0) + 1); total++; });
  const phase = (what, fn) => {
    perFrame = new Map(); total = 0;
    fn();
    const max = Math.max(0, ...perFrame.values());
    if (total === 0) bad.push(`${what}: no far call was counted`);
    if (max > CEILING) bad.push(`${what}: ${max} far calls in one frame (ceiling ${CEILING})`);
    notes.push(`${what}: ${total} far calls in ${perFrame.size} frames, most in one frame ${max}`);
  };
  const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 200_000_000 }); if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  const lines = Array.from({ length: 20 }, (_, i) => `a${i} = ${i} * 100 + 12345 : PRINT a${i}, "line ${i}"`);
  phase('typing 20 lines', () => { for (const l of lines) keys([...Buffer.from(l, 'latin1'), 13]); });
  { total = 0; const t0 = ticks(m); keys([120]); const took = ticks(m) - t0;
    if (took >= KEY_TICKS || total >= KEY_CALLS || total === 0) bad.push(`one typed character on a full screen: ${took} ticks, ${total} far calls (under ${KEY_TICKS} and ${KEY_CALLS})`);
    notes.push(`one typed character: ${took} ticks, ${total} far calls`);
    keys([S('KEY_DELETE')]); }
  // UP and DOWN go through the shell's hook, LEFT and RIGHT are the editor's own path, DELETE backspaces
  phase('cursor moves and edits', () => keys([S('KEY_CURSOR_UP'), S('KEY_CURSOR_UP'), S('KEY_CURSOR_UP'), S('KEY_CURSOR_LEFT'), S('KEY_CURSOR_LEFT'), 120, S('KEY_DELETE'), S('KEY_CURSOR_RIGHT'), S('KEY_CURSOR_DOWN'), S('KEY_CURSOR_DOWN'), S('KEY_CURSOR_DOWN'), S('KEY_CURSOR_DOWN')]));
  phase('LIST', () => { keys([...Buffer.from('LIST', 'latin1'), 13]); });
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44-editor-farcalls');
