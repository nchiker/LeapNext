// P12.4 t4:p124-isr (docs/parts/P12.4.md 4.4, 8; PLAN 1.8 R1): the frame interrupt with a tune on (bank 1 over slot 1) forced between the instructions of a running program.
// A looped three-voice tune plays while the program runs far calls, a SOUND 2, EXP (bank 1), string and array work (the slot mappers), a file write and read, MEMCOPY, FLIP and a trapped error
// from a bank (GATE_ERR). The interrupt (m.cpu.irq()) is injected the first two times each instruction of each bank is reached with interrupts on. After each one: every register, SP, IFF, the
// register $27 selects, GATE_SHOWN, the slot registers and $19 are as before. Inside the gate, between the shadow's write and its OUT, the bank shown may already be the new one (R4).
// Control: a ROM whose tail does not put $32 and $27 back is caught.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p124.mjs';
import { bankSym } from '../lib/p123.mjs';
import { slotState, doorCounts, typeKeys, poke, atHome, peek } from '../../tools/machine.mjs';

const PROG = ['SOUND 2,4,77', 'PLAY "T240 1c))", "O3V9 1e&))", "1g1d))"', 'DIM a(60)', 'a(3) = EXP(2)', 's$ = "ab" + "cd"', 'SOUND 2,5,1', 'h = OPEN("W.TXT", "w")', 'FPRINT h, s$', 'CLOSE h',
  'h = OPEN("W.TXT", "r")', 'r$ = FLINE$(h)', 'CLOSE h', 'MEMCOPY 254, 4, 255, 16384, 1', 'WHEN ERROR e', 'r$ = FLINE$(3)', 'ELSE', 'PRINT "t"', 'END WHEN', 'PRINT INT(a(3)); r$; s$', 'INPUT z$', 'FLIP', 'FLIP', 'PLAY ""'];

// Runs PROG with the interrupt forced in; mutant patches the ROM.
function drive(ctx, mutant) {
  const s = kit(ctx, mutant ? { patch: mutant } : {}), m = s.m, S = s.S, st = m.cpu.state, SHOWN = S('GATE_SHOWN');
  const regs = () => [st.a, st.f, st.b, st.c, st.d, st.e, st.h, st.l, st.af_, st.bc_, st.de_, st.hl_, st.ix, st.iy, st.sp, st.iff1, st.iff2].join();
  const seen = new Map(), bad = [], hit = new Set(); let injected = 0, gateRuns = 0, rows = '', waits = 0;
  s.prog(PROG);
  typeKeys(m, s.SY, [...Buffer.from('RUN', 'latin1')], { maxInstr: 600_000_000 });
  const iok = S('IO_READ_KEY'), atKey = () => st.pc === iok && atHome(m, st.pc), enter = () => { poke(m, S('KBD_LASTK'), [13]); poke(m, S('KBD_KEYHIT'), [1]); };
  while (!atKey()) m.stepInstruction();
  enter();
  for (let n = 0; ; n++) {
    if (n > 40_000_000) throw new Error('the program did not end');
    const pc = st.pc;
    if (st.iff1 && !st.ei && !st.halted && !st.prefix && s.on() === 1) {   // only with a tune on: without one the tail does nothing
      const slots = slotState(m), bank = pc >= 0x2000 && pc < 0x4000 ? doorCounts(m).command ?? 'h' : '', key = `${bank}:${pc}`, k = seen.get(key) ?? 0;
      if (k < 2) {
        seen.set(key, k + 1);
        const before = { r: regs(), sel: slots.selected, slots: slots.slots.join(), p: slots.protect, shown: peek(m, SHOWN)[0], cmd: doorCounts(m).command ?? null };
        const sp0 = st.sp;
        if (m.cpu.irq()) {
          let guard = 0; do { m.stepInstruction(); if (++guard > 100000) break; } while (st.sp < sp0);
          const after = slotState(m), cmd = doorCounts(m).command ?? null, shown = peek(m, SHOWN)[0];
          const inGate = pc >= S('GATE_START') && pc < S('GATE_END'), early = inGate && cmd === (shown === 0xFF ? null : shown);
          const wrong = [st.pc !== pc && 'pc', regs() !== before.r && 'registers', after.selected !== before.sel && '$27', shown !== before.shown && 'GATE_SHOWN', cmd !== before.cmd && !early && 'the bank shown',
            after.slots.join() !== before.slots && 'slots', after.protect !== before.p && '$19'].filter(Boolean);
          injected++; if (inGate) gateRuns++; hit.add(key);
          if (wrong.length) { bad.push(`at ${key}: ${wrong.join(', ')}`); if (mutant || bad.length > 3) return { s, bad, injected, rows, hit, gateRuns }; }
        }
      }
    }
    m.stepInstruction();
    if (atKey() && peek(m, S('KBD_KEYHIT'))[0] === 0 && n > 1000) {
      if (waits++) break;
      // the INPUT: the output is on the screen (FLIP comes after it); answer it and go on
      rows = s.F.rows().map((x) => x.trim()).filter(Boolean).join('|');
      enter(); m.stepInstruction(); n = 0;
    }
  }
  return { s, bad, injected, rows, hit, gateRuns };
}

export default async function run(ctx) {
  const problems = [], r = drive(ctx), { s } = r, S = s.S;
  problems.push(...r.bad);
  if (s.ce() || !/t\|7abcdabcd/.test(r.rows)) problems.push(`the program under the interrupts: ce ${s.ce()} ve ${s.ve()}, "${r.rows}"`);
  // the places the note names were reached (HOME below $2000 has no bank mark; chunk 1 is 'h')
  const range = (bank, from, len) => [...r.hit].some((k) => { const [b, pc] = k.split(':'); return b === String(bank) && +pc >= from && +pc < from + len; });
  const at = (label) => r.hit.has(`:${S(label)}`) || r.hit.has(`h:${S(label)}`);
  const need = [...['FARCALL', 'FARCALL_BACK', 'GATE_ERR', 'MAP_S2', 'MAP_S3', 'MAP_S4', 'OP_FLIP'].map((n) => [n, at(n)]),
    ...[['EXP', 1, 'B1_EXP'], ['SOUND 2', 5, 'B5_HW'], ['the file read', 6, 'FS_READ'], ['MEMCOPY', 5, 'B5_MEMCOPY']].map(([n, b, l]) => [n, range(b, bankSym(ctx, b, l), 48)])];
  const missed = need.filter((x) => !x[1]).map((x) => x[0]);
  if (missed.length) problems.push(`not reached: ${missed.join(', ')}`);
  if (r.injected < 1000) problems.push(`only ${r.injected} interrupts`);
  // control: the tail's OUT that puts the bank back becomes NOPs
  const c = drive(ctx, (banks, home) => {
    let done = 0;
    for (let i = S('PL_TAIL'); i < S('PL_END') - 6; i++) if (home[i] === 0x79 && home[i + 1] === 0x32 && home[i + 4] === 0xD3 && home[i + 5] === 0x2F) { home[i + 4] = home[i + 5] = 0; done++; }
    if (done !== 1) throw new Error('mutant pattern not found');
  });
  if (!c.bad.length) problems.push('control: a tail that leaves bank 1 shown was not caught');
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 4).join('; ') : `${r.injected} interrupts with a tune on (${r.gateRuns} inside the gate) left registers, $27, the bank shown, GATE_SHOWN and the slots as before; the control is caught` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p124-isr');
