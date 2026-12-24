// P3.5 t2:p35-fill-edges (code review M1, M2, M3, L1): BLOCK, FRAME and INVERT with the low corner at the largest coordinate, and a reversed corner pair (part 5 of the old unit).
// P13.D (review change 3, owner Q4 yes, 2026-12-24; docs/parts/P13.D_drawing.md 3): FILL is the chip's command 12. Removed with their subject: part 1 (the seed limit F5_CAP: the ROM keeps no seed stack), part 4 (the time
// between FILL's own BREAK polls: the chip spreads; BREAK latency is in t2:p13d-fill-break) and part 6 (the scratch-bank guard: FILL claims no banks). Part 2 (a region in the last cell row) is a row of t2:p13d-fill;
// part 3 (BREAK before anything is painted) is a row of t2:p13d-fill-break.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const img = () => ctx.machine('full', { images: 'build' });
  const kit = (m) => {
    const SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const program = (lines) => { type('NEW'); lines.forEach((l) => type(l)); type('INPUT a$'); type('RUN'); };
    return { m, S, SY, K, type, program, iok };
  };
  const grab = (m) => { const w = chipWide(m), { cols, rows, width, height } = w.shape, bits = new Uint8Array(width * height), recs = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); recs.push(`${cl.ink},${cl.paper},${cl.flags}`); for (let k = 0; k < 8; k++) for (let x = 0; x < 8; x++) bits[(r * 8 + k) * width + c * 8 + x] = (cl.bytes[k] >> (7 - x)) & 1; }
    return { bits, recs, width, height, cols, rows }; };
  // ---------------- (5) boxes whose low corner is the largest coordinate ----------------
  for (const [mode, W, H] of [[2, 256, 192], [5, 512, 384]]) {
    for (const [name, stmt, want] of [
      ['BLOCK corner', `BLOCK ${W - 1},${H - 1},${W - 1},${H - 1}`, (x, y) => x === W - 1 && y === H - 1],
      ['FRAME right column', `FRAME ${W - 1},0,${W - 1},${H - 1}`, (x) => x === W - 1],
      ['INVERT bottom row', `INVERT 0,${H - 1},${W - 1},${H - 1}`, (x, y) => y === H - 1],
      ['BLOCK, corners reversed', `BLOCK ${W - 1},${H - 1},${W - 3},${H - 3}`, (x, y) => x >= W - 3 && y >= H - 3],
    ]) {
      const B = kit(img()); B.program([`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', stmt]);
      const g = grab(B.m); let wrong = 0, set = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g.bits[y * g.width + x]; if (v) set++; if (v !== (want(x, y) ? 1 : 0)) wrong++; }
      if (wrong) bad.push(`mode ${mode} ${stmt}: ${wrong} pixels wrong (${set} set)`);
    }
  }
  notes.push('BLOCK / FRAME / INVERT with the low corner at 255 / 191 (and 511 / 383) and a reversed corner pair: exactly the box, nothing else, modes 2 and 5');

  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-fill-edges');
