// P4.5 t2:p45-code (PLAN 1.7, Q1): SAVE / LOAD / VERIFY ... CODE at 30720 and 40000 use stock RAM; the window banks are unchanged; windows and shadows are back after success, a verify failure, a missing file, a bad file and BREAK; loaded code then runs with USR.
// Slot-register writes follow a chip poll (R8).
import { pathToFileURL } from 'node:url';
import { fileKit, storageKit, diskHost, portTrace, stockPoke, stockPeek, poke, peek, windowsBack, slotPolls } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], d = diskHost({ files: { 'BAD.TAP': new Uint8Array(30) } }), SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY), S = F.sym; F.boot();
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const data = Uint8Array.from({ length: 64 }, (_, i) => (i * 7 + 1) & 255), other = data.map((v) => v ^ 0xFF);
  const tr = portTrace(m);
  const cmd = (line, want) => { const t = F.cmd(line); if (t !== want) bad.push(`${line}: "${t}", wanted "${want}"`); const w = windowsBack(m, S); if (w) bad.push(`after ${line}: ${w}`); };
  const view = () => Buffer.concat([30720, 40000].map((a) => Buffer.from(peek(m, a, 64))));
  poke(m, 30720, other); poke(m, 40000, other); stockPoke(m, 30720, data);
  const win = view();
  cmd('SAVE "c:a" CODE 30720,64', 'SAVED');
  if (!d.get('A.TAP') || !same(d.get('A.TAP').slice(24, 88), data)) bad.push('SAVE did not write the stock bytes');
  cmd('LOAD "c:a" CODE 40000', 'LOADED'); if (!same(stockPeek(m, 40000, 64), data)) bad.push('LOAD 40000: stock differs');
  cmd('VERIFY "c:a" CODE 40000', 'VERIFIED');
  stockPoke(m, 40000, [0]); cmd('VERIFY "c:a" CODE 40000', 'VERIFY FAILED');
  stockPoke(m, 30720, new Uint8Array(64)); cmd('LOAD "c:a" CODE', 'LOADED'); if (!same(stockPeek(m, 30720, 64), data)) bad.push('LOAD (header start): stock differs');
  if (!view().equals(win)) bad.push('a CODE command changed a window bank');
  cmd('LOAD "c:none" CODE', 'RUNTIME ERROR 22');
  cmd('LOAD "c:bad" CODE', 'BAD FILE');
  // load, then USR
  stockPoke(m, 30720, [0x21, 0x2A, 0x00, 0xC9]); cmd('SAVE "c:u" CODE 30720,4', 'SAVED'); stockPoke(m, 30720, new Uint8Array(4)); cmd('LOAD "c:u" CODE', 'LOADED');
  F.type('NEW'); F.type('PRINT USR(30720)'); F.type('PAUSE 0'); F.type('RUN'); if (!F.rows().includes('42')) bad.push(`LOAD then USR: ${F.rows().filter(Boolean).join('|')}`);
  F.dismiss(); F.dismiss(); tr.stop();
  const p = slotPolls(tr.ev); if (p.writes < 20) bad.push(`only ${p.writes} slot writes seen`); if (p.bad.length) bad.push(`R8: ${p.bad[0]}`);
  // BREAK during a SAVE CODE, a LOAD CODE and a VERIFY CODE (the driver called through the gate, VM_HALTED set between its pieces, as t2:p25-break)
  const slow = diskHost({ slow: 1500 * 100 * 8 }), m2 = ctx.machine('full', { images: 'build', disk: slow.host }), K = storageKit(m2, S); K.boot();
  const file = (word, t, o) => { poke(m2, K.NAME, [...Buffer.from(t, 'latin1'), 0]); return K.call(0x202E, { a: word, h: K.NAME >> 8, l: K.NAME & 255 }, o); };
  const r0 = file(0, '"C" CODE 30000,2500'); if (r0.carry) bad.push(`set-up SAVE CODE: ${r0.a}`);
  for (const [word, t] of [[0, '"D" CODE 30000,2500'], [1, '"C" CODE'], [2, '"C" CODE']]) {
    const r = file(word, t, { breakAfterFrames: 3 }); K.setHalt(0);
    if (!r.carry || r.a !== 66) bad.push(`BREAK, word ${word}: status ${r.a}`);
    const w = windowsBack(m2, S); if (w) bad.push(`after BREAK, word ${word}: ${w}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `SAVE, LOAD, VERIFY CODE at 30720 and 40000 use stock and leave the windows' bytes; windows back after success, verify failure, missing file, bad file and BREAK x3; loaded code runs with USR; ${p.writes} slot writes, each after a chip poll` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p45-code');
