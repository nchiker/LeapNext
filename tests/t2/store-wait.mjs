// store-wait t2:store-wait (docs/parts/store-wait.md): on the FPGA board a storage command moves only while its registers are looked at, so LeapNext waits for BUSY = 0 before it gives
// a command up. The lab's part finishes by itself, so the register traffic is checked: from the BREAK (or from the command of a time-out) to the editor's key wait, the last status read
// shows BUSY = 0, and no handle is selected and no command but ABORT is sent while the last status read showed BUSY. DELETE (BREAK, time-out) and a user CLOSE (BREAK after CLOSE; BREAK in FLUSH), close-all at the program's end (time-out).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { runFrames, poke, part, partHandle, isrTrace } from '../../tools/machine.mjs';

const SLOW = 1500 * 400, C_CLOSE = 4, C_FLUSH = 5, C_ERASE = 6, C_ABORT = 9;

export default async function run(ctx) {
  const bad = [], notes = [];
  const busy = (k) => part(k.m, 0xC1) & 1;
  // Runs lines until `until`, traces the port traffic, presses BREAK (brk) and runs to the key wait.
  const go = (tag, disk, lines, until, { brk = true, err, max = 900 } = {}) => {
    const k = kit(ctx, { disk });
    k.program(lines); k.go();
    let f = 0;
    for (; f < max && !until(k); f++) runFrames(k.m, 1);
    if (!until(k) || !busy(k)) { bad.push(`${tag}: the command was never seen running`); return k; }
    const t = isrTrace(k.m);
    if (brk) poke(k.m, k.S('VM_HALTED'), [1]);
    k.wait(); k.ran = true;
    t.stop();
    let last = 1, reads = 0, early = null;
    for (const e of t.ev) {
      if (e.port !== 0x2F) continue;
      if (!e.w && e.sel === 0xC1) { last = e.v & 1; reads++; }
      else if (e.w && last && !early && (e.sel === 0xC4 || (e.sel === 0xC2 && e.v !== C_ABORT))) early = `$${e.sel.toString(16)} = ${e.v}`;
    }
    if (k.err() !== err) bad.push(`${tag}: error ${k.err()}, want ${err}`);
    if (!reads || last) bad.push(`${tag}: the last of ${reads} status reads shows BUSY`);
    if (early) bad.push(`${tag}: ${early} written while the last status read showed BUSY`);
    if (busy(k)) bad.push(`${tag}: the part is still busy at the key wait`);
    notes.push(`${tag}: error ${k.err()}, ${reads} status reads, the last one idle`);
    return k;
  };
  const erasing = (k) => part(k.m, 0xC2) === C_ERASE && busy(k);
  const del = { files: { 'D.TXT': Uint8Array.from([1]) } };
  let d = diskHost({ ...del, slow: SLOW });
  go('DELETE, BREAK', d, ['DELETE "D.TXT"', 'PRINT 1'], erasing, { err: 66 });
  if (d.get('D.TXT')) bad.push('DELETE, BREAK: D.TXT is still there');
  go('DELETE, time-out', diskHost({ ...del, hangAfter: { method: 'erase', after: 0 } }), ['DELETE "D.TXT"'], erasing, { brk: false, err: 31 });
  d = diskHost({ slow: SLOW });
  let k = go('CLOSE, BREAK', d, ['h = OPEN("C.TXT", "w")', 'FPRINT h, "data"', 'CLOSE h', 'PRINT 2'], (x) => partHandle(x.m, 0).closing, { err: 66 });
  if (k.user() !== 0 || partHandle(k.m, 0).state !== 'closed') bad.push(`CLOSE, BREAK: FS_USER ${k.user()}, the part ${partHandle(k.m, 0).state}`);
  const s = 'x'.repeat(149);
  d = diskHost({ slow: SLOW });
  k = go('CLOSE, BREAK in FLUSH', d, ['h = OPEN("H.TXT", "w")', `FPRINT h, "${s}"`, `FPRINT h, "${s}"`, 'CLOSE h', 'PRINT 2'],
    (x) => x.user() === 1 && part(x.m, 0xC2) === C_FLUSH && busy(x), { err: 66 });
  if (k.user() !== 1 || partHandle(k.m, 0).state !== 'write') bad.push(`CLOSE, BREAK in FLUSH: FS_USER ${k.user()}, the part ${partHandle(k.m, 0).state} (the handle should stay the user's)`);
  k = go('close-all, time-out', diskHost({ hangAfter: { method: 'close', after: 0 } }), ['h = OPEN("E.TXT", "w")', 'FPRINT h, "data"'],
    (x) => part(x.m, 0xC2) === C_CLOSE && busy(x), { brk: false, err: 0 });
  { // no end seen: the CLOSE never finishes (the part reads OPEN = 0 and BUSY = 1): the handle must stay the user's
    const x = kit(ctx, { disk: diskHost({ hangAfter: { method: 'close', after: 0 } }) });
    x.program(['h = OPEN("F.TXT", "w")', 'CLOSE h', 'PRINT 2']); x.go();
    const closing = () => part(x.m, 0xC2) === C_CLOSE && busy(x);
    for (let f = 0; f < 900 && !closing(); f++) runFrames(x.m, 1);
    if (!closing()) bad.push('CLOSE, BREAK, hung: the CLOSE was never seen running');
    else {
      poke(x.m, x.S('VM_HALTED'), [1]); x.wait();
      if (x.err() !== 66 || x.user() !== 1) bad.push(`CLOSE, BREAK, hung: error ${x.err()}, FS_USER ${x.user()} (want 66 and 1)`);
      notes.push('CLOSE, BREAK, hung: the handle stays the user\'s');
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:store-wait');
