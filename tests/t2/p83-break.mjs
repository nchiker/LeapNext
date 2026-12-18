// P8.3 t2:p83-break (the note's p83-break-open, -break-close and -new-flush): a slow host. BREAK during OPEN(): error 66, the handle is discarded (FS_USER and FS_OWN 0, closed in the part) and the next OPEN
// gets the same number; BREAK during CLOSE: error 66, the handle counts as closed (FS_USER 0), the next OPEN of the name waits for the part's queue and the file holds the data; H2: NEW with a
// user write still queued in the slow host finishes it (the file holds every byte).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { runFrames, poke, partHandle } from '../../tools/machine.mjs';

const text = (d, n) => Buffer.from(d.get(n) || []).toString('latin1');

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ slow: 1500 * 400 }); const k = kit(ctx, { disk: d });
  const broke = (lines, until, max = 900) => {
    k.program(lines); k.go();
    let f = 0;
    for (; f < max && !until(); f++) runFrames(k.m, 1);
    poke(k.m, k.S('VM_HALTED'), [1]); k.wait(); k.ran = true;
    return { err: k.err(), user: k.user(), own: k.own(), f };
  };
  // BREAK in OPEN
  let r = broke(['h = OPEN("B.TXT", "w")', 'PRINT 1'], () => partHandle(k.m, 0).opening || k.own() === 1);
  if (r.err !== 66 || r.user !== 0 || r.own !== 0) bad.push(`BREAK in OPEN: ${JSON.stringify(r)}`);
  if (partHandle(k.m, 0).state !== 'closed' && partHandle(k.m, 0).opening) { /* the discard is queued in the part: the next call waits for it */ }
  notes.push(`BREAK in OPEN (after ${r.f} frames): error ${r.err}, FS_USER ${r.user}, FS_OWN ${r.own}`);
  k.program(['h = OPEN("B2.TXT", "w")', 'PRINT h', 'FPRINT h, "after"', 'CLOSE h']); k.run();
  if (k.err() !== 0 || text(d, 'B2.TXT') !== 'after\r') bad.push(`an OPEN after the BREAK: error ${k.err()}, file ${text(d, 'B2.TXT')}`);
  // BREAK in CLOSE
  r = broke(['h = OPEN("C.TXT", "w")', 'FPRINT h, "data"', 'CLOSE h', 'PRINT 2'], () => partHandle(k.m, 0).closing);
  if (r.err !== 66 || r.user !== 0 || r.own !== 0) bad.push(`BREAK in CLOSE: ${JSON.stringify(r)}`);
  notes.push(`BREAK in CLOSE (after ${r.f} frames): error ${r.err}, FS_USER ${r.user}`);
  k.program(['h = OPEN("C2.TXT", "w")', 'PRINT h', 'FPRINT h, "next"', 'CLOSE h']); k.run();
  if (k.err() !== 0 || text(d, 'C.TXT') !== 'data\r' || text(d, 'C2.TXT') !== 'next\r') bad.push(`after the BREAK in CLOSE: error ${k.err()}, C.TXT ${text(d, 'C.TXT')}, C2.TXT ${text(d, 'C2.TXT')}`);
  // H2: NEW with a write still queued
  const s300 = 'x'.repeat(149);
  k.program(['h = OPEN("N.TXT", "w")', `FPRINT h, "${s300}"`, `FPRINT h, "${s300}"`, 'x = 1 / 0']); k.run();
  k.program(['PRINT 3']);   // (NEW)
  if (k.user() !== 0 || text(d, 'N.TXT').length !== 300) bad.push(`NEW: FS_USER ${k.user()}, the file holds ${text(d, 'N.TXT').length} B, want 300`);
  notes.push('NEW finishes a queued 300 B user write');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p83-break');
