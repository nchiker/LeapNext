// P9.1 t2:p91-absent: a machine without the network part ($D0 reads 0: net: null) and one whose switch is off both give 41 at OPEN, COPY and typed LOAD of a w: name; nothing is left open (FS_USER, FS_OWN, FS_NETU 0);
// the storage words are untouched (a c: file still loads and copies); NEW on the machine without the part changes nothing.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, createPretendWeb, rowsOf, latin, str } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const off = createPretendWeb({ 'h.test/x': 'PRINT 1\n' });
  off.setOn(false);
  for (const [label, net] of [['no network part', null], ['switch off', off]]) {
    const d = diskHost({ files: { 'P.BAS': latin('PRINT 8\r'), 'A.TXT': latin('a\r') } });
    const k = kit(ctx, { disk: d, net });
    const e1 = (lines) => { k.program(lines); k.run(); return k.err(); };
    const x = [e1(['h = OPEN("w:h.test/x", "r")']), e1(['COPY "w:h.test/x" TO "c:Y.DAT"'])];
    if (x.join() !== '41,41') bad.push(`${label}: OPEN ${x[0]}, COPY ${x[1]}`);
    if (d.get('Y.DAT')) bad.push(`${label}: COPY made a file`);
    k.program(['PRINT 3']); k.type('LOAD "w:h.test/x"');
    if (!/RUNTIME ERROR 41/.test(k.text().join('|'))) bad.push(`${label}: typed LOAD: ${k.text().join('|')}`);
    k.key([32]); k.wait();
    k.run();
    if (k.err() !== 0 || !rowsOf(k).some((r) => r.trim() === '3')) bad.push(`${label}: the old program after the 41: ${k.err()} ${rowsOf(k).join('|')}`);
    if (k.user() !== 0 || k.own() !== 0 || k.netu() !== 0) bad.push(`${label}: FS_USER ${k.user()} FS_OWN ${k.own()} FS_NETU ${k.netu()}`);
    // storage still works
    k.program(['PRINT 3']);
    k.type('LOAD "P"'); k.key([32]); k.wait(); k.run();
    if (k.err() !== 0 || !rowsOf(k).some((r) => r.trim() === '8')) bad.push(`${label}: LOAD "P" from c: ${k.err()} ${rowsOf(k).join('|')}`);
    const y = e1(['COPY "c:A.TXT" TO "c:B.TXT"']);
    if (y !== 0 || str(d.get('B.TXT')) !== 'a\r') bad.push(`${label}: COPY on c: ${y}`);
    notes.push(`${label}: OPEN, COPY and typed LOAD give 41; c: words unaffected`);
    ctx.release(k.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-absent');
