// P3.3 t1:p33-mode-regs: the bank-4 mode switch (B4_E_MODE) called through the gate for each chip mode 1-6: the chip's $41, $45, $4A, $53 and the scale $5A, the cells TXT_MODE/COLS/ROWS,
// exactly ONE stock-view redraw per switch (the watch goes off first: plan review step 3), a poll before each write (R8, pollCheck), and the stack depth. MODE 0 is MODE 2 (the VM maps it; t2:p33-modes).
import { pathToFileURL } from 'node:url';
import { textKit, chipState, chipReg, peek, poke, portTrace, pollCheck } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const GEO = { 1: [32, 24, 0], 2: [32, 24, 0], 3: [64, 24, 1], 4: [64, 24, 1], 5: [64, 48, 3], 6: [64, 48, 3] };

export default async function run(ctx) {
  const bad = [], notes = [];
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF940, far = (entry) => poke(m, STUB, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 4, entry & 255, entry >> 8, 0xC9]);   // call FARCALL / DB 4 / DW entry / ret
  far(S('B4_E_MODE'));
  let maxStack = 0;
  for (const mode of [3, 1, 6, 2, 5, 4, 4]) {
    const r0 = chipState(m).seen.redraws, tr = portTrace(m);
    const c = K.call(STUB, { a: mode });
    tr.stop();
    const s = chipState(m), [cols, rows, scale] = GEO[mode];
    if (s.mode !== mode || s.link !== 1 || s.regset !== 1 || chipReg(m, 0x53) !== 0) bad.push(`mode ${mode}: $41 ${s.mode}, $45 ${s.link}, $4A ${s.regset}, $53 ${chipReg(m, 0x53)}`);
    if (chipReg(m, 0x5A) !== scale) bad.push(`mode ${mode}: $5A ${chipReg(m, 0x5A)}, want ${scale}`);
    const cell = (n) => peek(m, S(n), 1)[0];
    if (cell('TXT_MODE') !== mode || cell('TXT_COLS') !== cols || cell('TXT_ROWS') !== rows) bad.push(`mode ${mode}: cells ${cell('TXT_MODE')}/${cell('TXT_COLS')}/${cell('TXT_ROWS')} want ${mode}/${cols}/${rows}`);
    if (s.seen.redraws - r0 !== 1) bad.push(`mode ${mode}: ${s.seen.redraws - r0} stock-view redraws, want exactly 1 (the $45 = 0 step avoids the second)`);
    // the order of the plan: $45 = 0, then $41 = m, then $45 = 1 (this core redraws only on the 0 -> 1 edge of the watch or on a $41 write while watching, so the count of redraws alone does not tell the orders apart)
    const seq = tr.ev.filter((e) => e.w && (e.sel === 0x41 || e.sel === 0x45)).map((e) => `${e.sel.toString(16)}=${e.v}`);
    const i41 = seq.indexOf(`41=${mode}`);
    if (i41 < 1 || seq[i41 - 1] !== '45=0' || seq[i41 + 1] !== '45=1') bad.push(`mode ${mode}: the writes of $41 and $45 are ${seq.join(' ')}, want 45=0 then 41=${mode} then 45=1`);
    const pc = pollCheck(tr.ev); if (pc.bad.length) bad.push(`mode ${mode}: ${pc.bad[0]}`);
    const writes41 = tr.ev.filter((e) => e.w && e.sel === 0x41); if (writes41.length !== 1 || writes41[0].v !== mode) bad.push(`mode ${mode}: ${writes41.length} writes of $41 (${writes41.map((e) => e.v)})`);
    maxStack = Math.max(maxStack, 0xFEFE - c.minSp);
  }
  notes.push(`B4_E_MODE for modes 3,1,6,2,5,4,4: $41 = m, $45 = 1, $4A = 1, $53 = 0, $5A = 0/0/1/1/3/3, TXT_MODE/COLS/ROWS, one redraw each, one write of $41, polled (stack ${maxStack} B)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-mode-regs');
