// P9.2 t2:p92-retry: the link's retry model. (1) The CLOSE of a link that has sent something owes an end mark; with every block lost the host tries five times (40 ms in the test) and the CLOSE gives 49 (the part's "nobody there",
// the host's own error after five tries): the handle stays open (FS_USER, FS_NETU, FS_NETL kept, the part's handle still a link), a second CLOSE with nothing written in between closes it and clears the bits (R3 of the part).
// (2) A FPRINT with every block lost gives 49 too; the part's error is cleared (DROP) and the handle stays open, so with the network back a typed :FPRINT works and the line arrives once.
// (3) Five tries are a bound of real time (the host's), well inside the 3,700-frame wait: no 31.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { createPretendLan, station, world, startRun, typed, leave, rowsOf, netHandle, runAll, str } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan), b = await station(ctx, lan);
  const w = world(lan, [a, b]);
  const open = (k) => ({ user: k.user(), netu: k.netu(), netl: k.cell('FS_NETL')[0], part: netHandle(k.m, 0).state, err: netHandle(k.m, 0).err });
  // (1) CLOSE with every block lost
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "a"', 'x = 1 / 0']);
  let e = await runAll(w, a);
  if (e !== 5 || open(a).user !== 1 || open(a).part !== 'link') bad.push(`set-up: error ${e} ${JSON.stringify(open(a))}`);
  lan.lose = () => true;
  let f0 = a.frames();
  let t = await typed(w, a, ':CLOSE 0');
  const used = (a.frames() - f0) & 0xFFFF;
  if (!/RUNTIME ERROR 49/.test(t)) bad.push(`CLOSE with every block lost: ${t}`);
  let s = open(a);
  if (s.user !== 1 || s.netu !== 1 || s.netl !== 1 || s.part !== 'link') bad.push(`after the failed CLOSE the handle must stay: ${JSON.stringify(s)}`);
  if (used > 3000) bad.push(`the failed CLOSE took ${used} frames`);
  t = await typed(w, a, ':CLOSE 0');
  s = open(a);
  if (/ERROR/.test(t) || s.user !== 0 || s.netu !== 0 || s.netl !== 0 || s.part !== 'closed') bad.push(`the second CLOSE: ${t} ${JSON.stringify(s)}`);
  notes.push(`CLOSE with every block lost: 49 after ${used} frames, the handle stays; the second CLOSE closes it`);
  // (2) FPRINT with every block lost, then the network back
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "b"']);
  e = await runAll(w, a);
  s = open(a);
  if (e !== 49 || s.user !== 1 || s.netl !== 1 || s.part !== 'link' || s.err !== 0) bad.push(`FPRINT with every block lost: error ${e} ${JSON.stringify(s)} (the part's error must be cleared)`);
  lan.lose = () => false;
  t = await typed(w, a, ':FPRINT 0, "c"');
  if (/ERROR/.test(t)) bad.push(`:FPRINT after the loss: ${t}`);
  t = await typed(w, a, ':CLOSE 0');
  s = open(a);
  if (/ERROR/.test(t) || s.user !== 0 || s.part !== 'closed') bad.push(`CLOSE after the loss: ${t} ${JSON.stringify(s)}`);
  // B reads what came: "a", then "c", then the end mark (the failed CLOSE's end mark and "b" never arrived)
  b.program(['h = OPEN("n:1", "r")', 'FOR i = 1 TO 3', 'PRINT "["; FLINE$(h); "]"', 'NEXT i', 'CLOSE h']);
  e = await runAll(w, b);
  const rb = rowsOf(b).map((r) => r.trim());
  if (e !== 0 || rb.join('') !== '[a][c][]') bad.push(`what B received: error ${e} ${rb.join('')} (want [a][c][]: a, c, the end mark; the end mark of the failed CLOSE and b were lost for good)`);
  notes.push('FPRINT with every block lost: 49, the part error cleared, the handle open; with the network back FPRINT works and the line arrives once');
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-retry');
