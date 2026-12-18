// P9.1 t2:p91-break: BREAK in the waits of the web side (step 4's rule: the wait ends with 66; an owned handle is aborted and cleared; a user handle stays open and resumes).
// A host that holds its answers (hold = true) makes the waits: (1) BREAK in the OPEN of a user handle: 66, FS_USER, FS_OWN, FS_NETU 0, the part handle closed (ABORT), the host told (closed++); the next OPEN gets the same
// handle number and reads; (2) BREAK in FLINE$'s read wait: 66, the handle stays open (FS_USER, FS_NETU, part 'read'); with the host released a typed :CLOSE FEOF(0) works (FEOF is 0, so CLOSE 0: no error), proving the
// handle resumed; (3) BREAK in COPY's read wait (owned handle 3): 66, handle 3 aborted and cleared, the old destination file stays; (4) BREAK in a typed LOAD's open wait: 66, the old program is kept.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, createPretendWeb, rowsOf, latin, str, netHandle, PENDING } from '../lib/p91.mjs';
import { runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ files: { 'OLD.DAT': latin('old') } });
  const web = createPretendWeb({ 'h.test/t': 'one\ntwo\n', 'h.test/big': new Uint8Array(3000).fill(65), 'h.test/long': 'LINE\n'.repeat(100), 'h.test/p': 'PRINT 5\n' });
  const hold = { open: false, stall: false, n: 0 };
  const o = web.opened, r = web.read;
  web.opened = (q, n) => (hold.open ? PENDING : o(q, n));
  web.read = (q, n) => (hold.stall && q.reads >= 1 ? PENDING : r(q, n));   // the first piece comes, the next waits
  const k = kit(ctx, { disk: d, net: web });
  const broke = (lines, until, max = 600) => {
    k.program(lines); k.go();
    let f = 0;
    for (; f < max && !until(); f++) runFrames(k.m, 1);
    k.brk(); k.wait(); k.ran = true;
    return { err: k.err(), user: k.user(), own: k.own(), netu: k.netu(), f };
  };
  // (1) BREAK in OPEN
  hold.open = true;
  const c0 = web.log.closed;
  let x = broke(['h = OPEN("w:h.test/t", "r")', 'PRINT h'], () => netHandle(k.m, 0).state === 'opening');
  if (x.err !== 66 || x.user !== 0 || x.own !== 0 || x.netu !== 0 || netHandle(k.m, 0).state !== 'closed' || web.log.closed !== c0 + 1) bad.push(`BREAK in OPEN: ${JSON.stringify(x)}, part ${netHandle(k.m, 0).state}, closed ${web.log.closed - c0}`);
  hold.open = false;
  k.program(['h = OPEN("w:h.test/t", "r")', 'PRINT h; FLINE$(h)', 'CLOSE h']); k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r2) => r2.replace(/\s+/g, '') === '0one')) bad.push(`an OPEN after that BREAK: error ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push(`BREAK in OPEN (after ${x.f} frames): 66, handle aborted and cleared, the next OPEN gets 0`);
  // (2) BREAK in the read wait of FLINE$
  hold.stall = true;
  x = broke(['h = OPEN("w:h.test/long", "r")', 'FOR i = 1 TO 100', 'PRINT FLINE$(h)', 'NEXT i'], () => netHandle(k.m, 0).state === 'read' && ++hold.n > 40);
  if (x.err !== 66 || x.user !== 1 || x.netu !== 1 || netHandle(k.m, 0).state !== 'read') bad.push(`BREAK in FLINE$: ${JSON.stringify(x)}, part ${netHandle(k.m, 0).state}`);
  hold.stall = false;
  k.key([32]); k.wait();
  k.key([...Buffer.from(':CLOSE FEOF(0)', 'latin1'), 13]); k.wait();
  const t = k.text().join('|');
  if (/ERROR/.test(t) || k.user() !== 0 || k.netu() !== 0 || netHandle(k.m, 0).state !== 'closed') bad.push(`resume after BREAK in FLINE$: ${t}, FS_USER ${k.user()} FS_NETU ${k.netu()} part ${netHandle(k.m, 0).state}`);
  notes.push(`BREAK in FLINE$ (after ${x.f} frames): 66, the handle stays open; with the host released FEOF and CLOSE work`);
  // (3) BREAK in COPY
  k.key([32]); k.wait(); k.ran = false;
  hold.stall = true;
  x = broke(['COPY "w:h.test/big" TO "c:OLD.DAT"'], () => netHandle(k.m, 3).state === 'read' && ++hold.n > 40);
  if (x.err !== 66 || x.own !== 0 || x.netu !== 0 || x.user !== 0 || netHandle(k.m, 3).state !== 'closed' || str(d.get('OLD.DAT')) !== 'old') bad.push(`BREAK in COPY: ${JSON.stringify(x)}, part 3 ${netHandle(k.m, 3).state}, OLD.DAT ${str(d.get('OLD.DAT'))}`);
  hold.stall = false;
  k.program(['COPY "w:h.test/big" TO "c:NEW.DAT"']); k.run();
  if (k.err() !== 0 || d.get('NEW.DAT')?.length !== 3000) bad.push(`COPY after the BREAK: error ${k.err()} ${d.get('NEW.DAT')?.length}`);
  notes.push('BREAK in COPY: 66, handle 3 aborted, the old file stays; COPY works after');
  // (4) BREAK in a typed LOAD's open wait
  k.program(['PRINT 9']);
  hold.open = true;
  k.key([...Buffer.from('LOAD "w:h.test/p"', 'latin1'), 13]);
  runFrames(k.m, 30); k.brk(); k.wait();
  const t4 = k.text().join('|');
  if (!/RUNTIME ERROR 66/.test(t4) && !/BREAK/.test(t4)) bad.push(`BREAK in a typed LOAD: ${t4}`);
  if (k.own() !== 0 || k.netu() !== 0 || netHandle(k.m, 3).state !== 'closed') bad.push(`after the BREAK in LOAD: FS_OWN ${k.own()} FS_NETU ${k.netu()} part 3 ${netHandle(k.m, 3).state}`);
  hold.open = false;
  k.key([32]); k.wait(); k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r2) => r2.trim() === '9')) bad.push(`the old program after the BREAK in LOAD: ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push('BREAK in a typed LOAD: 66, handle 3 cleared, the old program kept');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-break');
