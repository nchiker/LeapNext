// P6.6 t2:p66-handles (docs/parts/P6.6.md 2.6, 6): the cold start closes and ABORTs the handles as NEW does, after the status row. Reset with a user file and a net link open: OPEN and SAVE work again; with a host that never answers the
// picture appears first and the key wait is still reached.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, part, partHandle, createPretendWeb, netHandle } from '../lib/p91.mjs';
import { runFrames, chipText, ticks, runUntil } from '../../tools/machine.mjs';
import { reset, noiseStock, TICKS_PER_FRAME } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const program = ['h = OPEN("c:A.TXT", "w")', 'n = OPEN("w:h.test/p", "r")', 'PRINT "open ", h, n', 'INPUT a$'];
  const net = createPretendWeb({ 'h.test/p': 'one\n' }), k = kit(ctx, { net }), { m, S } = k;
  if (part(m, 0xC2) !== 9) bad.push(`power on: the storage part's last command is ${part(m, 0xC2)}, not ABORT (9): the cold start did not reset it`);
  const openBoth = (tag) => {
    k.key([...Buffer.from('RUN', 'latin1'), 13]); k.wait(); runFrames(m, 4);
    const rows = chipText(m).join('|');
    if (!rows.includes('open') || partHandle(m, 0).state === 'closed' || netHandle(m, 1).state === 'closed') bad.push(`${tag}: the program did not get both handles open: storage ${JSON.stringify(partHandle(m, 0))}, net ${JSON.stringify(netHandle(m, 1))}, screen ${rows.slice(0, 80)}`);
  };
  program.forEach(k.type);
  openBoth('before the Reset');
  reset(m, S);
  if (part(m, 0xC2) !== 9) bad.push(`after the Reset: the last storage command is ${part(m, 0xC2)}, not ABORT`);
  if (partHandle(m, 0).state !== 'closed' || netHandle(m, 1).state !== 'closed') bad.push(`after the Reset: handles still open: ${partHandle(m, 0).state}, ${netHandle(m, 1).state}`);
  openBoth('after the Reset');
  k.key([13]); k.wait(); k.key([32]); k.wait();
  k.type('SAVE "c:B"');
  if (!k.disk.get('B.BAS')) bad.push(`SAVE after the Reset wrote nothing: ${k.disk.names()}`);
  notes.push('Reset with a user file and a web link open: both close, OPEN and SAVE work again; the storage part was sent ABORT at power on and at Reset');
  // a host that never answers
  {
    const d = diskHost({ slow: 1e12 }), h = kit(ctx, { disk: d, net: null }), n = h.m;
    h.type('PRINT 1');
    noiseStock(n); n.reset();
    const t0 = ticks(n), seen = () => { try { return chipText(n)[23]?.includes('PROGRAM KEPT'); } catch { return false; } };   // (a row half drawn cannot be read yet)
    if (part(n, 0xC2) === 9) bad.push('control: the part holds ABORT before the cold start ran');
    let i = 0; while (i < 40_000_000 && part(n, 0xC2) !== 9) { n.stepInstruction(); i++; }
    const sent = (ticks(n) - t0) / TICKS_PER_FRAME;
    if (part(n, 0xC2) !== 9) bad.push('hung host: no ABORT at the cold start');
    else if (!seen()) bad.push(`hung host: the ABORT was sent (${sent.toFixed(1)} frames) before the status row was on the screen`);
    if (runUntil(n, [h.S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') bad.push('hung host: no key wait');
    const done = (ticks(n) - t0) / TICKS_PER_FRAME;
    if (done > 90 + 107) bad.push(`hung host: the key wait after ${done.toFixed(1)} frames`);
    notes.push(`a silent host: the status row is up when the ABORT goes (${sent.toFixed(1)} frames), the key wait after ${done.toFixed(1)}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-handles');
