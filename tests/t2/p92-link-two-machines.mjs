// P9.2 t2:p92-link-two-machines: two machines, each a full LeapNext on HW's own link host, over a pretend network that loses one block in three (HW's tests/link.mjs method). Machine A (number 1) and machine B (number 2):
// (1) a program travels: B types LOAD "n:1" first and waits (W2, no deadline), A types SAVE "n:2"; B then runs what it received; (2) a text link both ways (B first reads the end mark the SAVE's CLOSE left in its mailbox: FLINE$ "", FEOF 1, as in HW's own link test): A's program opens "n:2" and sends two lines with FPRINT, B's program
// opens "n:1", reads them with FLINE$, answers with FPRINT, reads the end mark A's CLOSE leaves (FLINE$ gives "", FEOF is 1); every line arrives once, in order, and nothing is left open (FS_USER, FS_NETU, FS_NETL, the part's handles).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { runFrames, createPretendLan, station, world, start, startRun, typed, runAll, leave, rowsOf, netHandle, sleep } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan), b = await station(ctx, lan);
  if (a.link.number() !== 1 || b.link.number() !== 2) bad.push(`numbers ${a.link.number()} ${b.link.number()}`);
  let n = 0, lost = 0;
  lan.lose = () => { if (n++ % 3 === 2) { lost++; return true; } return false; };
  const w = world(lan, [a, b]);
  // (1) a program from A to B
  a.program(['PRINT 111', 'FOR i = 1 TO 3', 'PRINT 200 + i', 'NEXT i']);
  b.program(['PRINT 999']);
  start(b, 'LOAD "n:1"');
  await w.until(() => false, 60);                       // B waits: the program has not come
  if (b.idle) bad.push('LOAD "n:1" did not wait for the program');
  start(a, 'SAVE "n:2"');
  if ((await w.until(undefined, 20000)) < 0) bad.push('SAVE / LOAD did not finish');
  const ta = a.text().join('|'), tb = b.text().join('|');
  if (/ERROR/.test(ta + tb)) bad.push(`SAVE or LOAD: ${ta} / ${tb}`);
  b.key([32]); b.wait(); b.ran = false;
  let e = await runAll(w, b);
  if (e !== 0 || !['111', '201', '202', '203'].every((s) => rowsOf(b).some((r) => r.trim() === s)) || rowsOf(b).some((r) => r.trim() === '999')) bad.push(`the program B received: error ${e} ${rowsOf(b).join('|')}`);
  if (a.user() !== 0 || a.own() !== 0 || a.netu() !== 0 || b.own() !== 0 || b.netu() !== 0 || netHandle(a.m, 3).state !== 'closed' || netHandle(b.m, 3).state !== 'closed') bad.push('handle 3 left open after SAVE / LOAD');
  notes.push(`SAVE "n:2" / LOAD "n:1": the program arrived and ran (${lost} blocks lost so far)`);
  // (2) lines both ways
  a.key([32]); a.wait(); a.ran = false;
  b.program(['h = OPEN("n:1", "r")', 'e0$ = FLINE$(h)', 'PRINT "old"; LEN(e0$); FEOF(h)', 'PRINT FLINE$(h)', 'PRINT FLINE$(h)', 'FPRINT h, "reply"', 'e$ = FLINE$(h)', 'PRINT "end"; LEN(e$); FEOF(h)', 'CLOSE h']);
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "hello"', 'FPRINT h, "two"', 'PRINT FLINE$(h)', 'CLOSE h', 'PRINT "A done"']);
  startRun(b); startRun(a);
  if ((await w.until(undefined, 60000)) < 0) bad.push('the two programs did not finish');
  runFrames(a.m, 2); runFrames(b.m, 2);
  const ra = rowsOf(a).map((r) => r.trim()), rb = rowsOf(b).map((r) => r.trim());
  if (a.err() !== 0 || b.err() !== 0) bad.push(`errors A ${a.err()} B ${b.err()}: ${ra.join('|')} / ${rb.join('|')}`);
  if (!(/^old\s*0\s*1$/.test(rb[0] ?? '') && rb[1] === 'hello' && rb[2] === 'two' && /^end\s*0\s*1$/.test(rb[3] ?? ''))) bad.push(`B printed ${rb.join('|')}`);
  if (ra[0] !== 'reply' || ra[1] !== 'A done') bad.push(`A printed ${ra.join('|')}`);
  for (const k of [a, b]) if (k.user() !== 0 || k.netu() !== 0 || k.cell('FS_NETL')[0] !== 0 || [0, 1, 2, 3].some((i) => netHandle(k.m, i).state !== 'closed')) bad.push('a handle was left open at the end');
  notes.push(`text link both ways: hello, two, reply, the end mark (FLINE$ "" and FEOF 1), ${lost} blocks lost in all, nothing left open`);
  if (lost < 3) bad.push(`only ${lost} blocks were lost: the retry path was not used`);
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-link-two-machines');
