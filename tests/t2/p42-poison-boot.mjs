// P4.2 t2:p42-poison-boot (docs/parts/P4.2.md R3, 8.1): the power-on invariant of MEM_COLD_INIT. The harness boots with zeroed RAM, which hides a cell the cold clear misses; real hardware does not. Two machines boot: one with zeroed RAM
// (the default) and one with $A5 in $8000-$FEFF (everything above the machine stack's top byte is the ROM's or the user's). Both type the same program (a DEF FN, a string join, a FOR loop) and RUN it; the two screens
// must be equal, and after the boot GATE_JP is $C3 and GATE_SHOWN is $FF on both (the gate cells are written by the shim BEFORE the cold clear and must survive it).
// Control: a machine whose PROG_END is poisoned AFTER the boot (the end of the program store; the cold clear and MEM_INIT have already run) must show a different screen, so the comparison can fail.
// P4.2 code review M1: the RAM from SYSVARS_BASE to UDG_RUN_END (the span the cold clear covers) must also be equal after both boots (0 differences on the real build, 775 on a clear that stops at RAM_BUFS: scratch-copy mutant).
import { pathToFileURL } from 'node:url';
import { typeKeys, runUntil, peek, screenRows } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const PROGRAM = ['DEF FN f(x) = x * 10', 'a$ = "ab" + "cd"', 'FOR i = 1 TO 3', 'PRINT i * FN f(i); a$', 'NEXT i', 'RUN'];

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; }, iok = S('IO_READ_KEY'), bad = [];
  const go = (poison, after = null) => {
    const m = ctx.machine('full', { images: 'build' });
    if (poison) m.memory.ram.fill(0xA5, 0x8000, 0xFF00);
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
    const cells = Array.from(peek(m, S('SYSVARS_BASE'), S('UDG_RUN_END') - S('SYSVARS_BASE')));   // P4.2 code review M1: the whole cleared span, read right after the boot
    const gate = [Array.from(peek(m, S('GATE_JP'), 1))[0], Array.from(peek(m, S('GATE_SHOWN'), 1))[0]];
    if (after) after(m);
    for (const l of PROGRAM) { typeKeys(m, SY, [...Buffer.from(l, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${l}`); }
    return { cells, gate, rows: screenRows(m).map((r) => r.trimEnd()).join('\n') };
  };
  const zero = go(false), poison = go(true);
  for (const [tag, r] of [['zeroed', zero], ['poisoned', poison]]) if (r.gate[0] !== 0xC3 || r.gate[1] !== 0xFF) bad.push(`${tag} boot: GATE_JP $${r.gate[0].toString(16)} (want $C3), GATE_SHOWN $${r.gate[1].toString(16)} (want $FF)`);
  const diff = zero.cells.reduce((n, v, i) => n + (v !== poison.cells[i] ? 1 : 0), 0), first = zero.cells.findIndex((v, i) => v !== poison.cells[i]);
  if (diff) bad.push(`RAM $E000..UDG_RUN_END-1 differs after the poisoned boot: ${diff} byte(s), first $${(S('SYSVARS_BASE') + first).toString(16)} (the cold clear stops short)`);
  if (zero.rows !== poison.rows) bad.push(`the screens differ after a poisoned boot:\n--- zeroed\n${zero.rows}\n--- poisoned\n${poison.rows}`);
  if (!/90abcd/.test(zero.rows) || !/abcd/.test(zero.rows)) bad.push('the program did not print its output on the zeroed machine');
  // control: poison SRC_NBLK AFTER the boot; a differing screen (or an error) proves the comparison can fail
  // (P6.2: the control was PROG_END, which placed the symbol table; the symbols are in compile banks now and PROG_END no longer reaches the screen)
  const ctl = go(false, (m) => m.memory.ram.fill(0xA5, S('SRC_NBLK'), S('SRC_NBLK') + 2));
  if (ctl.rows === zero.rows) bad.push('control: a poisoned SRC_NBLK did not change the screen (the unit could not fail)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 2).join(' | ') : 'a boot with $A5 in $8000-$FEFF gives the same screen as the zeroed boot (DEF FN, string join, FOR, RUN); GATE_JP $C3, GATE_SHOWN $FF; control (poisoned SRC_NBLK after the boot) differs' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-poison-boot');
