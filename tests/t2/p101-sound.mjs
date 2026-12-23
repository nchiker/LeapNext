// P10.1 t2:p101-sound: SOUND chip,r,v. Chip 1 writes the stock AY (the same register as SOUND r,v would), chip 2 writes AY 2 (registers $80-$8F of the pair); a number out of range (chip 1-2, r 0-15, v 0-255) is
// run-time error 14 with no register written at all; SOUND r,v still works as before; a fourth argument is a compile error; a float argument is truncated; the line LISTs back as typed.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  const j = (l) => l.map((x) => x.join()).join(';');
  const RUN = '7,255;8,0;9,0;10,0', RUN1 = '8,0;9,0;10,0';   // P12.9 (named change): RUN calls B5_E_HW function 0, which silences both chips: these writes on AY 2 and on chip 1 (its volumes only)
  // 1. both chips, live while the program waits at INPUT (the exit silences AY 2 afterwards)
  k.program(['SOUND 1,0,100', 'SOUND 1,1,3', 'SOUND 1,8,15', 'SOUND 1,15,255', 'SOUND 2,0,77', 'SOUND 2,1,2', 'SOUND 2,7,62', 'SOUND 2,8,12', 'SOUND 2,10,16', 'SOUND 2,6,20', 'INPUT a$']);
  k.clear(); k.run();
  const a1 = k.ay1(), a2 = k.ay2();
  if (a1[0] !== 100 || a1[1] !== 3 || a1[8] !== 15) bad.push(`chip 1: R0 ${a1[0]} R1 ${a1[1]} R8 ${a1[8]}`);
  if (a2[0] !== 77 || a2[1] !== 2 || a2[6] !== 20 || a2[7] !== 62 || a2[8] !== 12 || a2[10] !== 16) bad.push(`chip 2: R0 ${a2[0]} R1 ${a2[1]} R6 ${a2[6]} R7 ${a2[7]} R8 ${a2[8]} R10 ${a2[10]}`);
  if (j(k.log1) !== `${RUN1};0,100;1,3;8,15;15,255`) bad.push(`chip 1 writes: ${j(k.log1)}`);
  if (j(k.log2) !== `${RUN};0,77;1,2;7,62;8,12;10,16;6,20`) bad.push(`chip 2 writes: ${j(k.log2)}`);
  notes.push('SOUND 1 and SOUND 2 write exactly the named registers (four on chip 1, six on chip 2)');
  k.enter(); k.enter();
  // 2. the two-argument form is as before (register 1-16 of the stock chip, data), through SOUND_EXROM
  k.program(['SOUND 8,15', 'SOUND 1,7', 'INPUT a$']);
  k.clear(); k.run();
  if (j(k.log1) !== `${RUN1};8,15;1,7` || j(k.log2) !== RUN) bad.push(`SOUND r,v: chip 1 ${j(k.log1)}, chip 2 ${k.log2.length} writes`);
  notes.push('SOUND r,v unchanged');
  k.enter(); k.enter();
  // 3. a float is truncated; an expression works
  k.program(['a = 2', 'SOUND 2, a * 3.9, a + 0.9', 'INPUT a$']);
  k.clear(); k.run();
  if (k.err() !== 0 || j(k.log2) !== `${RUN};7,2`) bad.push(`SOUND 2, a*3.9, a+0.9: error ${k.err()}, chip 2 ${j(k.log2)}`);
  k.enter(); k.enter();
  // 4. out of range: error 14 and nothing written (the hard silence at RUN and at the exit are the only others)
  for (const args of ['0,1,1', '3,1,1', '-1,1,1', '1,16,1', '2,16,1', '1,-1,1', '2,1,256', '1,1,256', '1,1,-1', '1,100000,1', '1,1,65536']) {
    k.program(['SOUND 1,5,9', 'SOUND ' + args, 'SOUND 1,6,9']);
    k.clear(); k.run();
    const want = /00000|65536/.test(args) ? 15 : 14;   // a number beyond 16 bits is error 15 from the VM's own conversion (rst $18), before bank 5
    if (k.err() !== want || j(k.log1) !== `${RUN1};5,9;${RUN1}` || j(k.log2) !== `${RUN};${RUN}`) bad.push(`SOUND ${args}: error ${k.err()}, chip 1 [${j(k.log1)}], chip 2 [${j(k.log2)}]`);
    k.dismiss();
  }
  notes.push('11 out-of-range triples: error 14 (15 beyond 16 bits), no register written on either chip, the next statement does not run');
  // 5. a fourth argument and a missing third one are compile errors; nothing is written
  for (const line of ['SOUND 1,2,3,4', 'SOUND 1,2,']) {
    k.program([line]); k.clear(); k.run();
    if (k.log1.length || k.log2.length) bad.push(`${line}: writes ${k.log1.length}+${k.log2.length}`);
    if (!k.text().some((r) => /ERROR|EXPECT|SYNTAX|EXTRA/i.test(r))) bad.push(`${line}: no error message: ${k.text().filter((r) => r.trim()).join(' / ')}`);
    k.dismiss();
  }
  notes.push('SOUND 1,2,3,4 and SOUND 1,2, are compile errors, nothing written');
  // 6. the stored line lists back as typed
  k.program(['SOUND 2,8,15']); k.type('LIST');
  if (!k.text().some((r) => /SOUND 2, ?8, ?15/.test(r))) bad.push(`LIST: ${k.text().filter((r) => r.trim()).join(' / ')}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p101-sound');
