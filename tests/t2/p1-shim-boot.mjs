// P1.1: the shim, one instruction at a time from reset to $0100, on 128K, 512K and 1,792K (PLAN 5.1 focus: the invariant / copy and protect order,
// no watched fetch before step 3). At every step: no M1 fetch at a watched `fetch` address while slot 0 is stock; slot 0 mapped implies protected; the copy bank is
// still all zero up to SHIM_COPY_START and equals HOME $0000-$1FFF from SHIM_COPY_END. At $0100: slot 0 = copy bank, $19 bit 0, slot 2 stock, register 0 selected,
// stock RAM and the other added banks as at reset. Then on to IO_READ_KEY (row 23 shows the version 3.0.0 banner); on the 128K machine (fewer than 64 banks) WIN_BOOT halts at WIN_HALT instead (P4.3).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { runUntil, chipText, instructions, slotState, watchFetches, addedRamHashExcept, bankDump, peek, readMapped } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const hex = (u8) => Buffer.from(u8).toString('hex');
const sha = (u8) => createHash('sha256').update(u8).digest('hex');

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const copyStart = S('SHIM_COPY_START'), copyEnd = S('SHIM_COPY_END'), iok = ctx.sym('build-home', 'IO_READ_KEY'), cold = S('V2_COLD_START');
  const home = ctx.file('out/build/leapnext-0.rom'), homeHex = hex(home.subarray(0, 0x2000));
  const watched = JSON.parse(new TextDecoder().decode(ctx.file('tools/watched-addresses.json'))).entries.filter((e) => e.kind === 'fetch').map((e) => e.addr);
  const problems = [], notes = [];
  for (const [memory, bank] of [['plus-128k', 15], ['plus-512k', 63], ['plus-1792k', 223]]) {
    const m = ctx.machine('full', { images: 'build', memory }), st = m.cpu.state, tag = `${memory}`;
    const zeroHex = '00'.repeat(0x2000), ramB = peek(m, 0x4000, 0xC000).slice(), ram0 = (() => { ramB[ctx.sym('build-home', 'GATE_SHOWN') - 0x4000] = 0xFF; ramB[ctx.sym('build-home', 'GATE_JP') - 0x4000] = 0xC3; return sha(ramB); })(), others0 = addedRamHashExcept(m, bank), sp0 = st.sp;
    const hits = [];
    watchFetches(m, watched, (addr) => hits.push({ addr, slot0: slotState(m).slots[0] }));
    let phase = 0, n = 0, wr = 0;   // phase 0: before the loop; 1: in the loop; 2: after it
    while (st.pc !== cold && n < 20000 && !st.halted) {
      m.stepInstruction(); n++;
      const s = slotState(m);
      if (s.slots[0] !== 0xFF && (s.protect & 1) === 0) { problems.push(`${tag}: slot 0 shows $${s.slots[0].toString(16)} unprotected at step ${n} (pc $${st.pc.toString(16)})`); break; }
      if (phase === 0) {
        if (bankDump(m, bank) !== zeroHex) { problems.push(`${tag}: the copy bank was written before SHIM_COPY_START (step ${n})`); break; }
        if (st.pc === copyStart) phase = 1;
      } else if (phase === 1) { if (st.pc === copyEnd) phase = 2; }
      if (phase === 2) { wr++; if (bankDump(m, bank) !== homeHex) { problems.push(`${tag}: the copy bank differs from HOME $0000-$1FFF after the loop (step ${n})`); break; } }
    }
    if (st.pc !== cold) problems.push(`${tag}: $0100 not reached after ${n} instructions (pc $${st.pc.toString(16)}, halted ${st.halted})`);
    const inShim = hits.length, early = hits.filter((h) => h.slot0 === 0xFF);
    if (early.length) problems.push(`${tag}: ${early.length} watched fetch(es) while slot 0 was stock, first at $${early[0].addr.toString(16)}`);
    const s = slotState(m);
    if (s.slots[0] !== bank || (s.protect & 1) !== 1 || s.slots[2] !== 0xFF || s.selected !== 0) problems.push(`${tag}: at $0100 slot 0=${s.slots[0]} (want ${bank}) $19=${s.protect} slot 2=${s.slots[2]} selected=${s.selected}`);
    if (s.slots.some((x, i) => i !== 0 && x !== 0xFF)) problems.push(`${tag}: a slot other than 0 is mapped at $0100: ${s.slots.join(',')}`);
    if (sha(peek(m, 0x4000, 0xC000)) !== ram0) problems.push(`${tag}: stock RAM $4000-$FFFF changed during the shim`);
    if (addedRamHashExcept(m, bank) !== others0) problems.push(`${tag}: an added-RAM bank other than the copy bank was written`);
    if (st.sp !== sp0) problems.push(`${tag}: SP changed (${sp0} to ${st.sp})`);
    const instrShim = instructions(m);
    const below = memory === 'plus-128k';   // P4.3 (Q-B, OD19): fewer than 64 banks: WIN_BOOT halts at WIN_HALT (P4.5: after drawing the refusal screen, t2:p45-refusal), so there is no key wait; the shim itself is as on the other machines
    const r = runUntil(m, [iok], { maxInstr: below ? 5_000_000 : 80_000_000 });
    const instrKey = instructions(m);
    const rows = r.status === 'HIT' ? chipText(m) : [];   // P3.1: on the chip (row 23's banner is drawn by the status entry)
    if (below) { const hl = S('WIN_HALT'); if (r.status === 'HIT' || !st.halted || st.pc < hl + 5 || st.pc > hl + 8) problems.push(`${tag}: expected the halt at WIN_HALT $${hl.toString(16)}, got ${r.status} at $${st.pc.toString(16)}`); }
    else if (r.status !== 'HIT' || rows[23] !== '2068 LEAP V3.0.0') problems.push(`${tag}: IO_READ_KEY ${r.status}, row 23 ${JSON.stringify(rows[23])}`);
    // readMapped costs bus time (196,608 ticks), so it runs after the IO_READ_KEY run: the logged counts are the real ones (P1.1 code review, finding 1)
    if (hex(readMapped(m, 0, 0x2000)) !== homeHex) problems.push(`${tag}: what the CPU sees at $0000-$1FFF is not HOME`);
    notes.push(`${tag}: bank ${bank}, ${instrShim} instructions to $0100, ${instrKey} to IO_READ_KEY, ${inShim} watched fetch(es) during the shim, ${wr} steps checked after the loop`);
  }
  for (const l of notes) ctx.log(l);
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-boot');
