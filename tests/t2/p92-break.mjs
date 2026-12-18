// P9.2 t2:p92-break: BREAK and the link. (1) BREAK in the send wait of FPRINT (every block lost, the host's retry set to a minute so the send stays pending): 66, the user handle stays (FS_USER, FS_NETU, FS_NETL) but the part's handle is
// ABORTed (it cannot resume a send): R1 of the note check: NO byte is written to the closed handle afterwards (a byte to a closed net handle is taken by the part as its address: the control below shows the part does that); the next
// FPRINT, FLINE$ and FEOF give 30, a CLOSE succeeds and clears the bits. (2) BREAK in FLINE$'s wait: 66, the handle stays open and the RECEIVE stays pending: the line sent afterwards arrives at the next FLINE$.
// (3) BREAK in the typed LOAD "n:2" wait: 66, the old program is kept, handle 3 is closed. (4) BREAK in the send wait of SAVE "n:2" (CLOSE sends it): 66, handle 3 aborted and cleared, the old program kept.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { runFrames, createPretendLan, station, world, start, startRun, typed, runAll, leave, rowsOf, netHandle, netStatus, TIMES } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan, { times: { ...TIMES, retryMs: 60000 } }), b = await station(ctx, lan);
  const w = world(lan, [a, b]);
  const st = (k, n = 0) => ({ user: k.user(), netu: k.netu(), netl: k.cell('FS_NETL')[0], own: k.own(), part: netHandle(k.m, n).state, addr: k.m.added.net.handles[n].address.length });
  // the control: a byte written to a closed net handle IS taken as its address
  const net = a.m.added.net;
  net.write(0xD4, 2, 0); net.write(0xD7, 65, 0);
  if (net.handles[2].address.length !== 1) bad.push('control: the part did not take a byte for a closed handle');
  net.write(0xD2, 7, 0); net.write(0xD4, 0, 0);
  if (net.handles[2].address.length !== 0) bad.push('control: ABORT did not forget the address');
  // (1) BREAK in the send wait of FPRINT
  lan.lose = () => true;
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "x"', 'PRINT "not here"']);
  startRun(a);
  await w.until(() => (netStatus(a.m) & 1) !== 0, 400);   // the send is pending (BUSY)
  await w.until(() => false, 200);
  if (a.idle || netHandle(a.m, 0).state !== 'link') bad.push(`the send is not pending: idle ${a.idle} part ${netHandle(a.m, 0).state}`);
  a.brk();
  if ((await w.until(() => a.idle, 4000)) < 0) bad.push('the BREAK did not end the send wait');
  runFrames(a.m, 2);
  let s = st(a);
  if (a.err() !== 66 || s.user !== 1 || s.netu !== 1 || s.netl !== 1 || s.part !== 'closed' || s.addr !== 0) bad.push(`BREAK in the send: error ${a.err()} ${JSON.stringify(s)}`);
  notes.push('BREAK in the send wait: 66, the user handle stays, the part handle is ABORTed, no byte went to the closed handle');
  let t = await typed(w, a, ':FPRINT 0, "after"');
  if (!/RUNTIME ERROR 30/.test(t) || st(a).addr !== 0) bad.push(`FPRINT after the ABORT: ${t} ${JSON.stringify(st(a))}`);
  t = await typed(w, a, ':PRINT FEOF(0)');
  if (!/RUNTIME ERROR 30/.test(t)) bad.push(`FEOF after the ABORT: ${t}`);
  t = await typed(w, a, ':CLOSE 0');
  s = st(a);
  if (/ERROR/.test(t) || s.user !== 0 || s.netu !== 0 || s.netl !== 0 || s.part !== 'closed' || s.addr !== 0) bad.push(`CLOSE after the ABORT: ${t} ${JSON.stringify(s)}`);
  notes.push('after the ABORT: FPRINT and FEOF give 30, CLOSE succeeds and clears the bits');
  // (2) BREAK in FLINE$'s wait; the RECEIVE stays pending
  lan.lose = () => false;
  b.program(['h = OPEN("n:1", "w")', 'x$ = FLINE$(h)', 'PRINT x$']);   // b opens n:1 and waits for a line
  startRun(b);
  await w.until(() => false, 300);
  if (b.idle) bad.push('FLINE$ did not wait');
  b.brk();
  await w.until(() => b.idle, 4000);
  s = st(b);
  if (b.err() !== 66 || s.user !== 1 || s.part !== 'link') bad.push(`BREAK in FLINE$: error ${b.err()} ${JSON.stringify(s)}`);
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "late"', 'CLOSE h']);
  await runAll(w, a);
  t = await typed(w, b, ':PRINT FLINE$(0)');
  if (!/late/.test(t) || /ERROR/.test(t)) bad.push(`the line after the BREAK: ${t}`);
  await typed(w, b, ':CLOSE 0');
  notes.push('BREAK in FLINE$: 66, the handle stays; the next FLINE$ gets the line sent after');
  // (3) BREAK in a typed LOAD
  a.program(['PRINT 41']);
  start(a, 'LOAD "n:2"');
  await w.until(() => false, 300);
  if (a.idle) bad.push('LOAD "n:2" did not wait');
  a.brk();
  await w.until(() => a.idle, 4000);
  t = a.text().join('|');
  if (!/RUNTIME ERROR 66|BREAK/.test(t) || a.own() !== 0 || a.netu() !== 0 || netHandle(a.m, 3).state !== 'closed') bad.push(`BREAK in LOAD: ${t} own ${a.own()} netu ${a.netu()} part ${netHandle(a.m, 3).state}`);
  a.key([32]); a.wait(); a.ran = false;
  let e = await runAll(w, a);
  if (e !== 0 || !rowsOf(a).some((r) => r.trim() === '41')) bad.push(`the old program after the BREAK in LOAD: ${e} ${rowsOf(a).join('|')}`);
  notes.push('BREAK in the typed LOAD: 66, handle 3 closed, the old program kept');
  // (4) BREAK in SAVE's send (every block lost again)
  lan.lose = () => true;
  a.program(['PRINT 42']);
  start(a, 'SAVE "n:2"');
  await w.until(() => (netStatus(a.m) & 1) !== 0, 2000);
  await w.until(() => false, 200);
  if (a.idle) bad.push('SAVE did not wait for its send');
  a.brk();
  await w.until(() => a.idle, 4000);
  t = a.text().join('|');
  if (!/RUNTIME ERROR 66|BREAK/.test(t) || a.own() !== 0 || a.netu() !== 0 || a.cell('FS_NETL')[0] !== 0 || netHandle(a.m, 3).state !== 'closed') bad.push(`BREAK in SAVE: ${t} own ${a.own()} netu ${a.netu()} part ${netHandle(a.m, 3).state}`);
  notes.push('BREAK in SAVE "n:2": 66, handle 3 aborted and cleared');
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-break');
