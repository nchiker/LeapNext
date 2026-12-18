// P8.1 t2:p81-errors: each failure of the part (codes 1 to 11) reaches a program as run-time error 20 + the code through FILES, DELETE, COPY and RAMDISK: 21 no media, 22 not found, 23 bad name, 24 full, 25 read only,
// 26 a failed host call, 30 wrong state, 31 the host did not answer (a hung host: 180 frames), with BREAK (66) a separate case in t2:p81-files. Handle 3 and the destination handle are closed after every error (FS_OWN 0).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, part } from '../lib/p81.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const files = { 'A.TXT': Uint8Array.from({ length: 600 }, (_, i) => i & 255) };
  const mk = (opt) => kit(ctx, { disk: diskHost({ files, ...opt }) });
  const check = (tag, k, line, want) => {
    k.program([line]); k.run();
    if (k.err() !== want) bad.push(`${tag}: ${line} gave ${k.err()}, want ${want}`);
    if (k.own() !== 0) bad.push(`${tag}: FS_OWN ${k.own()} after ${line}`);
    for (let h = 0; h < 4; h++) { part(k.m, 0xC4, h); if (part(k.m, 0xC1) & 0x20) { bad.push(`${tag}: handle ${h} open after ${line}`); break; } }
  };
  { const k = mk({ mediaOn: false }); for (const l of ['FILES', 'DELETE "A.TXT"', 'COPY "A.TXT" TO "B.TXT"']) check('no media', k, l, 21); }
  { const k = mk({}); for (const l of ['DELETE "NOPE"', 'COPY "NOPE" TO "B.TXT"']) check('not found', k, l, 22); for (const l of ['FILES "x"', 'DELETE "A B"', 'COPY "A B" TO "C"', 'COPY "A.TXT" TO "A B"']) check('bad name', k, l, 23); check('over', k, 'RAMDISK 1025', 24); }
  { const k = mk({ readOnly: true }); check('read only', k, 'DELETE "A.TXT"', 25); check('read only', k, 'COPY "A.TXT" TO "B.TXT"', 25); }
  { const k = mk({ capacity: 700 }); check('full', k, 'COPY "A.TXT" TO "B.TXT"', 24); }
  for (const [method, line] of [['dir', 'FILES'], ['erase', 'DELETE "A.TXT"'], ['write', 'COPY "A.TXT" TO "B.TXT"'], ['read', 'COPY "A.TXT" TO "B.TXT"']]) {
    const k = mk({ fail: { method, after: 1 } }); check(`failed ${method}`, k, line, 26);
  }
  { const k = mk({}); check('state', k, 'COPY "A.TXT" TO "A.TXT"', 30); }
  for (const [method, line] of [['dir', 'FILES'], ['erase', 'DELETE "A.TXT"'], ['open', 'COPY "A.TXT" TO "B.TXT"']]) {
    const k = mk({ hangAfter: { method, after: 0 } }); check(`hung ${method}`, k, line, 31);
  }
  notes.push('21 22 23 24 25 26 30 31 through FILES, DELETE, COPY and RAMDISK; FS_OWN 0 and no handle open after each');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') + (bad.length > 5 ? ` (+${bad.length - 5})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-errors');
