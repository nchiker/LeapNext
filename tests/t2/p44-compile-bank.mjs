// P4.4 T2 t2:p44-compile-bank: the compiler runs in bank 3, shown over slot 1 only while it works. Through typed input (immediate line, RUN of a stored program, SAVE/NEW/LOAD/RUN, a compile error from
// each path, BREAK in a running loop ): every fetch of a bank-3 entry slot while a command bank is shown has bank 3 shown and GATE_SHOWN 3; at each key wait no bank is shown ($32 stock) and GATE_SHOWN is $FF.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, watchFetches, doorCounts, peek, poke, runUntil, runFrames, pressKeys, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], facts = [];
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), SHOWN = SY.get('GATE_SHOWN');
  const names = ['LEX', 'EMIT', '1ARG', 'COMPILER_INIT', 'INIT_SESSION', 'COMPILE_PROGRAM', 'CHUNK_REFILL', 'SYM_RESET', 'NAME_CMP_FOLD'], count = names.map(() => 0);
  let m, F;
  // one machine per session: BREAK and a RUN compile error leave the editor open, and a program must not be poked into the store under an open editor
  const session = () => {
    m = ctx.machine('full', { images: 'build', disk: diskHost().host }); F = fileKit(m, SY);
    const mm = m;
    names.forEach((n, k) => watchFetches(mm, [0x2010 + 3 * k], () => {
      const cmd = doorCounts(mm).command;
      if (cmd === null) return;   // bank H's own code at the same address
      const g = peek(mm, SHOWN, 1)[0];
      if (cmd === 3 && g === 3) count[k]++; else if (cmd === 3 || g === 3) bad.push(`slot ${n}: bank ${cmd} shown, GATE_SHOWN ${g}`);
    }));
    F.boot();
  };
  session();
  const rest = (what) => { const c = doorCounts(m).command, g = peek(m, SHOWN, 1)[0]; if (c !== null || g !== 0xFF) bad.push(`${what}: at rest bank ${c} is shown, GATE_SHOWN ${g}`); };
  const compiles = (what, fn) => { const before = count[5]; fn(); if (count[5] === before) bad.push(`${what}: COMPILE_PROGRAM was not entered in bank 3`); rest(what); };
  const err = () => peek(m, F.ERRC, 1)[0], cerr = () => peek(m, SY.get('COMPILE_ERROR_CODE'), 1)[0];
  compiles('immediate', () => { F.type(':PRINT 1'); F.dismiss(); });
  compiles('immediate compile error', () => { F.type(':PRINT ('); if (cerr() === 0) bad.push('PRINT ( compiled'); F.dismiss(); });
  F.type('NEW'); F.setProgram(['a = 2', 'PRINT a * 3']);
  compiles('RUN', () => { F.type('RUN'); if (cerr() !== 0 || err() !== 0) bad.push(`RUN: errors ${cerr()} ${err()}`); if (!F.rows().includes('6')) bad.push('RUN: the second line did not run (no 6 on the screen)'); F.dismiss(); });
  if (F.cmd('SAVE "c:P"') !== 'SAVED') bad.push('SAVE failed: ' + F.rows().filter((x) => x).slice(-3).join('|'));
  F.type('NEW'); rest('NEW');
  if (F.cmd('LOAD "c:P"') !== 'LOADED') bad.push('LOAD failed'); rest('LOAD');
  compiles('RUN after LOAD', () => { F.type('RUN'); if (cerr() !== 0) bad.push('RUN after LOAD: compile error'); F.dismiss(); });
  // the array service (bank H) asks bank 3 to compare a name through the gate. Nothing fills the Array Store any more (the tape array loader is gone), so an entry is planted: `a`, numeric, with a count
  // that does not match DIM a(3): error 65 shows the name was found through the gate; a planted `b` is not found and the program runs.
  const plant = (name) => { const e = [12, 0, 2, 1, name.charCodeAt(0), 1, 99, 0, 0, 0, 0, 0]; poke(m, 0x4000, e); poke(m, SY.get('PAS_END'), [e.length, 0x40]); };
  F.type('NEW'); F.setProgram(['DIM a(3)', 'PRINT 8']);
  for (const [name, want] of [['b', 0], ['a', 65]]) {
    const before = count[8]; plant(name);
    compiles(`RUN with ${name} in the Array Store`, () => { F.type('RUN'); if (err() !== want) bad.push(`planted ${name}: run-time error ${err()}, want ${want}`); F.dismiss(); });
    if (count[8] === before) bad.push(`planted ${name}: NAME_CMP_FOLD was not entered in bank 3`);
  }
  poke(m, SY.get('PAS_END'), [0, 0x40]);
  session();
  F.type('NEW'); F.setProgram(['FOR i = 1 TO 100000', 'x = i', 'NEXT i']);
  compiles('BREAK', () => {
    typeKeys(m, SY, [...Buffer.from('RUN'), 13], { maxInstr: 200_000_000 }); runFrames(m, 10);
    if (cerr() !== 0) bad.push(`the loop program: compile error ${cerr()}`);
    pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
    const r = runUntil(m, [SY.get('IO_READ_KEY')], { maxInstr: 100_000_000 }); pressKeys(m, [[0, 0], [7, 0]], false);
    if (r.status !== 'HIT') bad.push('BREAK did not stop the loop');
    F.dismiss();
  });
  session();
  // last: a RUN compile error opens the editor at the line, so nothing may be poked into the store after it
  F.setProgram(['PRINT (', 'PRINT 1']);
  compiles('RUN compile error', () => { F.type('RUN'); if (cerr() === 0) bad.push('the bad program compiled'); F.dismiss(); });
  facts.push(names.map((n, k) => `${n} ${count[k]}`).join(', '));
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `bank 3 entries while shown: ${facts[0]}; no bank shown and GATE_SHOWN $FF at every key wait` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44-compile-bank');
