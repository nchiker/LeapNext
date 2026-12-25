// P1.2 (T5): the speed units and the one definition of the timed span.
//   run(ctx, 'leap:<id>' | 'ln:<id>')  one benchmark on one side (`boot` too): two fresh machines, equal numbers, answer on screen.
//   measure(m, S, prog, opts)          the timed procedure; used by the unit, by `tests/speed.mjs --host` and by `--selftest`.
// Run by tests/speed.mjs through the runner's processUnit (footprint, state, skip rule, lint). This file obeys the unit lint: it imports only
// tools/machine.mjs and node:crypto; it has no clock, no bus access and no file access (the program comes through ctx.file).
// Metric: bus ticks (emulated time) from the call of V2_RUN_STORED to the stop: `compile` (to V2_COMPILE_RUN.compiled) and `run` (to the command
// loop or the key wait). Nothing here reads wall-clock time.
import { createHash } from 'node:crypto';
import { runUntil, callRoutine, poke, w16, ticks, instructions, screenText, chipText, chipMachine } from '../../tools/machine.mjs';
import { hasSource, putSource } from '../../tools/srcstore.mjs';

export const TICKS_PER_FRAME = 469504;   // 58,688 stock T-states x 8 ticks [HW core/clock.js:11]
const BOOT_BUDGET = 80_000_000, ALIGN_BUDGET = 5_000_000, PHASE_BUDGET = 200_000_000;
const sha = (s) => createHash('sha256').update(s).digest('hex');

// Boots to the first key wait. Returns the runUntil result; throws if the key wait is not reached.
export function bootTo(m, S) {
  const r = runUntil(m, [S('IO_READ_KEY')], { maxInstr: BOOT_BUDGET });
  if (r.status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  return r;
}

// As tests/lib/t3.mjs putStore (not exported there) and LP qharness.put_store: u16le(len + 1) + latin-1 text + CR per line at PROG_AREA_START;
// PROG_END = ARRAYS_END = the end. This file's own copy: both sides use it, so the comparison is unaffected.
export function putStore(m, S, lines) {
  if (hasSource(S)) { putSource(m, S, lines); return; }   // P6.1: source blocks (tools/srcstore.mjs); a ROM without them keeps the pool form
  const blob = Buffer.concat(lines.map((l) => { const b = Buffer.from(l, 'latin1'); return Buffer.concat([Buffer.from([(b.length + 1) & 255, (b.length + 1) >> 8]), b, Buffer.from([0x0D])]); }));
  const start = S('PROG_AREA_START');
  poke(m, start, blob);
  poke(m, S('PROG_END'), [(start + blob.length) & 255, (start + blob.length) >> 8]);
  poke(m, S('ARRAYS_END'), [(start + blob.length) & 255, (start + blob.length) >> 8]);
}

// An exact answer check: `text` must be a whole token run on one screen row (start of row or a space before it, end of row or a space after it),
// so 2005 is not found in 20050. rows: the screen text rows.
export function findExact(rows, text) {
  const esc = String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^| )${esc}( |$)`);
  return rows.some((r) => re.test(r.trimEnd()));
}

// m: a fresh machine (not yet run); S(name) -> address; prog: { lines }. opts: align (default true: start at a frame interrupt), extra (extra
// instructions after the key wait, before alignment: the self-test's start offsets), mark(name) called at 'start', 'compiled', 'end' (host timing).
// Returns { ok, why?, compile, run, instr, framesSysvar, rows }. Ticks, instructions and FRAMES are read BEFORE screenText (reading the screen
// goes through the bus and costs ticks).
export function measure(m, S, prog, { align = true, extra = 0, mark = () => {} } = {}) {
  bootTo(m, S);
  for (let i = 0; i < extra; i++) m.stepInstruction();
  const FR = S('FRAMES'), st = m.cpu.state;
  if (align) {
    const f0 = w16(m, FR);
    let n = 0;
    while (w16(m, FR) === f0) { m.stepInstruction(); if (++n > ALIGN_BUDGET) throw new Error('alignment: FRAMES did not change (interrupts off?)'); }
  }
  // FRAMES changes inside the interrupt routine (IFF1 = 0). Leaving it there would run the program with interrupts off, so finish the routine:
  // step on to the next key-wait visit. (An unaligned start that landed inside the routine is finished the same way.)
  if (align || !st.iff1) {
    if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: ALIGN_BUDGET }).status !== 'HIT') throw new Error('alignment: the interrupt routine did not return to IO_READ_KEY');
  }
  if (!st.iff1) throw new Error('interrupts are off at the start of the timed span (IFF1 = 0)');
  putStore(m, S, prog.lines);
  const loop = S('V2_COMMAND_LOOP.loop'), compiled = S('V2_COMPILE_RUN.compiled'), message = S('V2_SHOW_MESSAGE'), keywait = S('IO_READ_KEY');
  callRoutine(m, S('V2_RUN_STORED'), { retTo: loop });
  const t0 = ticks(m), i0 = instructions(m), f0 = w16(m, FR);
  mark('start');
  let r = runUntil(m, [compiled, message, loop, keywait], { maxInstr: PHASE_BUDGET, home: true });
  if (r.status !== 'HIT' || r.pc !== compiled) return { ok: false, why: r.status !== 'HIT' ? 'budget before the compile ended' : `stopped at $${r.pc.toString(16)} before the compile ended (a message?)` };
  const compile = ticks(m) - t0;
  mark('compiled');
  r = runUntil(m, [message, loop, keywait], { maxInstr: PHASE_BUDGET, home: true });
  mark('end');
  const end = ticks(m), instr = instructions(m) - i0, framesSysvar = (w16(m, FR) - f0) & 0xFFFF;
  if (r.status !== 'HIT') return { ok: false, why: 'budget in the run phase' };
  if (r.pc === message) return { ok: false, why: 'the program stopped at V2_SHOW_MESSAGE (an error message), not at the end' };
  return { ok: true, compile, run: end - t0 - compile, instr, framesSysvar, rows: chipMachine(m) ? chipText(m) : screenText(m) };
}

const readProgram = (ctx, id) => JSON.parse(Buffer.from(ctx.file(`tests/t5/programs/${id}.json`)).toString('utf8'));

export function run(ctx, caseId) {
  const k = caseId.indexOf(':'), side = caseId.slice(0, k), id = caseId.slice(k + 1);
  if (side !== 'leap' && side !== 'ln') return { pass: false, detail: `bad case id ${caseId}` };
  const symFile = side === 'leap' ? 'exrom' : 'build-exrom';
  const S = (name) => ctx.sym(symFile, name);
  const mk = () => (side === 'leap' ? ctx.machine('plain', { images: 'leap' }) : ctx.machine('full', { images: 'build' }));
  if (id === 'boot') {
    const once = () => { const m = mk(); bootTo(m, S); const t = ticks(m), n = instructions(m); const rows = chipMachine(m) ? chipText(m) : screenText(m); return { ticks: t, instr: n, rows }; };   // P3.1: LeapNext's text is on the chip
    const a = once(), b = once();
    const same = a.ticks === b.ticks && a.instr === b.instr && sha(a.rows.join('\n')) === sha(b.rows.join('\n'));
    const want = side === 'leap' ? 'LEAP V2' : 'LEAP V3';   // LeapNext's banner is its own version (3.0.0); Leap's stays V2
    const banner = (a.rows[23] ?? '').includes(want);
    const rec = { side, id, ticks: a.ticks, instr: a.instr, screenSha: sha(a.rows.join('\n')) };
    return { pass: same && banner, detail: JSON.stringify(rec) + (same ? '' : ' | two fresh machines DIFFER') + (banner ? '' : ` | ${want} not on row 23`) };
  }
  const prog = readProgram(ctx, id);
  const once = () => measure(mk(), S, prog);
  const a = once(), b = once();
  if (!a.ok || !b.ok) return { pass: false, detail: `${side}:${id}: ${(a.ok ? b : a).why}` };
  const screenSha = sha(a.rows.join('\n'));
  const rec = { side, id, compile: a.compile, run: a.run, instr: a.instr, framesSysvar: a.framesSysvar, screenSha };
  const problems = [];
  if (a.compile !== b.compile || a.run !== b.run || a.instr !== b.instr || a.framesSysvar !== b.framesSysvar || sha(b.rows.join('\n')) !== screenSha) problems.push('two fresh machines DIFFER');
  const want = side === 'leap' && prog.expect_leap ? prog.expect_leap : prog.expect;   // P6.5c: Leap still prints the 4 decimals
  if (!findExact(a.rows, want)) problems.push(`answer ${JSON.stringify(want)} not found as a whole token run on a screen row`);
  const frames = (a.compile + a.run) / TICKS_PER_FRAME;
  if (Math.abs(a.framesSysvar - frames) > 1.5) problems.push(`FRAMES delta ${a.framesSysvar} is more than 1.5 from ticks/${TICKS_PER_FRAME} = ${frames.toFixed(2)}`);
  return { pass: problems.length === 0, detail: JSON.stringify(rec) + (problems.length ? ' | ' + problems.join('; ') : '') };
}
