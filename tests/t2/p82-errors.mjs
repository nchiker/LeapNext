// P8.2 t2:p82-errors: the picture words' errors and forms. LOAD of a missing file is 22, a bad name 23, a file that is not a picture file (empty, cut short, a flipped byte, a wrong type, mode or block count) 26, a full disk 24; every
// failure leaves handle 3 closed and the video window base ($48) at 0, and a good file loads after it. SAVE or LOAD without PICTURE in a program is compile error 24. A typed SAVE "x" PICTURE is a program line, `:SAVE "x" PICTURE`
// runs at once; the name keeps its case and extension in the header; m: works; an unknown name part (a quote, a long name) is 23.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { partGet, peek, chipWide } from '../../tools/machine.mjs';

const split = (f) => { const l = []; for (let i = 0; i + 2 <= f.length;) { const n = f[i] | (f[i + 1] << 8); l.push([i, n]); i += 2 + n; } return l; };
export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost(); const k = kit(ctx, { disk: d });
  const base = () => k.m.added.video.windowBase;
  const go = (...lines) => { k.program(lines); k.run(); return k.err(); };
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${got}, want ${exp}`); };
  go('MODE 2', 'CIRCLE 60,60,40', 'SAVE "Good" PICTURE'); want('SAVE', k.err(), 0);
  const good = d.get('GOOD.TAP'); if (!good) return { pass: false, detail: 'no GOOD.TAP' };
  const blocks = split(good);
  want('LOAD a missing file', go('LOAD "NONE" PICTURE'), 22); want('handle 3 after', k.own(), 0);
  for (const nm of ['BAD NAME', 'q:x', 'TOOLONGNAME1', 'A.B.C', '']) { const e = go(`LOAD "${nm}" PICTURE`); want(`LOAD "${nm}"`, e, 23); }
  want('SAVE a bad name', go('SAVE "A B" PICTURE'), 23);
  notes.push('a missing file is 22, bad names 23');
  // bad files
  const mk = (name, f) => d.put(name, f);
  const flip = (f, at) => { const g = Uint8Array.from(f); g[at] ^= 0xFF; return g; };
  const cases = [
    ['EMPTY', new Uint8Array(0)],
    ['CUT1', good.subarray(0, blocks[0][0] + 2 + blocks[0][1] + 5)],
    ['CUT2', good.subarray(0, blocks[3][0] + 100)],
    ['FLIPLAST', flip(good, good.length - 5)],
    ['FLIPHDR', flip(good, 6)],
    ['TYPE3', (() => { const g = Uint8Array.from(good); g[3] = 3; g[2 + 18] ^= 7; return g; })()],
    ['MODE9', (() => { const g = Uint8Array.from(good); g[2 + 14] = 9; g[2 + 18] ^= 9 ^ 2; return g; })()],
    ['NBLK', (() => { const g = Uint8Array.from(good); g[2 + 16] = 5; g[2 + 18] ^= 5 ^ 6; return g; })()],
    ['TEXT', Uint8Array.from(Buffer.from('this is not a picture file at all, it is text '.repeat(30)))],
  ];
  for (const [n, f] of cases) {
    mk(n + '.TAP', f);
    const e = go(`LOAD "${n}" PICTURE`);
    if (e !== 26 || k.own() !== 0 || base() !== 0) bad.push(`${n}: error ${e}, handle 3 ${k.own()}, base ${base()}`);
  }
  want('a good file after the bad ones', go('LOAD "GOOD" PICTURE'), 0);
  notes.push('empty, cut short twice, a flipped byte in the header and in the last block, a wrong type, mode and block count, and a text file: all 26, handle 3 closed, base 0');
  // P13.D: a load that fails partway leaves part of the picture loaded; drawing after it (WHEN ERROR) must not apply the colour rule to it. The file: all cells INK 2 PAPER 6, cut inside the second picture block.
  go('MODE 2', 'INK 2', 'PAPER 6', 'CLS', 'SAVE "REC" PICTURE'); const rec = d.get('REC.TAP'); if (!rec) return { pass: false, detail: 'no REC.TAP' };
  mk('PART.TAP', rec.subarray(0, split(rec)[3][0] + 100));
  go('MODE 2', 'INK 0', 'PAPER 7', 'CLS', 'WHEN ERROR c, n', 'LOAD "PART" PICTURE', 'ELSE', 'POKE 63472, c', 'PLOT 100, 20', 'END WHEN');
  { const w = chipWide(k.m), cl = w.cell(2, 12); want('the failed load was caught', peek(k.m, 63472, 1)[0], 26);
    want('the loaded cell after a PLOT: paper', cl.paper, 6); want('the loaded cell after a PLOT: the pixel beside the dot', w.pixel(101, 20), 6); want('the dot', w.pixel(100, 20), 0); }
  notes.push('a load cut inside the picture under WHEN ERROR: a later PLOT in mode 2 changes its dot, not the loaded cell');
  // a full disk
  const d2 = diskHost({ capacity: 20000 }); const k2 = kit(ctx, { disk: d2 });
  k2.program(['MODE 2', 'SAVE "BIG" PICTURE']); k2.run();
  if (k2.err() !== 24 || k2.own() !== 0 || d2.names().length !== 0) bad.push(`a full disk: error ${k2.err()}, handle 3 ${k2.own()}, files ${d2.names().join()}`);
  notes.push('a full disk is 24 and leaves no file');
  // the forms
  go('IF 1 THEN SAVE "x"'); const t1 = k.text().join('|'); if (!/ERROR 24/.test(t1)) bad.push(`SAVE without PICTURE: ${t1.slice(-80)}`);
  go('IF 1 THEN LOAD "x"'); const t2 = k.text().join('|'); if (!/ERROR 24/.test(t2)) bad.push(`LOAD without PICTURE: ${t2.slice(-80)}`);
  notes.push('SAVE or LOAD without PICTURE in a program is compile error 24');
  // typed lines
  k.program(['REM keep']); const n0 = d.names().length;
  k.type('MODE 2'); k.type('SAVE "TYPED" PICTURE');
  if (d.get('TYPED.TAP')) bad.push('a typed SAVE "TYPED" PICTURE ran at once');
  k.run(); if (!d.get('TYPED.TAP')) bad.push('RUN did not run the stored SAVE "TYPED" PICTURE');
  k.program(['MODE 2']); k.type(':SAVE "IMM" PICTURE');
  if (!d.get('IMM.TAP')) bad.push(':SAVE "IMM" PICTURE did not run at once');
  void n0; k.ran = true;
  notes.push('a typed SAVE "x" PICTURE is stored, RUN saves; :SAVE "x" PICTURE runs at once');
  // the name as typed
  go('MODE 2', 'SAVE "Low.tap" PICTURE'); const lo = d.get('LOW.TAP');
  if (!lo || Buffer.from(lo.subarray(4, 14)).toString('latin1') !== 'Low.tap   ') bad.push(`header name: ${lo && Buffer.from(lo.subarray(4, 14)).toString('latin1')}`);
  go('MODE 2', 'SAVE "c:MiXed" PICTURE'); const mx = d.get('MIXED.TAP');
  if (!mx || Buffer.from(mx.subarray(4, 14)).toString('latin1') !== 'MiXed     ') bad.push(`header name with prefix: ${mx && Buffer.from(mx.subarray(4, 14)).toString('latin1')}`);
  want('LOAD takes any header name', go('LOAD "low" PICTURE'), 0);
  notes.push('the header holds the name as typed (case and extension), LOAD takes any header name');
  // m:
  go('RAMDISK 400'); want('RAMDISK', k.err(), 0);
  want('SAVE to m:', go('MODE 2', 'CIRCLE 50,50,30', 'SAVE "m:PM" PICTURE'), 0);
  const pm = partGet(k.m, 1, 'PM.TAP'); if (!pm || pm.length !== 52274) bad.push(`m:PM.TAP: ${pm && pm.length}`);
  if (d.get('PM.TAP')) bad.push('the m: file also on c:');
  want('LOAD from m:', go('MODE 3', 'LOAD "m:PM" PICTURE'), 0);
  notes.push('c: and m: both work (52,274 B in mode 2)');
  void peek;
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p82-errors');
