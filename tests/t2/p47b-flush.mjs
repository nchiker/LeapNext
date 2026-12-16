// P4.7b t2:p47b-flush (docs/parts/P4.7b.md 3.1): keys kept in the ring are dropped behind a command (RUN, LIST, NEW), before a message, and before PROGRAM FULL reached by UP; poisoned ring cells at cold start give no keys.
// The ring is filled as the redraw's poll fills it (its cells are written while the editor waits); the key that wakes the editor is older than none of them and is taken first.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, runFrames, peek, poke } from '../../tools/machine.mjs';
import { fullProgram } from '../lib/p61.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], S = (n) => SY.get(n);
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const session = (poison) => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
    if (poison) m.memory.ram.set(Uint8Array.from(poison), S('RAM_KQ'));
    F.boot();
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 200_000_000 }); F.wait(); };
    const queue = (codes) => {
      const w = peek(m, S('KQ_W'))[0];
      if (codes.length > 8) throw new Error('the ring holds 8');
      codes.forEach((c, i) => poke(m, S('KQ_BUF') + ((w + i) & 7), [c]));
      poke(m, S('KQ_W'), [(w + codes.length) & 255]);
    };
    const ch = (s) => [...Buffer.from(s, 'latin1')];
    const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 256)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    const empty = () => peek(m, S('KQ_R'))[0] === peek(m, S('KQ_W'))[0];
    const row23 = () => (F.rows()[23] ?? '').trim();
    return { m, F, keys, queue, ch, buf, empty, row23 };
  };
  // poisoned ring cells
  for (const p of [[0, 5, ...Array(8).fill(0x41)], [0xAA, 0x55, ...Array(8).fill(0x42)]]) {
    const e = session(p);
    want('cold start: ring empty', e.empty(), true); e.keys(e.ch('m')); want('cold start: no phantom keys', e.buf(), 'm');
  }
  // the queue is read in order, before the latch
  let e = session(); e.queue(e.ch('bcd')); e.keys(e.ch('a')); want('queued keys follow the key that woke the editor, in order', e.buf(), 'abcd');
  // behind RUN
  e = session(); e.F.type('PRINT "hi"'); e.queue([...e.ch('un'), 13, ...e.ch('xy')]); e.keys(e.ch('R'));
  want('queued RUN ran', e.F.rows()[0], 'hi'); want('keys behind RUN: ring empty at its wait', e.empty(), false);
  e.keys([32]); want('keys behind RUN are dropped', e.buf(), ''); want('ring empty', e.empty(), true);
  // behind a RUN that ends with no wait, NEW
  e = session(); e.F.type('PRINT "hi"'); e.queue([...e.ch('EW'), 13, ...e.ch('xy')]); e.keys(e.ch('N'));
  want('keys behind NEW are dropped', e.buf(), ''); want('NEW ran', e.row23(), 'LINE 1/0'.padEnd(53) + 'COL 1');
  // LIST
  e = session(); e.F.type('a = 1'); e.queue([...e.ch('IST'), 13, ...e.ch('xy')]); e.keys(e.ch('L')); e.keys([32]);
  want('keys behind LIST are dropped', e.buf(), '');
  // before a message
  e = session(); e.queue([...e.ch('AVE'), 13, ...e.ch('xy')]); e.keys(e.ch('S'));
  want('the message waits (not dismissed by a queued key)', e.row23(), 'SYNTAX ERROR'); want('ring empty at the message', e.empty(), true);
  e.keys([32]); want('nothing typed before the message comes back', e.buf(), '');
  // PROGRAM FULL by DOWN (P6.1: every block the manager gives is in the chain, the first exactly full; tests/lib/p61.mjs fullProgram)
  e = session();
  e.F.setProgram(fullProgram(), { stay: true });
  e.keys([S('KEY_PAGE_DOWN')]); e.keys([S('KEY_PAGE_UP')]);
  want('at line 1', e.buf(), 'f'.repeat(50));
  e.queue([...e.ch('zzzz'), S('KEY_CURSOR_DOWN'), ...e.ch('xy')]); e.keys(e.ch('z'));
  want('PROGRAM FULL by DOWN', e.row23(), 'PROGRAM FULL'); want('ring empty at PROGRAM FULL', e.empty(), true);
  e.keys([32]); want('keys behind PROGRAM FULL are dropped; the line is kept', e.buf(), `zzzzz${'f'.repeat(50)}`);
  notes.push('poisoned ring at cold start; queued keys in order; dropped behind RUN, NEW, LIST, before SYNTAX ERROR and PROGRAM FULL by DOWN');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-flush');
