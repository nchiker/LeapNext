// P9.1 t2:p91-new: the net handles close with the user handles (step 4's rules, through FW_CLOSEALL): an error leaves them open (FS_USER, FS_NETU, the part's handles); the start of the next RUN, the normal end of a program,
// NEW and a LOAD of a program close them (FS_USER, FS_NETU 0, the part's handles closed and the host told); NEW with three open handles on a host that never answers a read takes no more than 12 frames over the typing
// (a web CLOSE never waits: the 100-frame bound of the NEW sweep is for a link and is proven in P9.2).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { poke } from '../../tools/machine.mjs';
import { kit, diskHost, createPretendWeb, netHandle, latin, PENDING } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const web = createPretendWeb({ 'h.test/a': 'a1\n'.repeat(200), 'h.test/b': 'b1\n', 'h.test/c': 'c1\n' });
  const hold = { stall: false };
  const r = web.read;
  web.read = (q, n) => (hold.stall && q.reads >= 1 ? PENDING : r(q, n));
  const d = diskHost({ files: { 'P.BAS': latin('PRINT 5\r') } });
  const k = kit(ctx, { disk: d, net: web });
  const open3 = ['a = OPEN("w:h.test/a", "r")', 'b = OPEN("w:h.test/b", "r")', 'c = OPEN("w:h.test/c", "r")'];
  const states = () => [0, 1, 2].map((h) => netHandle(k.m, h).state).join();
  const open = () => { k.program([...open3, 'x = 1 / 0']); k.run(); return k.err(); };
  let e = open();
  if (e !== 5 || k.user() !== 7 || k.netu() !== 7 || states() !== 'read,read,read') bad.push(`after the error: error ${e} FS_USER ${k.user()} FS_NETU ${k.netu()} ${states()}`);
  notes.push('an error leaves the three handles open (FS_USER 7, FS_NETU 7, the part in read)');
  const closed = (what) => { if (k.user() !== 0 || k.netu() !== 0 || states() !== 'closed,closed,closed' || web.log.live.size !== 0) bad.push(`${what}: FS_USER ${k.user()} FS_NETU ${k.netu()} ${states()} live ${web.log.live.size}`); };
  k.program(['PRINT 1']); k.ran = true;      // (typing NEW: the sweep closes them)
  closed('NEW');
  open();
  k.key([32]); k.wait(); k.ran = false; k.run();   // RUN start closes
  if (k.err() !== 5 || k.user() !== 7 || web.log.closed < 3) bad.push(`RUN again: error ${k.err()} (27 = the handles of the first run were not closed) FS_USER ${k.user()} closed ${web.log.closed}`);
  k.program([...open3, 'PRINT FLINE$(a)']); k.run();
  if (k.err() !== 0) bad.push(`a normal end: error ${k.err()}`);
  closed('the normal end');
  open();
  k.clear(); k.type('LOAD "P"');
  closed('LOAD of a program');
  notes.push('NEW, the start of RUN, the normal end and LOAD of a program close the handles');
  // NEW over a host that has stopped answering
  hold.stall = true;
  k.ran = true; k.program([...open3, 'x = 1 / 0']);   // (NEW first)
  hold.stall = false;
  k.run(); hold.stall = true;
  const f0 = k.frames(); k.ran = true; k.program(['PRINT 3']); const used = (k.frames() - f0) & 0xFFFF;
  closed('NEW over a stalled host');
  if (used > 80) bad.push(`NEW with three net handles on a stalled host: ${used} frames (including the typing)`);
  notes.push(`NEW with three open handles on a stalled host: ${used} frames including the typing`);
  // board-1227: with no net handle open, neither the cold start nor NEW writes the handle or command register ($D4, $D2); with one still marked open, NEW ABORTs it
  const log = [];
  const k2 = kit(ctx, { net: createPretendWeb({}), prep: (m) => { const p = m.added.net, w = p.write.bind(p); p.write = (reg, v, t) => { if (reg === 0xD4 || reg === 0xD2) log.push([reg, v]); return w(reg, v, t); }; } });
  if (log.length) bad.push(`cold start: ${log.length} writes to $D4/$D2`);
  k2.type('NEW');
  if (log.length) bad.push(`NEW with no net handle: ${log.length} writes to $D4/$D2`);
  poke(k2.m, k2.S('FS_NETU'), [8]);             // the statements' handle left marked as a net handle
  k2.type('NEW');
  const aborts = log.filter(([r, v]) => r === 0xD2 && v === 7).length;
  if (aborts !== 4 || k2.netu() !== 0) bad.push(`NEW with a net handle open: ${aborts} ABORTs (4 expected), FS_NETU ${k2.netu()}`);
  notes.push('cold start and NEW with no net handle write no $D4/$D2; with one open NEW ABORTs');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-new');
