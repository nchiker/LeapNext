// P2.5 T2 t2:p25-new-interplay: `NEW` then `SAVE` writes a 0-byte file and `LOAD` of it gives an empty program; `LOAD` replaces a non-empty program, ends the variable session (SESS_VALID 0 after a RUN had made one), releases the arrays (P5.2: no data bank held, the data space empty, the bank bitmap as after boot),
// sets CUR_EDIT_INDEX to the line count, and the status row equals the one the same program typed in gives (it reads LINE n+1/n at the append position); editing after LOAD stores a line; a typed `NEW` after an owned handle was left open (forced
// through FS_OWN and the part) closes it (P2.4's hook).
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, part, partHandle, runFrames, poke, peek } from '../../tools/machine.mjs';
import { chain as srcChain } from '../../tools/srcstore.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
  F.boot();
  // P6.1: the bitmap with the source blocks counted as free, so that "the arrays are released" is judged on the arrays alone
  const bitmap = () => { const bm = Array.from(peek(m, SY.get('MGR_BITMAP'), SY.get('MGR_BITMAP_SIZE'))); for (const bank of srcChain(m, (n) => SY.get(n)).banks) bm[bank >> 3] |= 1 << (bank & 7); return bm; };
  const arrays = () => JSON.stringify([...Array.from(peek(m, SY.get('MGR_DATA_N'), 1)), ...Array.from(peek(m, SY.get('DS_NEXT'), 3)), ...bitmap()]), noArrays = arrays();
  const b = (n) => peek(m, SY.get(n), 1)[0], status = () => F.rows().filter((r) => /^LINE \d+\/\d+/.test(r.trim())).pop();
  F.type('NEW'); let t = F.cmd('SAVE "E"'); if (t !== 'SAVED' || d.get('E.BAS')?.length !== 0) bad.push(`NEW, SAVE: "${t}", E.BAS ${d.get('E.BAS')?.length} B`);
  F.type('PRINT 1'); t = F.cmd('LOAD "E"'); if (t !== 'LOADED' || F.end() !== F.START) bad.push(`LOAD of the 0-byte file: "${t}", PROG_END $${F.end().toString(16)}`);
  notes.push('NEW then SAVE: a 0-byte file; LOAD of it: the empty program');
  // a program, a RUN (makes the session), the same program typed in for the reference status row
  F.type('NEW'); F.type('A = 5'); F.type('PRINT A'); F.type('PRINT A + 1'); const refStatus = status(); F.type('RUN'); F.dismiss();
  if (b('SESS_VALID') !== 1) bad.push(`set-up: SESS_VALID ${b('SESS_VALID')} after a RUN`);
  F.cmd('SAVE "S"'); const store = Buffer.from(F.prog());
  F.type('NEW'); F.type('PRINT 99'); F.type('DIM z(100)'); F.type('RUN'); F.dismiss();   // a different program, a new session and an array
  if (b('MGR_DATA_N') !== 1) bad.push(`set-up: ${b('MGR_DATA_N')} data banks after DIM z(100)`);
  t = F.cmd('LOAD "S"'); if (t !== 'LOADED') bad.push(`LOAD "S": "${t}"`);
  if (!store.equals(Buffer.from(F.prog()))) bad.push('LOAD "S": the store differs');
  if (b('SESS_VALID') !== 0) bad.push(`LOAD left SESS_VALID ${b('SESS_VALID')}`);
  if (arrays() !== noArrays) bad.push(`LOAD did not release the arrays: ${arrays().slice(0, 60)}, want ${noArrays.slice(0, 60)}`);
  if (F.w16(SY.get('CUR_EDIT_INDEX')) !== 3) bad.push(`CUR_EDIT_INDEX ${F.w16(SY.get('CUR_EDIT_INDEX'))}, wanted 3`);
  if (status() !== refStatus) bad.push(`status row "${status()}", the typed program shows "${refStatus}"`);
  F.type('PRINT 5'); if (F.end() !== F.START + store.length + 10) bad.push(`editing after LOAD: PROG_END $${F.end().toString(16)}, a line was not stored`);
  F.type('RUN'); F.dismiss();
  notes.push(`LOAD replaces the program, ends the session, releases the arrays, CUR_EDIT_INDEX 3, status row "${refStatus}"; a line typed after it is stored and the program runs`);
  // NEW closes a handle a command left open (forced)
  part(m, 0xC4, 3); for (const c of Buffer.from('E.BAS')) part(m, 0xC7, c); part(m, 0xC7, 0); part(m, 0xC2, 1); runFrames(m, 6);
  poke(m, SY.get('FS_OWN'), [8]);
  if (partHandle(m, 3).state !== 'read') bad.push(`set-up: handle 3 is ${partHandle(m, 3).state}`);
  F.type('NEW'); runFrames(m, 6);
  if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`NEW left FS_OWN ${F.own()} and handle 3 ${partHandle(m, 3).state}`);
  notes.push('NEW closes a handle left open');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-new-interplay');
