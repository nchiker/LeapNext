// P8.1 t2:p81-copy: COPY "a" TO "b" on c: and m: (both directions, across volumes): sizes 0, 255, 256, 257, 70,000 byte for byte; an existing target is replaced; a full disk keeps the old target (error 24);
// onto the same name error 30, the same name on the other volume works; a missing source 22; a bad name 23; handle 3 and the destination handle are closed after every call; the COPY of numbers (the box form) still works.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, part } from '../lib/p81.mjs';
import { partPut, partGet } from '../../tools/machine.mjs';

const data = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);
export default async function run(ctx) {
  const bad = [], notes = [];
  const sizes = [0, 255, 256, 257, 70000];
  const files = Object.fromEntries(sizes.map((n) => [`S${n}.DAT`, data(n, n)]));
  files['OLD.DAT'] = data(10, 99);
  const d = diskHost({ files });
  const k = kit(ctx, { disk: d });
  const go = (line) => { k.program([line]); k.run(); return k.err(); };
  const eq = (a, b) => a && b && a.length === b.length && Buffer.from(a).equals(Buffer.from(b));
  for (const n of sizes) {
    const e = go(`COPY "S${n}.DAT" TO "T${n}.DAT"`);
    if (e !== 0 || !eq(d.get(`T${n}.DAT`), files[`S${n}.DAT`])) bad.push(`c: to c: ${n} B: error ${e}, copy ${d.get(`T${n}.DAT`)?.length}`);
    if (k.own() !== 0) bad.push(`FS_OWN ${k.own()} after ${n}`);
  }
  notes.push('c: to c: 0, 255, 256, 257, 70,000 B byte for byte');
  if (go('COPY "S257.DAT" TO "OLD.DAT"') !== 0 || !eq(d.get('OLD.DAT'), files['S257.DAT'])) bad.push('an existing target was not replaced');
  k.ram(256);
  for (const n of [0, 257, 70000]) {
    if (go(`COPY "c:S${n}.DAT" TO "m:M${n}.DAT"`) !== 0 || !eq(partGet(k.m, 1, `M${n}.DAT`), files[`S${n}.DAT`])) bad.push(`c: to m: ${n} B: error ${k.err()}`);
    if (go(`COPY "m:M${n}.DAT" TO "c:B${n}.DAT"`) !== 0 || !eq(d.get(`B${n}.DAT`), files[`S${n}.DAT`])) bad.push(`m: to c: ${n} B: error ${k.err()}`);
  }
  if (go('COPY "m:M257.DAT" TO "M257.DAT"') !== 0 || !eq(d.get('M257.DAT'), files['S257.DAT'])) bad.push('the same name on the other volume');
  notes.push('c: to m:, m: to c: and the same name across volumes');
  if (go('COPY "S0.DAT" TO "S0.DAT"') !== 30) bad.push(`onto itself: ${k.err()}`);
  if (go('COPY "NOPE.DAT" TO "X.DAT"') !== 22 || d.get('X.DAT')) bad.push(`missing source: ${k.err()}`);
  if (go('COPY "A B" TO "X.DAT"') !== 23 || go('COPY "S0.DAT" TO "A B"') !== 23) bad.push(`bad names: ${k.err()}`);
  if (go('COPY "S0.DAT" TO "X" + CHR$(34) + "Y"') !== 23) bad.push('a quote in the target name');
  if (k.own() !== 0) bad.push(`FS_OWN ${k.own()} after the errors`);
  for (let h = 0; h < 4; h++) { part(k.m, 0xC4, h); if (part(k.m, 0xC1) & 0x20) bad.push(`handle ${h} left open`); }
  notes.push('onto itself 30, missing 22, bad names 23, no handle left open');
  // a full disk keeps the old target
  const d2 = diskHost({ files: { 'BIG.DAT': data(3000, 1), 'OLD.DAT': data(200, 2) }, capacity: 3500 });
  const k2 = kit(ctx, { disk: d2 });
  k2.program(['COPY "BIG.DAT" TO "OLD.DAT"']); k2.run();
  if (k2.err() !== 24 || !eq(d2.get('OLD.DAT'), data(200, 2))) bad.push(`full disk: error ${k2.err()}, old target ${d2.get('OLD.DAT')?.length} B`);
  if (k2.own() !== 0) bad.push('full disk: FS_OWN left set');
  k2.program(['COPY "BIG.DAT" TO "NEW.DAT"']); k2.run();
  if (k2.err() !== 24 || d2.get('NEW.DAT')) bad.push(`full disk, new target: error ${k2.err()}, ${d2.get('NEW.DAT')?.length}`);
  notes.push('full disk: 24 and the old target is kept, no half file');
  // the box form of COPY is untouched
  k2.program(['COPY 0, 0, 7, 7 TO 20, 20']); k2.run();
  if (k2.err() !== 0 && k2.err() !== 14) bad.push(`COPY box form: error ${k2.err()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-copy');
