// P6.2 t1:p62-claims (note 2, plan review M3, M5, D5): when compile banks are held and given back. (1) A program that fits in bank 255 (PRINT 1) holds no compile bank (MGR_CSP_N 0) after RUN. (2) A program of
// 1,400 labels holds at least one after RUN, and the same after a second RUN (the session is kept). (3) A typed edit releases them (the edit ends the session); so does NEW; an inserted blank line (Enter on an empty
// line) does not. (4) M3: SYM_RESET_RELEASE keeps the carry it was entered with (the PROGRAM FULL path of the store: V2_CLEAR_ARRAYS "keeps carry") while it gives back the banks held, and clears carry when entered
// with it clear. (L2) the compile stack's cap (P6.3: P6.2b: frames are 10 B, so 819 and 820; P6.3 had 910 and 911): CSTK_PUSH succeeds 819 times and the 820th gives carry, error 62, the pointer unchanged. (L3) a program LOAD releases the banks (V2_FILE_REFRESH). (5) The floor is never taken and FILL's own claim of 4 banks and the editor's source claim still work after the compile claims.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { w16 } from '../../tools/machine.mjs';
import { labels, rig3 } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, out, run: go, key, byte, k, S, SY } = s;
  F.setProgram(['PRINT 1', 'END']); go();
  if (byte('MGR_CSP_N') !== 0) bad.push(`PRINT 1 holds ${byte('MGR_CSP_N')} compile banks`);
  F.setProgram([...labels(1400), 'PRINT 1', 'END']); go();
  const n1 = byte('MGR_CSP_N');
  if (n1 < 1) bad.push(`1,400 labels hold ${n1} compile banks after RUN`);
  go();
  if (byte('MGR_CSP_N') !== n1) bad.push(`a second RUN: ${byte('MGR_CSP_N')} banks held, was ${n1}`);
  // an inserted blank line: Enter at the end of the program on the (empty) cursor line must not end the session
  key(SY.get('KEY_ENTER'));
  const afterBlank = byte('MGR_CSP_N');
  F.type('x = 1'); F.dismiss();
  const afterEdit = byte('MGR_CSP_N');
  if (afterEdit !== 0) bad.push(`after a typed edit ${afterEdit} compile banks are held (want 0)`);
  if (afterBlank !== n1) bad.push(`an inserted blank line changed the banks held: ${afterBlank}, was ${n1} (it must not release them)`);
  notes.push(`held ${n1} after RUN and RUN; ${afterBlank} after a blank line (equal, asserted); 0 after an edit`);
  // L3: LOAD of a saved program releases the held banks. SAVE a program that holds none, RUN a big one (holds), then LOAD the saved one.
  F.setProgram(['PRINT 2', 'END']);
  if (F.cmd('SAVE "c:lp"') !== 'SAVED') bad.push('LOAD set-up: SAVE "c:lp" failed');
  F.setProgram([...labels(1400), 'PRINT 1', 'END']); go();
  const nl = byte('MGR_CSP_N');
  if (nl < 1) bad.push(`LOAD set-up: ${nl} banks held after RUN`);
  const lt = F.cmd('LOAD "c:lp"');
  if (lt !== 'LOADED') bad.push(`LOAD "c:lp" gave "${lt}"`);
  if (byte('MGR_CSP_N') !== 0) bad.push(`after a program LOAD ${byte('MGR_CSP_N')} compile banks are held (was ${nl}; want 0)`);
  notes.push(`LOAD releases ${nl} -> 0`);
  go();
  out('NEW');
  if (byte('MGR_CSP_N') !== 0) bad.push(`after NEW ${byte('MGR_CSP_N')} banks are held`);
  const why = s.check(); if (why.length) bad.push(why[0]);
  // (4) M3 on the routine
  const R = rig3(ctx);
  R.reset();
  for (let i = 0; i < 700; i++) R.add(`lab${i}`, 4);
  const held = R.b('MGR_CSP_N');
  if (held < 1) bad.push(`set-up: ${held} banks held`);
  const rc = R.reset({ f: 1 });
  if (!rc.carry) bad.push('SYM_RESET_RELEASE lost the carry it was entered with (M3)');
  if (R.b('MGR_CSP_N') !== 0) bad.push(`SYM_RESET_RELEASE left ${R.b('MGR_CSP_N')} banks held`);
  for (let i = 0; i < 700; i++) R.add(`lab${i}`, 4);
  const rn = R.reset({ f: 0 });
  if (rn.carry) bad.push('SYM_RESET_RELEASE set the carry it was entered without');
  // (L2) the compile stack cap, on the rig: COMPILER_INIT sets the pointer; 819 pushes with carry clear, the 820th refused with error 62
  {
    const Q = rig3(ctx);
    Q.call3('COMPILER_INIT');
    let refusedEarly = -1;
    for (let i = 0; i < 819; i++) if (Q.call3('CSTK_PUSH').carry) { refusedEarly = i; break; }
    if (refusedEarly >= 0) bad.push(`CSTK_PUSH refused push ${refusedEarly + 1}, want 819 accepted`);
    const sp = w16(Q.m, Q.S('CSTK_SP')), over = Q.call3('CSTK_PUSH');
    if (!over.carry) bad.push('the 820th CSTK_PUSH was accepted');
    if (Q.b('COMPILE_ERROR_CODE') !== 62) bad.push(`the 820th push left error ${Q.b('COMPILE_ERROR_CODE')}, want 62`);
    if (w16(Q.m, Q.S('CSTK_SP')) !== sp) bad.push('the refused push moved CSTK_SP');
    notes.push(`compile stack: 819 frames accepted, the 820th gives carry, error 62, CSTK_SP unchanged ($${sp.toString(16)})`);
  }
  // (5) floor and the other claimers
  const fl = R.k.byte('MGR_FLOOR');
  for (let i = 0; i < 700; i++) R.add(`lab${i}`, 4);
  if (R.k.stmt(4).carry) bad.push('FILL\'s claim of 4 banks was refused after the compile claims');
  R.k.release(R.S('MGR_H_STMT'));
  if (R.k.byte('MGR_FREE_CNT') < fl) bad.push('a compile claim took the floor');
  for (const w of R.k.rebuild().slice(0, 1)) bad.push(w);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${notes.join('; ')}; NEW releases; SYM_RESET_RELEASE keeps carry set and clear, releases ${held} banks; FILL's claim still works; floor ${fl} kept` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-claims');
