// P4.7b t2:p47b-message (docs/parts/P4.7b.md section 15; owner 2026-12-13): every error/status message waits for a press made after it appeared. A key typed before it (latched) does not dismiss it, nor does the
// auto-repeat of a key held when it appeared; releasing and pressing again does. Paths: stored RUN compile error, immediate compile error, run-time error, BREAK, SAVE, LOAD, the bare file word, PROGRAM FULL.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, runUntil, runInterrupts, runFrames, nativeKey, pressKeys, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const A = [1, 0];   // matrix key "a"
export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], S = (n) => SY.get(n);
  const session = () => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
    const msg = () => (F.rows()[23] ?? '').trim();
    // enter the line; the key wait reached next is the message's
    const enter = (line) => { typeKeys(m, SY, [...Buffer.from(line, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [S('V2_SHOW_MESSAGE')], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`${line}: no message`); };
    let sp = null;
    const shown = () => { F.wait(); sp = m.cpu.state.sp; };
    const gone = () => { F.wait(); return m.cpu.state.sp !== sp; };   // the next key wait is at another stack depth than the message's
    // hold "a" until the interrupt has accepted it, the program counter parked on a jr $ in DETOK_BUF: the key is then older than the message
    const holdFirst = () => {
      const at = S('DETOK_BUF'), keep = peek(m, at, 2), pc = m.cpu.state.pc;
      poke(m, at, [0x18, 0xFE]); m.cpu.state.pc = at; pressKeys(m, [A], true); runInterrupts(m, 4); runUntil(m, [at], { maxInstr: 100_000 });
      if (peek(m, S('KBD_KEYHIT'))[0] === 0) throw new Error('the held key was not accepted');
      poke(m, at, [...keep]); m.cpu.state.pc = pc;
    };
    return { m, F, msg, enter, shown, gone, holdFirst };
  };
  // the message is up: held, repeating keys and time leave it; then a fresh press leaves it
  const check = (name, text, e) => {
    const m = e.m, up = (what) => { runFrames(m, 3); if (e.gone() || e.msg() !== text) bad.push(`${name}: ${what}: the message was dismissed (row 23 ${JSON.stringify(e.msg())})`); };
    return { up, fresh: () => { nativeKey(m, 2, false); pressKeys(m, [A], false); runInterrupts(m, 6); up('a release'); pressKeys(m, [A], true); runInterrupts(m, 4); pressKeys(m, [A], false); if (!e.gone()) bad.push(`${name}: a fresh press did not dismiss the message`); } };
  };
  const cases = [
    ['stored RUN, compile error', null, (e) => { e.F.setProgram(['a = (']); }, 'RUN'],
    ['immediate, compile error', null, () => {}, ':a = ('],
    ['run-time error', null, (e) => { e.F.setProgram(['DIM q(2)', 'q(9) = 1']); }, 'RUN'],
    ['SAVE', null, () => {}, 'SAVE "c:t.bas"'],
    ['LOAD of a missing file', null, () => {}, 'LOAD "c:none.bas"'],
    ['bare SAVE', 'SYNTAX ERROR', () => {}, 'SAVE'],
  ];
  // PROGRAM FULL (3 B free), at ENTER on the append line
  cases.push(['PROGRAM FULL', 'PROGRAM FULL', (e) => { e.F.setProgram(['g'.repeat(127), 'f'.repeat(110), ...Array.from({ length: 69 }, () => 'g'.repeat(127))]); poke(e.m, S('CUR_EDIT_INDEX'), [71, 0]); typeKeys(e.m, SY, [S('KEY_PAGE_DOWN')], { maxInstr: 300_000_000 }); e.F.wait(); }, 'print 123456']);
  for (const [name, text, prepare, line] of cases) {
    // a: a key latched before the message
    let e = session(); prepare(e); e.enter(line);
    poke(e.m, S('KBD_LASTK'), [0x78]); poke(e.m, S('KBD_KEYHIT'), [1]); e.shown();
    const t = e.msg(); if (!t || (text && t !== text)) { bad.push(`${name}: row 23 is ${JSON.stringify(t)}, want ${text ?? 'a message'}`); continue; }
    let c = check(name, t, e); c.up('a key typed before it'); c.fresh();
    // b: a key held from before the message, through its repeats
    e = session(); prepare(e); e.enter(line); e.holdFirst(); e.shown();
    c = check(name, t, e); runInterrupts(e.m, 400); c.up('a held key, 400 interrupts'); c.fresh();
    notes.push(`${name}: ${t}`);
  }
  // BREAK: the keys that raised it are still down
  {
    const e = session(), m = e.m; e.F.setProgram(['FOR i = 1 TO 100000', 'a = i', 'NEXT i']);
    typeKeys(m, SY, [...Buffer.from('RUN'), 13]); runFrames(m, 20);
    pressKeys(m, [[0, 0], [7, 0]], true); runUntil(m, [S('V2_SHOW_MESSAGE')], { maxInstr: 60_000_000 }); e.shown();
    const t = e.msg(); if (t !== 'BREAK') bad.push(`BREAK: row 23 is ${JSON.stringify(t)}`);
    const c = check('BREAK', t, e); runInterrupts(m, 400); c.up('BREAK held'); pressKeys(m, [[0, 0]], false); runInterrupts(m, 60); c.up('SPACE held alone'); pressKeys(m, [[7, 0]], false); c.fresh();
    notes.push('BREAK held');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : `a latched key and a held key leave the message; a fresh press dismisses it: ${notes.join(', ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-message');
