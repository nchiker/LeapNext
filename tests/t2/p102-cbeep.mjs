// P10.2 t2:p102-cbeep (docs/parts/P10.1.md, As built P10.2): CBEEP ms,semitones,border, Leap's package body built into bank 5. The speaker edges (the OUT $FE writes) are timed in the MACHINE's ticks, not T-states: the same
// at SPEED 1 and SPEED 8, because $08 is written 0 around the loop (a negative control that skips that write must differ about 8 times); the number of edges is the package's arithmetic (modelled here from its tables);
// the border argument and 7 ends up on the port and in the PORT_FE shadow; $08 is as it was after the statement; the error 15 cases (negative ms, semitones outside -60..69, more than 65535 cycles) make no edge and
// leave $08 and CB_SAVED alone.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { watchOuts, ticks } from '../../tools/machine.mjs';

const TQ = [33194, 31331, 29572, 27912, 26346, 24867, 23471, 22154, 20911, 19737, 18629, 17584], TF = [34292, 36331, 38491, 40780, 43205, 45774, 48496, 51380, 54435, 57672, 61101, 64734];
// the package's arithmetic (ext_cbeep_module.asm CB_EXEC): cycles (a full wave is two edges) and pitch (the busy-wait count of a half wave); null = error 15
export function model(ms, semi) {
  if (ms < 0 || ms > 32767 || semi < -60 || semi > 69) return null;
  const note = semi + 60, oct = Math.floor(note / 12), n = note % 12;
  const pitch = (((TQ[n] >> oct) - 15) & 0xFFFF) >> 2;
  const cycles = Number((BigInt(ms) * BigInt(TF[n])) >> BigInt(22 - oct));
  return cycles > 65535 ? null : { cycles, pitch: pitch >> 0 };
}
// a mutant for the negative control: CBEEP's xor a (the $08 = 0 write) becomes a nop, so the loop runs at the speed in force
const noSlow = (banks) => {
  const pat = [0xE6, 0x03, 0x28, null, 0x32, null, null, 0xAF, 0xD3, 0x2F];
  const hits = [];
  for (let i = 5 * 8192; i < 6 * 8192 - pat.length; i++) if (pat.every((b, j) => b === null || banks[i + j] === b)) hits.push(i);
  if (hits.length !== 1) throw new Error(`noSlow: pattern found ${hits.length} times`);
  banks[hits[0] + 7] = 0;
};
// the FPGA board in an SCLD 2 mode (SC18): $08 reads 0 whatever was written. CBEEP's read (in a,($2F) before and 3 / jr z) becomes xor a / nop
const reads0 = (banks) => {
  const pat = [0x3E, 0x08, 0xD3, 0x27, 0xDB, 0x2F, 0xE6, 0x03, 0x28];
  const hits = [];
  for (let i = 5 * 8192; i < 6 * 8192 - pat.length; i++) if (pat.every((b, j) => banks[i + j] === b)) hits.push(i);
  if (hits.length !== 1) throw new Error(`reads0: pattern found ${hits.length} times`);
  banks[hits[0] + 4] = 0xAF; banks[hits[0] + 5] = 0;
};
// the values written to $08 while a program runs
function speedWrites(ctx, lines, patch = null) {
  const k = kit(ctx, patch ? { patch } : {});
  k.m.setSpeed(8);
  k.program(lines);
  const w = []; let sel = 0;
  watchOuts(k.m, (p, v) => { if ((p & 255) === 0x27) sel = v; else if ((p & 255) === 0x2F && sel === 0x08) w.push(v); });
  k.run();
  return { w: w.join(), hw8: k.hw(0x08), err: k.err(), saved: k.cell('CB_SAVED')[0] };
}
// one run of "SPEED sp : CBEEP ms,semi,border" on a machine whose ceiling is 8x: the edge ticks, $08 after, the error
function beep(ctx, sp, ms, semi, border, patch = null) {
  const k = kit(ctx, patch ? { patch } : {});
  k.m.setSpeed(8);
  k.program([`SPEED ${sp}`, `CBEEP ${ms},${semi},${border}`, 'INPUT a$']);
  const e = []; watchOuts(k.m, (p, v) => { if ((p & 255) === 0xFE) e.push([ticks(k.m), v]); });
  k.run();
  const hw8 = k.hw(0x08), err = k.err(), saved = k.cell('CB_SAVED')[0], shadow = k.cell('PORT_FE_SHADOW')[0];
  return { e, hw8, err, saved, shadow, k, span: e.length > 2 ? e[e.length - 2][0] - e[0][0] : 0 };
}
export default async function run(ctx) {
  const bad = [], notes = [];
  // 1. the edges: the same duration in machine ticks at SPEED 1 and SPEED 8 (within the contention jitter of a few T-states a wave), the count as the model says
  const cases = [[30, 0], [20, 12], [60, -12], [10, 40]];
  for (const [ms, semi] of cases) {
    const want = model(ms, semi);
    const a = beep(ctx, 1, ms, semi, 5), b = beep(ctx, 8, ms, semi, 5);
    if (!want || a.err !== 0 || b.err !== 0) { bad.push(`CBEEP ${ms},${semi}: errors ${a.err} ${b.err}, model ${JSON.stringify(want)}`); continue; }
    const edges = (r) => r.e.length - 1;   // the last write puts the border back
    if (edges(a) !== 2 * want.cycles || edges(b) !== 2 * want.cycles) bad.push(`CBEEP ${ms},${semi}: ${edges(a)} / ${edges(b)} edges, the model ${2 * want.cycles}`);
    const ratio = b.span / a.span;
    if (!(Math.abs(ratio - 1) < 0.01)) bad.push(`CBEEP ${ms},${semi}: span ${a.span} ticks at SPEED 1, ${b.span} at SPEED 8 (ratio ${ratio.toFixed(4)})`);
    if (a.hw8 !== 0 || b.hw8 !== 3) bad.push(`CBEEP ${ms},${semi}: $08 after = ${a.hw8} / ${b.hw8}, wanted 0 / 3`);
    if (a.saved !== 255 || b.saved !== 255) bad.push(`CBEEP ${ms},${semi}: CB_SAVED = ${a.saved} / ${b.saved}`);
  }
  notes.push(`edge spans equal within 1% at SPEED 1 and 8 for ${cases.length} notes, edge counts as the package's arithmetic, $08 as before`);
  // 2. the pitch: a half wave lasts more for a lower note (model pitch), an octave up halves it (to the loop's own fixed cost)
  const per = (r) => r.span / (r.e.length - 2);
  const lo = beep(ctx, 1, 40, -12, 0), hi = beep(ctx, 1, 40, 12, 0), mid = beep(ctx, 1, 40, 0, 0);
  if (!(per(lo) > per(mid) && per(mid) > per(hi))) bad.push(`pitch order: half waves ${per(lo).toFixed(0)} ${per(mid).toFixed(0)} ${per(hi).toFixed(0)} ticks`);
  notes.push('a lower note has a longer half wave');
  // 3. the border: every edge carries the border argument and 7 (MIC off), the last write is the plain border, the shadow holds it
  for (const [arg, want] of [[0, 0], [5, 5], [13, 5], [7, 7]]) {
    const r = beep(ctx, 2, 15, 0, arg);
    const toggled = r.e.slice(0, -1).every(([, v]) => (v & 7) === want && (v & 8) === 8), last = r.e[r.e.length - 1]?.[1];
    if (!toggled || last !== want || r.shadow !== want) bad.push(`border ${arg}: edges ${r.e.slice(0, 3).map((x) => x[1])}, last write ${last}, shadow ${r.shadow}, wanted ${want}`);
  }
  notes.push('border 0, 5, 13 (= 5) and 7 on every edge, the plain border at the end and in the PORT_FE shadow');
  // 4. the negative control: without the $08 = 0 write the loop at SPEED 8 is about eight times quicker
  const c1 = beep(ctx, 1, 30, 0, 5, noSlow), c8 = beep(ctx, 8, 30, 0, 5, noSlow);
  if (!(c1.span / c8.span > 6 && c1.span / c8.span < 9)) bad.push(`control: span ${c1.span} at SPEED 1, ${c8.span} at SPEED 8 without the write: ratio ${(c1.span / c8.span).toFixed(2)}, the test cannot see the write`);
  notes.push(`the control (the $08 = 0 write skipped) runs ${(c1.span / c8.span).toFixed(1)} times quicker at SPEED 8`);
  // 5. error 15: no edge, $08 and CB_SAVED as they were, the next statement does not run
  for (const args of ['-1,0,0', '40000,0,0', '10,-61,0', '10,70,0', '32767,69,0', '70000,0,0', '10,100000,0']) {
    const k = kit(ctx); k.m.setSpeed(8);
    k.program(['SPEED 4', `CBEEP ${args}`, 'SPEED 1']);
    const e = []; watchOuts(k.m, (p) => { if ((p & 255) === 0xFE) e.push(p); });
    k.run();
    if (k.err() !== 15 || e.length || k.hw(0x08) !== 2 || k.cell('CB_SAVED')[0] !== 255) bad.push(`CBEEP ${args}: error ${k.err()}, ${e.length} writes to $FE, $08 = ${k.hw(0x08)}, CB_SAVED = ${k.cell('CB_SAVED')[0]}`);
  }
  notes.push('error 15 for ms -1, 40000, 70000, semitones -61, 70, 100000 and 32767 ms at semitone 69 (over 65535 cycles): no edge, $08 and CB_SAVED untouched');
  // 6. a boundary that works: semitones -60 and 69, ms 0 (no edge: a zero-length beep), and two arguments is a compile error
  for (const [ms, semi] of [[0, 0], [1, -60], [1, 69]]) {
    const r = beep(ctx, 4, ms, semi, 0);
    if (r.err !== 0 || r.hw8 !== 2) bad.push(`CBEEP ${ms},${semi}: error ${r.err}, $08 = ${r.hw8}`);
  }
  const k2 = kit(ctx); k2.program(['CBEEP 10,0']); k2.run();
  if (!k2.text().some((r) => /ERROR|EXPECT|SYNTAX/i.test(r))) bad.push(`CBEEP 10,0: no compile error: ${k2.text().filter((r) => r.trim()).join(' / ')}`);
  notes.push('semitones -60 and 69 and ms 0 run; CBEEP with two arguments is a compile error');
  // 7. BREAK between CBEEP lines (OP_CBEEP ends at VM_RUN.loop): BREAK set at the first edge of the first beep ends the run after that beep, error 66, not five beeps
  const one = beep(ctx, 1, 10, 0, 5).e.length;
  const kb = kit(ctx); kb.m.setSpeed(8);
  kb.program(['CBEEP 10,0,5', 'CBEEP 10,0,5', 'CBEEP 10,0,5', 'CBEEP 10,0,5', 'CBEEP 10,0,5', 'INPUT a$']);
  let armed = false, seen = 0, total = 0;
  watchOuts(kb.m, (p) => { if ((p & 255) === 0xFE && armed) { total++; if (++seen === 1) kb.brk(); } });
  armed = true; kb.run(); armed = false;
  if (total !== one) bad.push(`BREAK in a run of CBEEP lines: ${total} edge writes (one beep is ${one}; five lines would be ${5 * one})`);
  notes.push(`BREAK during the first of five CBEEP lines stops the run after that beep (${total} edge writes = one beep, not five)`);
  // 8. $08 reads 0 (SC18): CBEEP writes nothing to it, so the speed asked for stays; after SPEED 1, CBEEP writes nothing and ends at 1x
  for (const [tag, sp, patch, writes, hw8] of [['$08 reads 0, SPEED 4', 4, reads0, '2', 2], ['SPEED 1', 1, null, '0', 0], ['SPEED 4', 4, null, '2,0,2', 2]]) {
    const r = speedWrites(ctx, [`SPEED ${sp}`, 'CBEEP 5,0,0', 'INPUT a$'], patch);
    if (r.err !== 0 || r.w !== writes || r.hw8 !== hw8 || r.saved !== 255) bad.push(`${tag}: error ${r.err}, writes to $08 = ${r.w} (wanted ${writes}), $08 = ${r.hw8}, CB_SAVED = ${r.saved}`);
  }
  notes.push('a $08 that reads 0 gets no write from CBEEP; SPEED 1 then CBEEP ends at 1x with no write; at SPEED 4 the writes are 0 and the value back');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p102-cbeep');
