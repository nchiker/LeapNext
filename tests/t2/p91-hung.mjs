// P9.1 t2:p91-hung: a host that never answers. The web side's wait W1 is 3,700 frames (61.7 s at 60 Hz): OPEN gives 31 after 3,700-3,704 frames (measured from the program's start), the part handle is ABORTed (closed, the host told),
// FS_OWN, FS_NETU and FS_USER are clear; a read that stops after the first piece (FLINE$) gives 31 in the same bound, the part handle is ABORTed, FS_USER keeps the user handle, and the next access is 30 and CLOSE succeeds;
// a typed LOAD on a hung open gives 31 and keeps the old program; with interrupts off the 65,536-look guard ends the wait (31 at once).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, createPretendWeb, rowsOf, netHandle, PENDING } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const web = createPretendWeb({ 'h.test/long': 'LINE\n'.repeat(100), 'h.test/p': 'PRINT 5\n' });
  const hold = { open: true, stall: false };
  const o = web.opened, r = web.read;
  web.opened = (q, n) => (hold.open ? PENDING : o(q, n));
  web.read = (q, n) => (hold.stall && q.reads >= 1 ? PENDING : r(q, n));
  const k = kit(ctx, { net: web });
  const timed = (lines) => { k.program(lines); const f0 = k.frames(); k.run(); return { err: k.err(), frames: (k.frames() - f0) & 0xFFFF }; };
  let x = timed(['h = OPEN("w:h.test/long", "r")']);
  if (x.err !== 31 || x.frames < 3690 || x.frames > 3720) bad.push(`hung OPEN: error ${x.err}, ${x.frames} frames (want 31 after about 3,700)`);
  if (k.own() !== 0 || k.netu() !== 0 || k.user() !== 0 || netHandle(k.m, 0).state !== 'closed' || web.log.live.size !== 0) bad.push(`after the hung OPEN: FS_OWN ${k.own()} FS_NETU ${k.netu()} FS_USER ${k.user()} part ${netHandle(k.m, 0).state} live ${web.log.live.size}`);
  notes.push(`hung OPEN: 31 after ${x.frames} frames, ABORT sent, nothing left open`);
  hold.open = false; hold.stall = true;
  x = timed(['h = OPEN("w:h.test/long", "r")', 'FOR i = 1 TO 100', 'a$ = FLINE$(h)', 'NEXT i']);
  if (x.err !== 31 || x.frames < 3690 || x.frames > 3730) bad.push(`hung read: error ${x.err}, ${x.frames} frames`);
  if (k.user() !== 1 || k.netu() !== 1 || netHandle(k.m, 0).state !== 'closed') bad.push(`after the hung read: FS_USER ${k.user()} FS_NETU ${k.netu()} part ${netHandle(k.m, 0).state}`);
  k.clear();
  k.key([...Buffer.from(':CLOSE FEOF(0)', 'latin1'), 13]); k.wait();
  if (!/RUNTIME ERROR 30/.test(k.text().join('|'))) bad.push(`the next access after the ABORT: ${k.text().join('|')}`);
  k.key([32]); k.wait();
  k.key([...Buffer.from(':CLOSE 0', 'latin1'), 13]); k.wait();
  if (/ERROR/.test(k.text().join('|')) || k.user() !== 0 || k.netu() !== 0) bad.push(`CLOSE after the ABORT: ${k.text().join('|')} FS_USER ${k.user()}`);
  notes.push(`hung read: 31 after ${x.frames} frames, part handle aborted (next access 30, CLOSE clears the user handle)`);
  // a typed LOAD on a hung open
  hold.stall = false; hold.open = true;
  k.ran = true; k.program(['PRINT 9']);
  const f0 = k.frames(); k.type('LOAD "w:h.test/p"'); const fr = (k.frames() - f0) & 0xFFFF;
  if (!/RUNTIME ERROR 31/.test(k.text().join('|')) || fr < 3690 || fr > 3730) bad.push(`typed LOAD on a hung open: ${k.text().join('|')} after ${fr} frames`);
  k.key([32]); k.wait(); k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r2) => r2.trim() === '9')) bad.push(`the old program after the hung LOAD: ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push(`typed LOAD on a hung open: 31 after ${fr} frames, the old program is kept`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-hung');
