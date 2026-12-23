// P10.1 t1:p101-regs: the register numbers of bank 5's hardware words (banks/ln_hw.inc, B5_HW to B5_HW_END): every `out ($27),a` is directly after `ld a,n` with n one of $F1 (DMA status: STOP), $87-$8A (AY 2 R7-R10, the
// exit's silence; P12.9: $8D, the envelope shape, read at a run's end) or $08 (the speed); never $32 (the gate's), a storage register or any other; the only OUT (C) sites are the two of SOUND chip 2's run-time register (select $80 + r, data) and REG's select of a run-time register, after `ld c,$27` and `ld c,$2F`; MEMCOPY selects $F1-$F3 (P10.3);
// no block out. Chip 1's ports ($F5, $F6) are not the pair. Plants of $32, $C1 and an OTIR must be flagged. Read from out/build/banks/5/bank.lst and bank.sym.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

const OK = new Set([0xF1, 0xF2, 0xF3, 0x87, 0x88, 0x89, 0x8A, 0x8D, 0x08, 0x09]);
export function scan(text, lo, hi) {
  const rows = [], bad = [];
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const addr = parseInt(raw.slice(6, 10), 16), bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16));
    if (addr >= lo && addr < hi && bytes.length) rows.push({ addr, bytes });
  }
  let outc = 0;
  rows.forEach((r, i) => {
    if (r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27) { const p = rows[i - 1]; if (!p || p.bytes[0] !== 0x3E || !OK.has(p.bytes[1])) bad.push(`$${r.addr.toString(16)} not after ld a,n of a register of this file`); }
    if (r.bytes[0] === 0xED && [0xA3, 0xB3, 0xAB, 0xBB].includes(r.bytes[1])) bad.push(`$${r.addr.toString(16)} a block out`);
    if (r.bytes[0] === 0xED && [0x41, 0x49, 0x51, 0x59, 0x61, 0x69, 0x71, 0x79].includes(r.bytes[1])) {
      outc++;
      const p = rows[i - 1];
      if (!p || p.bytes[0] !== 0x0E || (p.bytes[1] !== 0x27 && p.bytes[1] !== 0x2F)) bad.push(`$${r.addr.toString(16)} out (c) not after ld c,$27 or ld c,$2F`);
    }
  });
  return { sites: rows.filter((r) => r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27).length, outc, bad };
}
export default async function run(ctx) {
  const bad = [];
  const lst = Buffer.from(ctx.file('out/build/banks/5/bank.lst')).toString('latin1'), sym = Buffer.from(ctx.file('out/build/banks/5/bank.sym')).toString('latin1');
  const at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16);
  const lo = at('B5_HW'), hi = at('B5_HW_END'), r = scan(lst, lo, hi);
  bad.push(...r.bad);
  if (r.sites !== 18) bad.push(`${r.sites} register selects with out ($27),a, expected 18 (the run's end 4: $8D $88-$8A, the exits 6, the reset 2, SPEED n 2, CBEEP 1 (its end is the exit's tail), MEMCOPY $F2 $F3 $F1): the scan is blind or the code changed`);
  if (r.outc !== 3) bad.push(`${r.outc} out (c) sites, expected 3 (SOUND chip 2's register select and data, REG's run-time select)`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;
  for (const [v, tag] of [[0x32, '$32'], [0xC1, '$C1']]) {
    const planted = lst + '\n' + row(lo + 1, `3E ${v.toString(16).toUpperCase()}`, `ld a,${tag}`) + '\n' + row(lo + 3, 'D3 27', 'out (CH_SEL),a') + '\n';
    if (scan(planted, lo, hi).bad.length === 0) bad.push(`a select of ${tag} planted was not flagged`);
  }
  const planted2 = lst + '\n' + row(lo + 1, 'ED B3', 'otir') + '\n';
  if (scan(planted2, lo, hi).bad.length === 0) bad.push('a planted otir was not flagged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${r.sites} register selects in B5_HW..B5_HW_END, each after ld a,n of $F1-$F3 (DMA: stop, index, data), $87-$8A, $8D or $08, $09; ${r.outc} out (c) sites after ld c,$27/$2F; plants of $32, $C1 and an OTIR flagged` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p101-regs');
