// P10.1 t2:p101-silence (docs/parts/P10.1.md 3, 7; P12.9 named change, docs/parts/P12.9.md 2): AY 2 after each way a VM run can end. Error, BREAK and typed NEW: all silent (R7 = $FF, R8-R10 = 0). A stored run's
// normal end (also after a USR write): the end rule, the volumes of steady and repeating voices 0 and R7 untouched. A typed line that ends well, and a compile error after it: the sound stays. The speed $08 goes back.
// The hard silence is V2_SPILL_EXIT's call of B5_E_HW function 0 (a negative control with that function patched out must be loud).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, SILENT2, noExit } from '../lib/p101.mjs';
import { poke } from '../../tools/machine.mjs';

const LOUD = ['SOUND 2,7,0', 'SOUND 2,8,15', 'SOUND 2,9,16', 'SOUND 2,10,12', 'SOUND 2,11,40', 'SOUND 2,13,14'];   // tone on three channels, one of them on the envelope
export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  // 0. the cold start (V2_SHELL_ENTRY's HW_RESET, before any NEW is typed): CB_SAVED = $FF and AY 2 silent (R7 = $FF); the mutant with that call patched out must show neither
  if (k.cell('CB_SAVED')[0] !== 255 || k.sil() !== SILENT2) bad.push(`cold start: CB_SAVED = ${k.cell('CB_SAVED')[0]}, AY 2 ${k.sil()}`);
  const SYS = ctx.syms('build-exrom', 'build-home');
  const noReset = (banks, home) => {
    const at = SYS.get('V2_SHELL_ENTRY'), hr = SYS.get('HW_RESET');
    let i = at; while (i < at + 16 && !(home[i] === 0xCD && home[i + 1] === (hr & 255) && home[i + 2] === (hr >> 8))) i++;
    if (i >= at + 16) throw new Error('noReset: the call of HW_RESET was not found');
    home[i] = home[i + 1] = home[i + 2] = 0;
  };
  const cm = kit(ctx, { patch: noReset });
  if (cm.cell('CB_SAVED')[0] === 255 || cm.ay2()[7] === 255) bad.push(`cold-start control: with the call patched out CB_SAVED = ${cm.cell('CB_SAVED')[0]}, R7 = ${cm.ay2()[7]}: the test cannot see the call`);
  notes.push('after the cold start, before any NEW: CB_SAVED = $FF and AY 2 silent; the control without the HW_RESET call shows neither');
  const loudNow = () => { const a = k.ay2(); return a[8] === 15 && a[9] === 16 && a[10] === 12 && a[7] === 0; };
  const check = (tag, wantErr, want = SILENT2) => {
    const got = want === 'end' ? k.ay2().slice(8, 11).join() : k.sil();
    if (got !== (want === 'end' ? '0,0,0' : want)) bad.push(`${tag}: AY 2 ${want === 'end' ? 'R8,R9,R10' : 'R7,R8,R9,R10'} = ${got}`);
    if (wantErr !== undefined && k.err() !== wantErr) bad.push(`${tag}: error ${k.err()}, wanted ${wantErr}`);
  };
  // 1. normal end; the same program held at INPUT is loud
  k.program([...LOUD, 'INPUT a$']); k.run();
  if (!loudNow()) bad.push(`before the end: AY 2 ${k.ay2().join()}`);
  k.enter(); check('normal end (after INPUT)', 0, 'end');
  k.enter();
  k.program([...LOUD, 'PRINT 1']); k.run(); check('normal end', 0, 'end'); if (k.ay2()[7] !== 0) bad.push(`normal end: R7 = ${k.ay2()[7]}, wanted untouched`); k.dismiss();
  // 2. an error in a stored run (division by zero: VM_ERR_COMMON)
  k.program([...LOUD, 'x = 1 / 0']); k.run(); check('error in a stored run', 5); k.dismiss();
  // 3. an error raised in a bank (through GATE_ERR): FEOF of a handle that is not open
  k.program([...LOUD, 'x = FEOF(0)']); k.run();
  if (k.err() === 0) bad.push('bank error: FEOF(0) on a closed handle raised no error');
  check('error raised in a bank', undefined); k.dismiss();
  // 4. a typed immediate line, and a compile error after it
  const loud2 = () => { const a = k.ay2(); return a[7] === 0 && a[8] === 15; };
  k.type(':SOUND 2,7,0 : SOUND 2,8,15 : INPUT a$');
  if (!loud2()) bad.push(`typed SOUND 2 line: not loud while it waits: ${k.ay2().join()}`);
  k.enter(); check('typed SOUND 2 line keeps its sound', undefined, '0,15,0,0'); k.key([32]); k.wait();
  k.type(':SOUND 2,7,0 : SOUND 2,8,15 : INPUT a$');
  if (!loud2()) bad.push(`before the compile error: AY 2 not loud: ${k.ay2().join()}`);
  k.enter(); k.key([32]); k.wait();
  k.type(':PRINT (');   // a line that does not compile (the VM does not run: AY 2 keeps the previous line's sound)
  check('compile error after an immediate SOUND 2', undefined, '0,15,0,0'); k.key([32]); k.wait();
  k.type(':SOUND 2,9,16 : x = 1 / 0'); check('typed line with an error', 5);
  k.key([32]); k.wait();
  // 5. BREAK in a loop: loud while it runs, silent after
  k.program([...LOUD, 'FOR i = 1 TO 100000', 'NEXT i']); k.go(); k.frames(20);
  if (!loudNow()) bad.push(`BREAK: not loud while running: ${k.ay2().join()}`);
  k.breakKey();
  check('BREAK', 66); k.dismiss();
  // 6. machine code through USR writes AY 2 R8 = 15 (ld a,$88 / out ($27),a / ld a,15 / out ($2F),a / ret): the exit silences it (PLAN 1.7: documented, not enforced)
  const code = [0x3E, 0x88, 0xD3, 0x27, 0x3E, 0x0F, 0xD3, 0x2F, 0xC9];
  k.program([...code.map((b, i) => `POKE ${30720 + i}, ${b}`), 'x = USR(30720)', 'INPUT a$']); k.run();
  if (k.ay2()[8] !== 15) bad.push(`USR: R8 = ${k.ay2()[8]}, wanted 15 while the run waits`);
  k.enter(); check('USR write', 0, 'end'); k.enter();
  // 6b. the speed CBEEP took away goes back at the exit: CB_SAVED = 1 set from outside (as CBEEP's loop would leave it), $08 = 3 at the ceiling 8x; the run's exit puts $08 = 1 and CB_SAVED = $FF
  k.program(['PRINT 1']); k.m.setSpeed(8); k.setHw(0x08, 3); poke(k.m, k.S('CB_SAVED'), [1]);
  k.run();
  if (k.hw(0x08) !== 1 || k.cell('CB_SAVED')[0] !== 255) bad.push(`the exit's $08 restore: $08 = ${k.hw(0x08)} (wanted 1), CB_SAVED = ${k.cell('CB_SAVED')[0]} (wanted 255)`);
  k.dismiss();
  // 7. NEW: AY 2 made loud from outside, the speed set below the ceiling; typed NEW silences and puts $08 at $09 (PLAN 1.9)
  k.m.setSpeed(8);
  k.setHw(0x87, 0); k.setHw(0x88, 15); k.setHw(0x89, 16); k.setHw(0x08, 0);
  const before = k.hw(0x08);
  if (k.sil() === SILENT2 || before !== 0) bad.push(`NEW setup: AY 2 ${k.sil()}, speed ${before}`);
  k.type('NEW');
  check('typed NEW');
  if (k.hw(0x08) !== k.hw(0x09)) bad.push(`NEW: $08 = ${k.hw(0x08)}, the ceiling $09 = ${k.hw(0x09)}`);
  notes.push('AY 2 silent after an error in a stored run, an error raised in a bank, a typed line with an error, BREAK and NEW; volumes 0 after a stored run\'s normal end and a USR write; a typed SOUND 2 line and a compile error after it keep the sound; NEW puts $08 at the ceiling; the exit puts back a saved $08');
  // 8. negative control: with the exit call answered by a return, the same error run stays loud
  const c = kit(ctx, { patch: noExit });
  c.program([...LOUD, 'x = 1 / 0']); c.run();
  const a = c.ay2();
  if (c.err() !== 5 || a[8] !== 15 || a[9] !== 16) bad.push(`control: with the exit patched out AY 2 is ${c.sil()} (R8 ${a[8]}): the test cannot see the exit`);
  notes.push('the negative control (exit patched out) stays loud');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p101-silence');
