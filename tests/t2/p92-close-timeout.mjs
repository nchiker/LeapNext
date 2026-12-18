// P9.2 t2:p92-close-timeout (code review S2, stop ruling): a user CLOSE of a link handle whose peer never answers gives error 31 after the 3,700-frame wait; the part handle is ABORTed and the handle's bits are kept, so a second (typed) CLOSE
// finds it closed and succeeds at once with every bit cleared (FS_USER, FS_NETU, FS_NETL, part state closed). Proved with a network that holds every block back (delay far beyond the run).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { gatedLan, kinds, TYPE, station, world, startRun, start, leave, netHandle, runFrames, TIMES } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = gatedLan({ delay: 0 });
  const slow = { ...TIMES, retryMs: 600000 };
  const a = await station(ctx, lan, { times: slow }), b = await station(ctx, lan, { times: slow });
  lan.gate();
  const w = world(lan, [a, b]);
  const drops = () => kinds(lan).filter((t) => t === TYPE.drop).length;
  const state = () => ({ user: a.user(), netu: a.netu(), netl: a.cell('FS_NETL')[0], part: netHandle(a.m, 0).state });
  lan.delay = 1000000;                                          // no block ever arrives
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "a"', 'CLOSE h']);
  const f0 = a.frames();
  startRun(a);
  if ((await w.until(() => a.idle, 400000)) < 0) bad.push('the program did not finish');
  const used = (a.frames() - f0) & 0xFFFF;
  const e = a.err();
  if (e !== 31) bad.push(`the CLOSE gave error ${e}, wanted 31`);
  if (used < 3600 || used > 3900) bad.push(`the CLOSE gave up after ${used} frames (3,700 expected)`);
  const s1 = state();
  if (s1.user !== 1 || s1.netu !== 1) bad.push(`after the 31: ${JSON.stringify(s1)} (FS_USER bit kept)`);
  notes.push(`CLOSE h gave 31 after ${used} frames, state ${JSON.stringify(s1)}`);
  // a second CLOSE, typed: at once, no error, everything cleared
  const f1 = a.frames();
  start(a, ':CLOSE 0');
  if ((await w.until(() => a.idle, 4000)) < 0) bad.push('the second CLOSE did not finish within 4000 passes');
  const again = (a.frames() - f1) & 0xFFFF;
  runFrames(a.m, 2);
  a.ran = true;
  const s2 = state(), txt = a.text().join('|');
  if (again > 20 || /ERROR/.test(txt)) bad.push(`second CLOSE: ${again} frames, ${txt}`);
  if (s2.user !== 0 || s2.netu !== 0 || s2.netl !== 0 || s2.part !== 'closed') bad.push(`after the second CLOSE: ${JSON.stringify(s2)}`);
  notes.push(`second CLOSE 0: ${again} frames, no error, state ${JSON.stringify(s2)}; drop blocks ${drops()}`);
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-close-timeout');
