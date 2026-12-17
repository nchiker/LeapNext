// P3.5 t1:p35-entries: bank 5's graphics entries and the rules they keep. (1) The entry table: `JP` at $2016 CIRCLE, $2019 FILL, $201C BLOCK, $201F FRAME, $2022 INVERT, $2025 CPLOT, $2028 COPY goes to B5_CIRCLE ...
// B5_COPY, the addresses equal the B5_E_* constants of src/include/ln_text.inc, B5_PALETTE and B5_PRINT are still at $2010/$2013, and the code starts at $2040. (2) R8 over programs that run every word (modes 2 and 5, with
// FILL's snapshot, sweep and write-back and the wide boxes): from the register traffic, a status poll comes before every register write after a command. (3) After the run: the bank shown is the one before (GATE_SHOWN),
// $45 = 0, slots 2 and 3 back as before (FILL's scratch). (4) FILL's scratch-bank guard (P5.1): the wrapper in bank 0 returns the claim's refusal (carry) without calling bank 5, and B5_FILL refuses when no statement claim is held; checked in the listings (t2:p35-fill-edges and
// t2:p51-fill-claim run both). The R3 rule (constants only on the select port) is T0's.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, shadowWatch, textKit, chipState, peek, typeKeys, runUntil, portTrace, pollCheck, slotState } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), B5 = ctx.syms('file:out/build/banks/5/bank.sym');
  const bank = ctx.file('out/build/banks/5/bank.bin'), inc = Buffer.from(ctx.file('src/include/ln_text.inc')).toString('utf8');
  const want = [['B5_E_PALETTE', 0x2010, 'B5_PALETTE'], ['B5_E_PRINT', 0x2013, 'B5_PRINT'], ['B5_E_CIRCLE', 0x2016, 'B5_CIRCLE'], ['B5_E_FILL', 0x2019, 'B5_FILL'], ['B5_E_BLOCK', 0x201C, 'B5_BLOCK'], ['B5_E_FRAME', 0x201F, 'B5_FRAME'],
    ['B5_E_INVERT', 0x2022, 'B5_INVERT'], ['B5_E_CPLOT', 0x2025, 'B5_CPLOT'], ['B5_E_COPY', 0x2028, 'B5_COPY']];
  for (const [name, at, label] of want) {
    const mm = new RegExp(`^${name}\\s+EQU\\s+\\$([0-9A-Fa-f]+)`, 'm').exec(inc);
    if (!mm || parseInt(mm[1], 16) !== at) bad.push(`${name} in ln_text.inc is ${mm?.[1]}, want ${at.toString(16)}`);
    const o = at - 0x2000, tgt = bank[o + 1] | (bank[o + 2] << 8);
    if (bank[o] !== 0xC3 || tgt !== B5.get(label)) bad.push(`$${at.toString(16)}: ${bank[o].toString(16)} ${tgt.toString(16)}, want JP ${label} ($${B5.get(label)?.toString(16)})`);
  }
  if (B5.get('B5_PRINT') < 0x2040 || B5.get('B5_PALETTE') < 0x2040) bad.push('the code starts below $2040');
  notes.push('the table: 9 entries ($2010-$2028) jump to their labels and equal ln_text.inc');
  // P6.2b stage 0 (P6.4 review M-3): bank 0's HOME-visible entries are a top-down block at the top of the bank: JP SPILL_OUT / SPILL_IN / SPILL_FREE at $3FF6 / $3FF9 / $3FFC (each = $2010 + 3k, t0's rule), HOME's SPILL_E_* equal them, one $FF byte after, and any later entry goes below
  {
    const B0 = ctx.syms('file:out/build/banks/0/bank.sym'), b0 = ctx.file('out/build/banks/0/bank.bin');
    for (const [i, [e, tgt]] of [['SPILL_E_OUT', 'SPILL_OUT'], ['SPILL_E_IN', 'SPILL_IN'], ['SPILL_E_FREE', 'SPILL_FREE']].entries()) {
      const at = 0x3FF6 + 3 * i, o = at - 0x2000;
      const lab = B0.get(e.replace('SPILL_E_', 'E_SPILL_'));
      if (S(e) !== at || lab !== at) bad.push(`${e}: HOME says $${S(e)?.toString(16)}, the bank-0 label is $${lab?.toString(16)}, want $${at.toString(16)}`);
      if ((at - 0x2010) % 3 !== 0) bad.push(`${e}: $${at.toString(16)} is not $2010 + 3k`);
      if (b0[o] !== 0xC3 || (b0[o + 1] | (b0[o + 2] << 8)) !== B0.get(tgt)) bad.push(`${e}: $${at.toString(16)} is not JP ${tgt}`);
    }
    if (b0[0x1FFF] !== 0xFF) bad.push('bank 0: the byte after the entry block is not $FF');
    notes.push('bank 0 entry block: JP SPILL_OUT / SPILL_IN / SPILL_FREE at $3FF6 / $3FF9 / $3FFC, equal to HOME\'s SPILL_E_*');
  }
  const lst = Buffer.from(ctx.file('out/build/banks/5/bank.lst')).toString('utf8'), i = lst.indexOf('B5_FILL:'), seg = lst.slice(i, i + 3000);
  if (!/ld\s+a,\(MGR_STMT_N\)[\s\S]{0,200}or\s+a[\s\S]{0,200}scf[\s\S]{0,200}ret\s+z/.test(seg)) bad.push('B5_FILL does not refuse (no statement claim / scf / ret) when the scratch banks are missing');
  const lst0 = Buffer.from(ctx.file('out/build/banks/0/bank.lst')).toString('utf8'), j = lst0.search(/[^_A-Za-z0-9]MGR_FILL:/) + 1;   // P6.3: the label's own line, not E_MGR_FILL: (two more entry slots moved the label past the 3000-char window)
  if (!/call\s+MGR_CLAIM_STMT[\s\S]{0,120}jr\s+c,\.refused[\s\S]{0,300}B5_E_FILL[\s\S]{0,300}call\s+MGR_RELEASE/.test(lst0.slice(j, j + 3000))) bad.push('MGR_FILL does not claim, refuse on carry, call B5_E_FILL and release');
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };
  const s0 = peek(m, S('GATE_SHOWN'), 1)[0], sl0 = slotState(m).slots.join();
  let first = true, polls = 0, cmds = 0, regW = 0;
  for (const mode of [2, 5]) {
    const lines = [`MODE ${mode}`, 'INK 5', 'CIRCLE 100,90,40', 'BLOCK 10,10,40,30', 'FRAME 5,5,60,50', 'INVERT 20,20,70,40', 'CPLOT 12,12', 'COPY 0,0,60,60 TO 120,80', 'FILL 100,90', 'OVER 1', 'BLOCK 30,30,60,60', 'OVER 0', ...(mode === 2 ? ['INK 200', 'BLOCK 80,80,120,110', 'FILL 100,90'] : [])];
    if (!first) fin();
    first = false; type('NEW'); lines.forEach(type); type('INPUT a$');
    // P3.6: the rule that replaces the hold: NO CPU write to the stock screen $4000-$5AFF while stock is mapped (the attribute copy is at ATTR_ADDR; the watch is off, so nothing else would show a stray write)
    const sw = shadowWatch(m), tr = portTrace(m); type('RUN'); tr.stop(); const unheld = sw.stop();
    if (unheld) bad.push(`mode ${mode}: ${unheld} CPU write(s) to the stock screen $4000-$5AFF (P3.6: none allowed)`);
    const pc = pollCheck(tr.ev); polls += pc.polls; cmds += pc.commands; regW += pc.writes;
    for (const b of pc.bad.slice(0, 3)) bad.push(`mode ${mode}: R8: ${b}`);
    if (chipState(m).link !== LINK_NORMAL) bad.push(`mode ${mode}: $45 is ${chipState(m).link} after the statements`);
    if (peek(m, S('GATE_SHOWN'), 1)[0] !== s0) bad.push(`mode ${mode}: the bank shown is ${peek(m, S('GATE_SHOWN'), 1)[0]}, was ${s0}`);
    if (slotState(m).slots.join() !== sl0) bad.push(`mode ${mode}: slot registers ${slotState(m).slots.join()} after the run, were ${sl0}`);
  }
  notes.push(`R8 over two programs that run all seven words (${cmds} commands, ${polls} polls, ${regW} register writes): no write after a command without a poll; the bank shown, $45 = 0 and the slot registers are as before; the FILL guard (claim refused / no claim: carry) is in the code`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p35-entries');
