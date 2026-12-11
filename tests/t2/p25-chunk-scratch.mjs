// P2.5 T2 t2:p25-chunk-scratch (Risk 4: CHUNK_BUF, TOKEN_BUF and DETOK_BUF are the commands' scratch): RUN after typing a program and RUN after SAVE, NEW, LOAD of it give the same screen rows and the same variable values; a LOAD CODE (24 B of header read
// into CHUNK_BUF), a VERIFY CODE and a long LOAD (a 9 KB program through CHUNK_BUF in 256-byte pieces) between the LOAD and the RUN leave the RUN unaffected; LIST rows are equal too.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const PROG = ['A = 0', 'S$ = ""', 'FOR I = 1 TO 5', 'A = A + I * I', 'S$ = S$ + "x"', 'NEXT I', 'PRINT A', 'PRINT S$', 'PRINT LEN(S$) + A'];

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], pool = SY.get('V2_SOURCE_END') - SY.get('PROG_AREA_START');
  const big = Array.from({ length: Math.floor(pool / 100) - 2 }, (_, i) => `REM ${String(i).padStart(3, '0')} ${'y'.repeat(88)}`).map((l) => l + '\r').join('');
  const d = diskHost({ files: { 'BIG.BAS': Uint8Array.from(Buffer.from(big, 'latin1')) } }), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
  F.boot();
  const runRows = () => { F.type('RUN'); const r = F.rows().join('|'); F.dismiss(); return r; };
  const listRows = () => { F.type('LIST'); const r = F.rows().join('|'); F.dismiss(); return r; };
  F.type('NEW'); for (const l of PROG) F.type(l);
  const typed = runRows(), typedList = listRows();
  F.cmd('SAVE "P"'); F.type('NEW'); F.cmd('LOAD "P"');
  const afterLoad = runRows(), afterList = listRows();
  if (afterLoad !== typed) bad.push('RUN rows after SAVE, NEW, LOAD differ from the typed program\'s');
  if (afterList !== typedList) bad.push('LIST rows after LOAD differ');
  if (!typed.includes('55') || !typed.includes('xxxxx')) bad.push('the typed program did not print 55 and xxxxx');
  // scratch use between the LOAD and the RUN
  poke(m, 40000, [1, 2, 3, 4, 5]); F.cmd('SAVE "C" CODE 40000,5'); F.cmd('LOAD "C" CODE'); F.cmd('VERIFY "C" CODE');
  if (runRows() !== typed) bad.push('RUN after LOAD CODE / VERIFY CODE differs');
  F.cmd('LOAD "BIG"'); if (F.end() === F.START) bad.push('the long LOAD stored nothing');
  F.cmd('LOAD "P"'); if (runRows() !== typed) bad.push('RUN after a long LOAD and a reload differs');
  notes.push(`RUN rows (${typed.replace(/\|+/g, '|').slice(0, 40)}...) equal after SAVE, NEW, LOAD; LIST equal; unaffected by LOAD CODE, VERIFY CODE and a ${pool}-byte LOAD between`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-chunk-scratch');
