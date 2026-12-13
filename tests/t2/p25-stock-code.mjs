// P2.5 T2 t2:p25-stock-code ("a CODE file from stock + * commands loads and goes back", PLAN 5.1), REAL stock on both sides (code review H1).
// The stock machine is the pinned stock ROM + HW commands.bin on the full machine, typed with stock keyword keys (tools/machine.mjs stockMachine/stockEnter/partGet/partPut, technique read from HW tests/commands-lib.mjs
// and tape-door.mjs, which were not run). c: is one shared disk host; m: is RAM inside each machine's storage part, so the file is carried between machines through the part's registers.
//  (1) STOCK writes: `SAVE "c:T1" CODE 30720,N` (then `*tape` once), LeapNext types `LOAD "c:T1" CODE` (header start) and `LOAD "c:T1" CODE 40000`: same bytes; `VERIFY "c:T1" CODE` VERIFIED.
//  (2) LEAPNEXT writes: `SAVE "c:T2" CODE 40000,N`; a fresh stock machine types `LOAD "c:T2" CODE 40000`: same bytes, then `VERIFY "c:T2" CODE 40000` -> 0 OK, and after one byte is changed
//      stock's VERIFY fails (the control: the "0 OK" above is not a screen that always says OK). Both on c: and on m:.
// A second, independent JS reader of the framing (header flag/type/length/parity, data flag/length/parity) also checks both files; what stock puts in parameter 2 is recorded.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, partHandle, stockPoke as poke, stockPeek as peek, stockMachine, stockEnter, partFormat, partGet, partPut } from '../../tools/machine.mjs';

import { standalone } from '../lib/standalone.mjs';

// an independent reader of the TAP framing: { name, n, start, p2, data } or { err }
function stockLoad(f) {
  const blk = (o) => { const len = f[o] | (f[o + 1] << 8); const b = f.slice(o + 2, o + 2 + len - 1); if (f[o + 2 + len - 1] !== b.reduce((a, v) => a ^ v, 0)) return { err: `XOR at ${o}` }; return { flag: b[0], body: b.slice(1), next: o + 2 + len }; };
  const h = blk(0); if (h.err) return h; if (h.flag !== 0 || h.body[0] !== 3 || h.body.length !== 17) return { err: `header flag ${h.flag} type ${h.body[0]} len ${h.body.length}` };
  const d = blk(h.next); if (d.err) return d; if (d.flag !== 0xFF) return { err: `data flag ${d.flag}` };
  const n = h.body[11] | (h.body[12] << 8);
  if (d.body.length !== n) return { err: `data length ${d.body.length} != ${n}` };
  if (d.next !== f.length) return { err: `${f.length - d.next} bytes after the data block` };
  return { name: Buffer.from(h.body.slice(1, 11)).toString('latin1').trim(), n, start: h.body[13] | (h.body[14] << 8), p2: h.body[15] | (h.body[16] << 8), data: d.body };
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], N = 700;
  const data = Uint8Array.from({ length: N }, (_, i) => (i * 5 + 3) & 255);
  const ok = (screen) => /0 OK/.test(screen.split(' | ').at(-1));
  for (const vol of ['c', 'm']) {
    const d = diskHost(), tag = (s) => `${vol}: ${s}`;
    // ---- (1) stock writes, LeapNext reads ----
    const s1 = stockMachine(ctx, d.host);
    if (vol === 'm') partFormat(s1, 16);
    poke(s1, 30720, data);
    let scr = stockEnter(s1, `{SAVE} "${vol}:T1" {CODE} 30720,${N}`);
    if (!ok(scr)) bad.push(tag(`stock SAVE: ${scr}`));
    scr = stockEnter(s1, '*tape'); if (!ok(scr)) bad.push(tag(`stock *tape: ${scr}`));
    const sfile = vol === 'c' ? d.get('T1.TAP') : partGet(s1, 1, 'T1.TAP');
    const sg = sfile ? stockLoad(sfile) : { err: 'no file' };
    if (sg.err || sg.n !== N || sg.start !== 30720 || !same(sg.data, data)) bad.push(tag(`stock's own file: ${JSON.stringify({ err: sg.err, n: sg.n, start: sg.start })}`));
    const stockP2 = sg.p2;
    const m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
    F.boot();
    if (vol === 'm') { partFormat(m, 16); partPut(m, 1, 'T1.TAP', sfile); }
    const shut = (t) => { if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(tag(`${t}: handle 3 or FS_OWN left open`)); };
    const cmd = (line, want) => { const t = F.cmd(line); if (t !== want) bad.push(tag(`${line}: "${t}", wanted "${want}"`)); shut(line); };
    poke(m, 30720, new Uint8Array(N)); cmd(`LOAD "${vol}:T1" CODE`, 'LOADED');
    if (!same(peek(m, 30720, N), data)) bad.push(tag("LOAD CODE of stock's file: the bytes differ"));
    cmd(`LOAD "${vol}:T1" CODE 40000`, 'LOADED'); if (!same(peek(m, 40000, N), data)) bad.push(tag('LOAD CODE 40000 of stock\'s file: the bytes differ'));
    cmd(`VERIFY "${vol}:T1" CODE`, 'VERIFIED');
    notes.push(`${vol}: stock SAVE CODE + *tape -> LeapNext LOAD (header start, 40000) and VERIFY, ${N} B equal`);
    // ---- (2) LeapNext writes, stock reads ----
    poke(m, 40000, data); cmd(`SAVE "${vol}:T2" CODE 40000,${N}`, 'SAVED');
    const lfile = vol === 'c' ? d.get('T2.TAP') : partGet(m, 1, 'T2.TAP');
    const lg = lfile ? stockLoad(lfile) : { err: 'no file' };
    if (lg.err || lg.n !== N || lg.start !== 40000 || !same(lg.data, data)) bad.push(tag(`LeapNext's file fails the independent reader: ${JSON.stringify({ err: lg.err, n: lg.n, start: lg.start })}`));
    const s2 = stockMachine(ctx, d.host);
    if (vol === 'm') { partFormat(s2, 16); partPut(s2, 1, 'T2.TAP', lfile); }
    poke(s2, 40000, new Uint8Array(N));
    scr = stockEnter(s2, `{LOAD} "${vol}:T2" {CODE} 40000`); if (!ok(scr)) bad.push(tag(`stock LOAD of LeapNext's file: ${scr}`));
    if (!same(peek(s2, 40000, N), data)) bad.push(tag("stock LOAD of LeapNext's file: the bytes differ"));
    scr = stockEnter(s2, `{VERIFY} "${vol}:T2" {CODE} 40000`); if (!ok(scr)) bad.push(tag(`stock VERIFY of LeapNext's file: ${scr}`));
    poke(s2, 40001, [data[1] ^ 0x40]);
    scr = stockEnter(s2, `{VERIFY} "${vol}:T2" {CODE} 40000`); if (ok(scr) || !/R Tape loading error/.test(scr)) bad.push(tag(`stock VERIFY control (one byte changed) did not fail: ${scr}`));
    notes.push(`${vol}: LeapNext SAVE CODE -> stock LOAD (${N} B equal) and VERIFY 0 OK, a changed byte fails stock VERIFY`);
    notes.push(`${vol}: stock's parameter 2 in its own file = ${stockP2} (LeapNext writes ${lg.p2})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-stock-code');
