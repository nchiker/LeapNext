// P9.2 t2:p92-close-bounds: the bounded closes of a net handle (P9.1 note 2): NEW waits at most 100 frames, then ABORTs the handle (the host is told: a drop block goes out); RUN's start, LOAD of a program and the end of a program wait
// at most 240 frames. Proved with a link: a network (gatedLan) in which a block arrives D frames after it was sent, so the CLOSE of a link that has sent a line (it owes an end mark) is acknowledged 2 x D frames after it starts.
// D = 20 (40 frames: done inside both bounds, no drop block), D = 70 (140 frames: NEW gives up at 100 and sends a drop block; LOAD, RUN's start and the end of a program wait it out and are acknowledged: no drop block) and D = 200
// (400 frames: LOAD gives up at 240). The frames are the sender's own (LN_FRAMES) from the typed key to the idle machine (the typing is about 2 of them).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { gatedLan, kinds, TYPE, station, world, start, startRun, runAll, leave, rowsOf, netHandle, diskHost, latin, TIMES } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = gatedLan({ delay: 0 });
  const slow = { ...TIMES, retryMs: 600000 };
  const a = await station(ctx, lan, { times: slow, webBody: Array.from({ length: 40 }, (_, i) => `${(i + 1) * 10} PRINT ${i}`).join('\r') + '\r', disk: diskHost({ files: { 'P.BAS': latin('PRINT 7\r') } }) }), b = await station(ctx, lan, { times: slow });
  lan.gate();
  const w = world(lan, [a, b]);
  const P = ['h = OPEN("n:2", "w")', 'FPRINT h, "a"', 'x = 1 / 0'];
  const drops = () => kinds(lan).filter((t) => t === TYPE.drop).length;
  const left = () => ({ user: a.user(), netu: a.netu(), netl: a.cell('FS_NETL')[0], part: netHandle(a.m, 0).state });
  const prep = async () => { a.program(P); const e = await runAll(w, a); if (e !== 5 || left().user !== 1) bad.push(`set-up: error ${e} ${JSON.stringify(left())}`); };
  const timed = async (line) => { if (a.ran) a.clear(); const d0 = drops(), f0 = a.frames(); start(a, line); if ((await w.until(() => a.idle, 60000)) < 0) bad.push(`${line} did not finish`); return { frames: (a.frames() - f0) & 0xFFFF, drops: drops() - d0 }; };
  const closed = (what) => { const s = left(); if (s.user !== 0 || s.netu !== 0 || s.netl !== 0 || s.part !== 'closed') bad.push(`${what}: ${JSON.stringify(s)}`); };
  const got = {};
  for (const D of [20, 70, 200]) {
    lan.delay = D;
    await prep();
    let x = await timed('NEW');
    closed(`NEW D=${D}`);
    got[`NEW ${D}`] = x;
    if (D === 20 && (x.frames > 80 || x.drops !== 0)) bad.push(`NEW with D=20: ${JSON.stringify(x)} (done in about 40 + typing, no drop)`);
    if (D > 20 && (x.frames < 95 || x.frames > 115 || x.drops < 1)) bad.push(`NEW with D=${D}: ${JSON.stringify(x)} (gives up at 100, a drop block goes out)`);
    await prep();
    x = await timed('LOAD "P"');
    closed(`LOAD D=${D}`);
    got[`LOAD ${D}`] = x;
    if (!/LOADED/.test(a.text().join('|')) || /ERROR/.test(a.text().join('|'))) bad.push(`LOAD "P" D=${D}: ${a.text().join('|')}`);
    if (D === 20 && (x.frames > 90 || x.drops !== 0)) bad.push(`LOAD with D=20: ${JSON.stringify(x)}`);
    if (D === 70 && (x.frames < 130 || x.frames > 235 || x.drops !== 0)) bad.push(`LOAD with D=70: ${JSON.stringify(x)} (waits the 140 frames out, no drop)`);
    if (D === 200 && (x.frames < 235 || x.frames > 260 || x.drops < 1)) bad.push(`LOAD with D=200: ${JSON.stringify(x)} (gives up at 240, a drop block goes out)`);
    a.ran = true;
    if (D === 200) {                                           // code review I1: the timed-out CLOSE of a user link handle must not ABORT LOAD's own handle 3 (a w: or n: file)
      await prep();
      // both files are longer than 256 B (about 40 lines): LOAD reads again after the timed-out link CLOSE, so an ABORT of handle 3 would show (code review I1, stop ruling B1)
      let dw = drops(), fw = a.frames();
      start(a, 'LOAD "w:example.org/p.bas"');
      if ((await w.until(() => a.idle, 60000)) < 0) bad.push('LOAD "w:" did not finish');
      dw = drops() - dw; fw = (a.frames() - fw) & 0xFFFF;
      const tw = a.text().join('|');
      if (!/LOADED/.test(tw) || /ERROR/.test(tw) || a.cell('SRC_LINES', 2)[0] !== 40) bad.push(`LOAD "w:" at D=200: ${tw} lines ${a.cell('SRC_LINES', 2)} `);
      if (dw < 1 && fw < 235) bad.push(`LOAD "w:" at D=200: the link CLOSE did not time out (drops ${dw}, frames ${fw})`);
      closed('LOAD "w:" D=200');
      a.ran = true;
      await prep();
      b.program(Array.from({ length: 40 }, (_, i) => `PRINT ${i}`));
      let dn = drops(), fn = a.frames();
      start(a, 'LOAD "n:2"');
      await w.until(() => false, 60);
      start(b, 'SAVE "n:1"');
      if ((await w.until(undefined, 60000)) < 0) bad.push('LOAD "n:2" did not finish');
      dn = drops() - dn; fn = (a.frames() - fn) & 0xFFFF;
      const tn = a.text().join('|');
      if (!/LOADED/.test(tn) || /ERROR/.test(tn) || a.cell('SRC_LINES', 2)[0] !== 40) bad.push(`LOAD "n:2" at D=200: ${tn} lines ${a.cell('SRC_LINES', 2)} ${b.text().join('|')}`);
      if (dn < 1 && fn < 235) bad.push(`LOAD "n:2" at D=200: the link CLOSE did not time out (drops ${dn}, frames ${fn})`);
      got.w = `${fw} frames, ${dw} drop(s)`; got.n = `${fn} frames, ${dn} drop(s)`;
      closed('LOAD "n:2" D=200');
      a.ran = true; b.ran = true;
    }
  }
  notes.push(`D=200 LOAD "w:" (${got.w}) and LOAD "n:2" (${got.n}), 40 lines each, load with the link CLOSE timed out (handle 3 untouched); ` + `NEW (100): D=20 ${got['NEW 20'].frames}, 70 ${got['NEW 70'].frames} (drop), 200 ${got['NEW 200'].frames} (drop); LOAD (240): D=20 ${got['LOAD 20'].frames}, 70 ${got['LOAD 70'].frames} (no drop), 200 ${got['LOAD 200'].frames} (drop)`);
  // RUN's start and the end of a program, D = 70: the close is acknowledged after 140 frames, more than NEW's 100
  lan.delay = 70;
  a.program(P);
  let e = await runAll(w, a);
  const d0 = drops(), f0 = a.frames();
  startRun(a);
  await w.until(() => a.idle, 60000);
  const used = (a.frames() - f0) & 0xFFFF;
  if (a.err() !== 5 || drops() !== d0 || used < 280) bad.push(`RUN's start with a link handle open: error ${a.err()} drops ${drops() - d0} frames ${used} (the first handle's CLOSE 140 and the new run's FPRINT 140)`);
  notes.push(`RUN's start waited out the CLOSE (${used} frames with the new run's FPRINT), no drop`);
  a.program(['h = OPEN("n:2", "w")', 'FPRINT h, "a"']);          // a normal end: V2_CLOSE_USER closes the handle (240)
  const d2 = drops(), f1 = a.frames();
  e = await runAll(w, a);
  a.lastRun = (a.frames() - f1) & 0xFFFF;
  if (e !== 0 || drops() !== d2 || a.user() !== 0 || a.netu() !== 0 || netHandle(a.m, 0).state !== 'closed') bad.push(`the end of a program: error ${e} drops ${drops() - d2} FS_USER ${a.user()} part ${netHandle(a.m, 0).state}`);
  if (a.lastRun < 270) bad.push(`the end of a program took ${a.lastRun} frames (FPRINT 140 + CLOSE 140 = 280 expected)`);
  notes.push(`the end of a program waited out the CLOSE (${a.lastRun} frames with its FPRINT), no drop`);
  leave(a, b);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-close-bounds');
