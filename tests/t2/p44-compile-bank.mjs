// P4.4 T2 t2:p44-compile-bank: the compiler runs in bank 3, shown over slot 1 only while it works. Through typed input (immediate line, RUN of a stored program, SAVE/NEW/LOAD/RUN, a compile error from
// each path, BREAK in a running loop ): every fetch of a bank-3 entry slot while a command bank is shown has bank 3 shown and GATE_SHOWN 3; at each key wait no bank is shown ($32 stock) and GATE_SHOWN is $FF.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, watchFetches, doorCounts, peek, poke, runUntil, runFrames, pressKeys, typeKeys } from '../../tools/machine.mjs';
import { int, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], facts = [];
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), SHOWN = SY.get('GATE_SHOWN');
  const names = ['LEX', 'EMIT', '1ARG', 'COMPILER_INIT', 'INIT_SESSION', 'COMPILE_PROGRAM', 'CHUNK_REFILL', 'SYM_RESET', 'NAME_CMP_FOLD'], count = names.map(() => 0);
  let m, F;
  // one machine per session: BREAK and a RUN compile error leave the editor open, and a program must not be poked into the store under an open editor
  const session = (files = {}) => {
    m = ctx.machine('full', { images: 'build', disk: diskHost({ files }).host }); F = fileKit(m, SY);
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
  // P5.3: the store's bind is back: a stored array (LOAD ... ARRAY) of another dimension count is error 65, found through NAME_CMP_FOLD in bank 3.
  session({ 'K.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]) });
  if (F.cmd('LOAD "c:K" ARRAY k') !== 'LOADED') bad.push('LOAD ARRAY failed');
  rest('LOAD ARRAY');
  F.setProgram(['DIM k(2, 2)']);
  const cmps = count[8];
  compiles('RUN with a stored array of another shape', () => {
    F.type('RUN');
    if (peek(m, F.ERRC, 1)[0] !== 65 || !F.rows().some((r) => r.startsWith('ARRAY SIZE MISMATCH'))) bad.push(`stored shape mismatch: error ${peek(m, F.ERRC, 1)[0]}`);
    F.dismiss();
  });
  if (count[8] === cmps) bad.push('the bind did not enter NAME_CMP_FOLD in bank 3');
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
