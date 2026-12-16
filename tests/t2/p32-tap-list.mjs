// P3.2 t2:p32-tap-list (Rev1-L6): a tap during a long LIST page draw is not lost. A program of dense long lines is LISTed; a native DOWN key is held for 3 frame interrupts from the draw start and
// released; the foreground stays out of IO_READ_KEY meanwhile. PRECONDITION (asserted): neither press nor release is seen by an IO_READ_KEY fetch, and KBD_KEYHIT is $FF when IO_READ_KEY is first reached
// (the interrupt, not the foreground, latched it): a draw so short that the tap outlasts it FAILS the unit. Expected: the listing then passes the first page end with no further input and shows page 2.
// Control: the same LIST with no tap waits at page 1 and stays there. Limits asserted: a 1-frame tap is not latched (debounce 2); a 2-frame tap is; a second key overwrites the first (single slot).
// A tap is counted in interrupts (the FRAMES word), not in time.
import { pathToFileURL } from 'node:url';
import { fileKit, spinLoop, runFrames, runUntil, runInterrupts, poke, peek, w16, nativeKey, watchFetches, screenRows, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  const IOK = SY.get('IO_READ_KEY'), HIT = SY.get('KBD_KEYHIT'), LASTK = SY.get('KBD_LASTK'), FR = SY.get('FRAMES');
  const prog = []; for (let i = 1; i <= 60; i++) prog.push(`PRINT "${i} THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG ${i} ZZZZZZ"`);
  const first = (m) => screenRows(m)[0].trim();   // P4.7a: LIST is 64 columns
  function listed(tapFrames, mutate) {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); F.setProgram(prog);
    typeKeys(m, SY, [...Buffer.from('LIST', 'latin1'), 13], { maxInstr: 200_000_000 });   // returns as the ENTER is taken: LIST starts to draw
    let iokFetches = 0; watchFetches(m, [IOK], () => { iokFetches++; });
    const f0 = w16(m, FR);
    let reached = null;
    if (tapFrames > 0) {
      nativeKey(m, 3, true);
      runInterrupts(m, tapFrames);
      nativeKey(m, 3, false);
      reached = { iok: iokFetches, frames: w16(m, FR) - f0 };
      mutate?.(m);
    }
    return { m, F, iokFetches: () => iokFetches, reached, hitNow: () => peek(m, HIT)[0] };
  }
  // 1. the tap
  const t = listed(3);
  if (t.reached.frames !== 3) bad.push(`the tap lasted ${t.reached.frames} interrupts, wanted 3`);
  if (t.reached.iok !== 0) bad.push(`PRECONDITION: IO_READ_KEY was fetched ${t.reached.iok} time(s) during the 3-frame tap: the draw was shorter than the tap`);
  if (t.hitNow() === 0) bad.push('PRECONDITION: KBD_KEYHIT is 0 after the 3-frame tap while the draw is still going: the interrupt did not latch it');
  const page1 = first(t.m);
  const r1 = runUntil(t.m, [IOK], { maxInstr: 200_000_000 });
  if (r1.status !== 'HIT') bad.push('IO_READ_KEY was never reached');
  if (peek(t.m, HIT)[0] !== 0xFF) bad.push(`PRECONDITION: KBD_KEYHIT is ${peek(t.m, HIT)[0]} when IO_READ_KEY is first reached, wanted $FF (latched by the interrupt before the page-end wait)`);
  // let the foreground take the key and go on; the next key wait is the end of page 2
  let n = 0; while (peek(t.m, HIT)[0] !== 0 || t.m.cpu.state.pc === IOK) { t.m.stepInstruction(); if (++n > 1e6) { bad.push('the latched key was not taken'); break; } }
  const r2 = runUntil(t.m, [IOK], { maxInstr: 300_000_000 });
  const page2 = first(t.m);
  if (r2.status !== 'HIT') bad.push('the second key wait was not reached');
  if (page2 === page1) bad.push(`the listing did not advance: the first row is still ${JSON.stringify(page1)} (the tap was lost)`);
  notes.push(`a 3-interrupt tap at the draw start (no IO_READ_KEY fetch during it, KBD_KEYHIT $FF at the first wait) passes page 1 (${JSON.stringify(page1.slice(0, 12))}) to page 2 (${JSON.stringify(page2.slice(0, 12))})`);
  // 2. control: no tap
  const c = listed(0); runUntil(c.m, [IOK], { maxInstr: 200_000_000 }); const cp1 = first(c.m);   // P6.1: read at the page-1 wait (the draw starts later through the store's far calls)
  if (peek(c.m, HIT)[0] !== 0) bad.push('control: KBD_KEYHIT is set with no key pressed');
  runFrames(c.m, 40);
  if (first(c.m) !== cp1 || c.m.cpu.state.pc === 0) bad.push('control: the listing moved on without a key');
  notes.push('control without the tap waits at page 1');
  // 3. limits, with the foreground in a spin loop (so it cannot take the latch): a tap counted in interrupts
  const tap = (ints, keys) => {
    const m = ctx.machine('full', { images: 'build' }); fileKit(m, SY).boot(); spinLoop(m);
    runFrames(m, 2); poke(m, HIT, [0]); poke(m, LASTK, [0]);
    for (const k of keys) { nativeKey(m, k, true); runInterrupts(m, ints); nativeKey(m, k, false); runInterrupts(m, 2); }
    return [peek(m, HIT)[0] !== 0, peek(m, LASTK)[0]];
  };
  const one = tap(1, [3]), two = tap(2, [3]), over = tap(3, [3, 2]);   // key 3 = DOWN (code 2), key 2 = UP (code 3)
  if (one[0]) bad.push(`a 1-interrupt tap was latched (code ${one[1]}): the debounce of 2 is not in effect`);
  if (!two[0] || two[1] !== 2) bad.push(`a 2-interrupt tap of DOWN gave ${two}, wanted latched code 2`);
  if (!over[0] || over[1] !== 3) bad.push(`DOWN then UP before the foreground reads: ${over}, wanted the second key (UP, 3) to overwrite the first`);
  notes.push('1-interrupt tap not latched, 2-interrupt tap latched, a second key overwrites the first (single slot)');
  // 4. a tap during a busy FOR loop (about 2 million instructions, over 30 frames): INKEY$() then returns the key; the control (no tap) returns ""
  const busy = (tapIt) => {
    const b = ctx.machine('full', { images: 'build' }), BF = fileKit(b, SY); BF.boot();
    for (const l of ['FOR I = 1 TO 20000', 'NEXT I', 'k$ = INKEY$()', 'PRINT LEN(k$)']) BF.type(l);
    typeKeys(b, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 200_000_000 });
    if (tapIt) { nativeKey(b, 3, true); runInterrupts(b, 3); nativeKey(b, 3, false); }
    const r = runUntil(b, [IOK], { maxInstr: 400_000_000 });
    return [r.status === 'HIT', screenRows(b)[0].trim(), r.instr];
  };
  const withTap = busy(true), without = busy(false);
  if (!withTap[0] || withTap[1] !== '1') bad.push(`tap during a FOR loop: the program printed ${JSON.stringify(withTap[1])}, wanted "1" (INKEY$() = the latched DOWN)`);
  if (without[1] !== '0') bad.push(`control without the tap printed ${JSON.stringify(without[1])}, wanted "0"`);
  if (withTap[2] < 500_000) bad.push(`PRECONDITION: the loop took only ${withTap[2]} instructions: shorter than a tap`);
  notes.push(`a 3-interrupt tap during a busy FOR loop (${withTap[2]} instructions): LEN(INKEY$()) = 1; without the tap 0`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-tap-list');
