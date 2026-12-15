// P5.5 t1:p55-float-build (docs/parts/P5.5.md 4, 9): ARR_B_FREE's 24-bit figure becomes the right integer or the exact float. The cells are set directly (floor 0, no claimed data banks, DS_NEXT = D, n free banks) and the
// bank-0 entry called through the gate: figure = max(0, n x 8192 - D - 16) rounded down to 16; carry clear and HL up to 32,767, else carry set and the five bytes of the float on the calculator stack.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { M } from '../lib/p55.mjs';

// [free banks, DS_NEXT]
const CASES = [[4, 16], [5, 16], [56, 16], [224, 16], [5, 8176], [5, 8192], [5, 8175], [5, 8161], [4, 65535], [3, 16], [0, 16], [1, 8192], [1, 8176], [8, 65520], [64, 16], [224, 1835008 - 32], [224, 1835008 - 33], [2, 16000], [7, 1]];

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, bad = [], seen = [];
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no key wait');
  const FC = S('FARCALL'), EN = S('ARR_E_FREE'), STUB = 0xF700;
  for (const [n, d] of CASES) {
    poke(m, S('MGR_FREE_CNT'), [n]); poke(m, S('MGR_FLOOR'), [0]); poke(m, S('MGR_DATA_N'), [0]); poke(m, S('MGR_DATA_BASE'), [0]);
    poke(m, S('DS_NEXT'), [d & 255, (d >> 8) & 255, (d >> 16) & 255]);
    poke(m, STUB, [0xCD, FC & 255, FC >> 8, 0, EN & 255, EN >> 8, 0x18, 0xFE]);
    st.sp = 0xFF00; st.pc = STUB; st.halted = 0;
    if (runUntil(m, [STUB + 6], { maxInstr: 1_000_000 }).status !== 'HIT') { bad.push(`n=${n} D=${d}: did not return`); continue; }
    const want = Math.max(0, n * 8192 - d - 16) & ~15, carry = st.f & 1, hl = (st.h << 8) | st.l;
    if (want <= 32767) { if (carry || hl !== want) bad.push(`n=${n} D=${d}: carry ${carry} HL ${hl}, want INT ${want}`); }
    else {
      const got = Array.from(peek(m, S('CALC_STACK'), 5)), exp = M.pack(M.fromInt(want));
      if (!carry || got.join() !== exp.join()) bad.push(`n=${n} D=${d}: carry ${carry} bytes ${got}, want FLOAT ${want} = ${exp}`);
    }
    seen.push(want);
  }
  if (!seen.includes(32752) || !seen.some((v) => v > 32767 && v < 32800)) bad.push('the INT/FLOAT boundary 32,752 / 32,768 was not met');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${CASES.length} figures (${seen.filter((v) => v <= 32767).length} INT, ${seen.filter((v) => v > 32767).length} FLOAT, up to ${Math.max(...seen)}): the 24-bit figure is exact in both forms; the boundary is 32,752 INT / 32,768 FLOAT` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p55-float-build');
