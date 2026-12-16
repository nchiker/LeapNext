// P4.7b t2:p47b-recall (docs/parts/P4.7b.md 2.2): EDIT recalls typed commands. Every command form is recorded (a RUN that fails to compile records RUN, not the failing line), program lines are not; the cycle newest to oldest;
// an immediate repeat once; the oldest dropped at the 190 B capacity; a 189-character command (D9: longer ones not recorded); NEW keeps the history; poisoned RAM at cold start gives an empty history.
import { pathToFileURL } from 'node:url';
import { fileKit, chipWide, typeKeys, runUntil, runInterrupts, nativeKey, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], S = (n) => SY.get(n), EDIT = S('KEY_EDIT');
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const session = (poison) => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
    if (poison) { m.memory.ram.fill(0xAA, S('RAM_KQ'), S('RAM_KQ') + S('RAM_KQ_SIZE')); m.memory.ram.fill(0x41, S('RAM_HIST'), S('RAM_HIST') + S('RAM_HIST_SIZE')); }
    F.boot();
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 200_000_000 }); F.wait(); };
    const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 257)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    // a typed line; a message or a program screen is dismissed with a key
    const run = (line) => { F.type(line); if (m.added.video.mode !== 4 || !(F.rows()[23] ?? '').startsWith('LINE ')) keys([32]); };
    const hist = () => { const n = peek(m, S('HIST_LEN'))[0]; return n ? Buffer.from(peek(m, S('HIST_BUF'), n)).toString('latin1').split('\0').slice(0, -1) : []; };
    const used = () => peek(m, S('HIST_LEN'))[0];
    const clear = () => keys([S('KEY_F5')]);
    const cursor = () => { const w = chipWide(m), at = []; for (let r = 0; r < 23; r++) for (let c = 0; c < 64; c++) if (w.cell(r, c).flags & 8) at.push(`${r},${c}`); return at.join(' '); };
    return { m, F, keys, buf, run, hist, used, clear, cursor };
  };
  // cold start over poisoned cells
  let e = session(true);
  want('cold start: history empty', e.used(), 0); want('cold start: ring counts', peek(e.m, S('KQ_R'), 2).join(','), '0,0');
  e.keys([EDIT]); want('EDIT with no history', e.buf(), '');
  e.keys([0x71]); want('typing after cold start', e.buf(), 'q'); e.keys([8]);

  // every command form, and program lines
  const commands = ['RUN', 'LIST', 'NEW', 'SAVE "c:a"', 'LOAD "c:a"', 'VERIFY "c:a"', ':PRINT 2', 'SAVE', 'list'];
  e.F.type('PRINT "p"');
  for (const c of commands) e.run(c);
  const newest = [...commands].reverse();
  want('every command form recorded, newest first', JSON.stringify(e.hist()), JSON.stringify(newest));
  for (const line of ['SAVE = 1', 'a = 1', 'LOAD(3)', 'RUNNER = 2']) e.run(line);
  want('program lines are not recorded', JSON.stringify(e.hist()), JSON.stringify(newest));

  // the cycle, by the real EDIT key once
  nativeKey(e.m, 9, true); runInterrupts(e.m, 3); nativeKey(e.m, 9, false); runInterrupts(e.m, 3); e.F.wait();
  want('EDIT (real key): the newest', e.buf(), newest[0]); want('cursor at the end', e.cursor().split(',')[1], String(newest[0].length));
  for (let i = 1; i < newest.length; i++) { e.keys([EDIT]); want(`EDIT ${i + 1} times`, e.buf(), newest[i]); want(`EDIT ${i + 1} times: row`, e.F.rows().includes(newest[i]), true); }
  e.keys([EDIT]); want('after the oldest it stays', e.buf(), newest.at(-1));
  e.clear(); e.keys([EDIT]); want('after another key: the newest again', e.buf(), newest[0]);
  e.keys([S('KEY_CURSOR_LEFT'), EDIT]); want('EDIT on a non-empty line after another key: ignored', e.buf(), newest[0]);
  e.clear(); e.keys([0x78, EDIT]); want('EDIT on a typed line: ignored', e.buf(), 'x'); e.clear();

  // once for an immediate repeat
  e.run(':PRINT 3'); e.run(':PRINT 3'); e.run(':PRINT 3');
  want('an immediate repeat is stored once', JSON.stringify(e.hist().slice(0, 2)), JSON.stringify([':PRINT 3', newest[0]]));

  // RUN that fails to compile; NEW keeps the history; a recalled RUN runs
  e = session(); e.F.type('a = ('); e.run('RUN');
  want('a failed RUN records RUN', JSON.stringify(e.hist()), '["RUN"]');
  e.clear(); e.run('NEW'); want('NEW keeps the history', JSON.stringify(e.hist()), '["NEW","RUN"]');
  e.F.type('PRINT "again"'); e.keys([EDIT, EDIT]); want('recall RUN', e.buf(), 'RUN'); e.keys([13]); want('a recalled command runs', e.F.rows()[0], 'again'); e.keys([32]);
  want('and is recorded again', JSON.stringify(e.hist()), '["RUN","NEW","RUN"]');

  // capacity: 190 B
  e = session();
  const cmd = (i, n) => `:a = ${i}`.padEnd(n, ' ');
  for (let i = 1; i <= 6; i++) e.run(cmd(i, 39));
  want('39-character commands: four fit', JSON.stringify(e.hist()), JSON.stringify([6, 5, 4, 3].map((i) => cmd(i, 39)))); want('their length', e.used(), 160);
  e.run(cmd(7, 94)); e.run(cmd(8, 94)); want('two of 95 B fill 190 exactly', e.used(), 190); want('both kept', JSON.stringify(e.hist()), JSON.stringify([cmd(8, 94), cmd(7, 94)]));
  // P6.1 (named change, plan review D9): a command of up to 189 characters is recorded (190 B with its terminator); a longer one, up to the 255 the editor takes, is not, and the history is unchanged
  e.run(cmd(9, 189)); want('a 189-character command', JSON.stringify(e.hist()), JSON.stringify([cmd(9, 189)])); want('its length', e.used(), 190);
  e.keys([EDIT]); want('recalled whole', e.buf(), cmd(9, 189)); want('recalled: cursor on row 2', e.cursor(), '2,61');
  e.clear(); e.run(cmd(1, 61)); want('190 + 62 > 190: the old one dropped', JSON.stringify(e.hist()), JSON.stringify([cmd(1, 61)])); want('the new length', e.used(), 62);
  e.run(cmd(2, 190)); want('a 190-character command is not recorded', JSON.stringify(e.hist()), JSON.stringify([cmd(1, 61)])); want('length unchanged', e.used(), 62);
  e.run(cmd(3, 255)); want('a 255-character command is not recorded', JSON.stringify(e.hist()), JSON.stringify([cmd(1, 61)])); want('length unchanged (255)', e.used(), 62);
  // history cells a program has written over (no terminator anywhere): EDIT copies at most the 190 bytes of the history (HIST_LEN) and writes nothing past EDIT_LINE_BUF
  e = session();
  e.m.memory.ram.fill(0x41, S('HIST_BUF'), S('HIST_BUF') + S('HIST_SIZE')); e.m.memory.ram[S('HIST_LEN')] = S('HIST_SIZE');
  const past = S('EDIT_LINE_BUF') + 256;
  e.m.memory.ram.fill(0x55, past, past + 70);
  e.keys([EDIT]);
  want('poisoned history: the 190 bytes of the history at most (HIST_LEN)', e.buf().length, 190); want('poisoned history: the first 190 are the history', e.buf().slice(0, 190), 'A'.repeat(190)); want('poisoned history: terminator', peek(e.m, S('EDIT_LINE_BUF') + 190)[0], 0);
  want('poisoned history: nothing past the line buffer', Buffer.from(peek(e.m, past, 70)).toString('hex'), '55'.repeat(70));
  want('poisoned history: cursor', e.cursor(), '2,62');
  notes.push('every command form recorded, program lines not; cycle, repeat once, 190 B capacity, 189 and 190 and 255 characters, failed RUN, NEW, poisoned cold start; an unterminated history is copied to 190 at most');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-recall');
