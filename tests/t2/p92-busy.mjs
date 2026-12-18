// P9.2 t2:p92-busy: a receiver whose mailbox is full (a sender's room is 4,096 bytes of lines): the sender's FPRINT waits (the part shows BUSY and WAITING, the program does not finish, no error) until the receiver reads;
// then every line arrives once and in order. 57 lines of 70 characters fill the room, so the 58th waits.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { createPretendLan, station, world, startRun, leave, rowsOf, netStatus, runFrames } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan), b = await station(ctx, lan);
  const w = world(lan, [a, b]);
  const LINES = 70;
  a.program(['h = OPEN("n:2", "w")', 'a$ = "0123456789012345678901234567890123456789012345678901234567890123456789"', 'FOR i = 1 TO ' + LINES, 'FPRINT h, a$', 'NEXT i', 'PRINT "sent"; i', 'CLOSE h']);
  startRun(a);
  const seen = await w.until(() => (netStatus(a.m) & 0x10) !== 0, 40000);
  if (seen < 0) bad.push('the sender never showed WAITING');
  const st = netStatus(a.m);
  if (a.idle || (st & 1) === 0 || (st & 0x10) === 0) bad.push(`the sender is not waiting: idle ${a.idle} status ${st.toString(16)}`);
  const f0 = a.frames();
  await w.until(() => false, 150);                       // a while longer: still waiting, no error
  if (a.idle || (netStatus(a.m) & 0x10) === 0) bad.push('the sender stopped waiting by itself');
  const held = b.link.held.reduce((n, x) => n + x.bytes, 0);
  if (held < 3900 || held > 4096) bad.push(`the receiver holds ${held} bytes (the room is 4,096)`);
  notes.push(`the sender waits (BUSY and WAITING) with ${held} bytes held at the receiver, for more than ${(a.frames() - f0) & 0xFFFF} frames`);
  // the receiver reads: the sender goes on
  b.program(['h = OPEN("n:1", "r")', 'c = 0', 'FOR i = 1 TO ' + LINES, 'x$ = FLINE$(h)', 'IF LEN(x$) = 70 THEN', 'c = c + 1', 'ENDIF', 'NEXT i', 'PRINT "got"; c', 'CLOSE h']);
  startRun(b);
  if ((await w.until(undefined, 80000)) < 0) bad.push('the two programs did not finish');
  runFrames(a.m, 2); runFrames(b.m, 2);
  const ra = rowsOf(a).map((r) => r.trim().replace(/\s+/g, ' ')), rb = rowsOf(b).map((r) => r.trim().replace(/\s+/g, ' '));
  if (a.err() !== 0 || b.err() !== 0) bad.push(`errors A ${a.err()} B ${b.err()}`);
  if (!ra.includes('sent' + (LINES + 1)) && !ra.some((r) => /^sent\s*71$/.test(r))) bad.push(`A printed ${ra.join('|')}`);
  if (!rb.some((r) => r === 'got' + LINES || r === 'got ' + LINES)) bad.push(`B printed ${rb.join('|')}`);
  notes.push(`after the receiver read: all ${LINES} lines arrived, in full`);
  for (const k of [a, b]) if (k.user() !== 0 || k.netu() !== 0 || k.cell('FS_NETL')[0] !== 0) bad.push('a handle was left open');
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-busy');
