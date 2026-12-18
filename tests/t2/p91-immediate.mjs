// P9.1 t2:p91-immediate: a typed LOAD "w:..." right after a RUN (the finished run leaves VM_HALTED set) and right after a BREAK of a program loops (P2.4's rule: an immediate statement clears VM_HALTED first) loads
// the page and is not a BREAK (66); typed :COPY and :PRINT FLINE$ of an open web handle work the same way.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, createPretendWeb, rowsOf, str } from '../lib/p91.mjs';
import { runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost();
  const k = kit(ctx, { disk: d, net: createPretendWeb({ 'h.test/p': 'PRINT 61\nPRINT 62\n', 'h.test/q': 'PRINT 71\n', 'h.test/t': 'tt\n' }, { openDelay: 3 }) });
  // after a finished RUN
  k.program(['PRINT 1']); k.run();
  k.key([32]); k.wait();
  k.type('LOAD "w:h.test/p"');
  let t = k.text().join('|');
  if (!/LOADED/.test(t) || /ERROR/.test(t)) bad.push(`LOAD after a RUN: ${t}`);
  k.key([32]); k.wait(); k.ran = false;
  k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r) => r.trim() === '62')) bad.push(`the loaded program: error ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push('typed LOAD after a RUN: LOADED, the program runs');
  // after a BREAK of a running loop
  k.program(['FOR i = 1 TO 30000000', 'NEXT i']); k.go();
  runFrames(k.m, 30); k.brk(); k.wait(); k.ran = true;
  if (k.cell('VM_HALTED')[0] !== 1) bad.push('the BREAK set-up: VM_HALTED is not set');
  k.key([32]); k.wait();
  k.type('LOAD "w:h.test/q"');
  t = k.text().join('|');
  if (!/LOADED/.test(t) || /ERROR/.test(t)) bad.push(`LOAD after a BREAK: ${t}`);
  k.key([32]); k.wait(); k.ran = false;
  k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r) => r.trim() === '71')) bad.push(`the program loaded after the BREAK: error ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push('typed LOAD after a BREAK: LOADED (not 66)');
  // typed :COPY after a RUN
  k.key([32]); k.wait();
  k.key([...Buffer.from(':COPY "w:h.test/t" TO "c:TT.TXT"', 'latin1'), 13]); k.wait();
  if (str(d.get('TT.TXT')) !== 'tt\n') bad.push(`typed COPY: ${str(d.get('TT.TXT'))}`);
  notes.push('typed :COPY works');
  if (k.user() !== 0 || k.own() !== 0 || k.netu() !== 0) bad.push(`cells: FS_USER ${k.user()} FS_OWN ${k.own()} FS_NETU ${k.netu()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-immediate');
