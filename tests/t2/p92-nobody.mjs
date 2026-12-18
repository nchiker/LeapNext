// P9.2 t2:p92-nobody: no machine has the number (OPEN does not look, the first send does: five tries of the host, 49). (1) FPRINT to "n:9": 49, the handle stays open with the part's error cleared, a typed CLOSE closes it (nothing was
// delivered, so no end mark is owed). (2) A typed SAVE "n:9": 49 at the CLOSE that sends it, the old program kept, handle 3 aborted and cleared (FS_OWN, FS_NETU, FS_NETL 0). (3) LOAD "n:9" waits for as long as it takes (W2: it
// does not time out in 400 frames) and ends only at BREAK. (4) OPEN "n:70" (a number the part refuses) is 43, OPEN "n:x" and "n:123" are 23, "n:" alone is 23 (FPRINT on a w: handle is 30: t2:p91-web-open).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { createPretendLan, station, world, start, typed, runAll, leave, rowsOf, netHandle } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan);
  const w = world(lan, [a]);
  const cells = () => ({ user: a.user(), own: a.own(), netu: a.netu(), netl: a.cell('FS_NETL')[0], p0: netHandle(a.m, 0).state, p3: netHandle(a.m, 3).state });
  a.program(['h = OPEN("n:9", "w")', 'FPRINT h, "x"', 'PRINT "not here"']);
  let e = await runAll(w, a);
  let s = cells();
  if (e !== 49 || s.user !== 1 || s.netl !== 1 || s.p0 !== 'link' || netHandle(a.m, 0).err !== 0) bad.push(`FPRINT to n:9: error ${e} ${JSON.stringify(s)}`);
  let t = await typed(w, a, ':CLOSE 0');
  s = cells();
  if (/ERROR/.test(t) || s.user !== 0 || s.p0 !== 'closed') bad.push(`CLOSE after it: ${t} ${JSON.stringify(s)}`);
  notes.push('FPRINT to a number nobody has: 49, handle open, CLOSE closes it');
  a.program(['PRINT 5']);
  t = await typed(w, a, 'SAVE "n:9"');
  s = cells();
  if (!/RUNTIME ERROR 49/.test(t) || s.own !== 0 || s.netu !== 0 || s.netl !== 0 || s.p3 !== 'closed') bad.push(`SAVE "n:9": ${t} ${JSON.stringify(s)}`);
  a.key([32]); a.wait(); a.ran = false;
  e = await runAll(w, a);
  if (e !== 0 || !rowsOf(a).some((r) => r.trim() === '5')) bad.push(`the program after the failed SAVE: ${e} ${rowsOf(a).join('|')}`);
  notes.push('SAVE "n:9": 49, the old program kept, handle 3 cleared');
  a.key([32]); a.wait(); a.ran = false;
  start(a, 'LOAD "n:9"');
  const f0 = a.frames();
  await w.until(() => a.frames() - f0 > 400 || a.idle, 40000);
  if (a.idle) bad.push(`LOAD "n:9" ended by itself: ${a.text().join('|')}`);
  a.brk();
  await w.until(() => a.idle, 4000);
  t = a.text().join('|');
  if (!/RUNTIME ERROR 66|BREAK/.test(t)) bad.push(`LOAD "n:9" at BREAK: ${t}`);
  notes.push('LOAD "n:9" waits (no deadline) and ends at BREAK');
  a.ran = true;
  for (const [name, want] of [['n:70', 43], ['n:x', 23], ['n:123', 23], ['n:', 23], ['n:0', 0]]) {
    a.program([`h = OPEN("${name}", "w")`, 'CLOSE h']);
    e = await runAll(w, a);
    if (e !== want) bad.push(`OPEN "${name}": error ${e} (want ${want})`);
  }
  notes.push('OPEN "n:70" 43; "n:x", "n:123", "n:" 23; "n:0" opens (all)');
  leave(a);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-nobody');
