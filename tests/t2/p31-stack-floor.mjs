// P3.1 t2:p31-stack-floor: the deepest SP over a recursion case stays above $F526 + 256 (P3.2; was $F51A + 256 before the native-key cells: the cells are above the stack).
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });
const SY0 = (ctx) => ctx.syms('build-exrom', 'build-home');
export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K, type, iok } = SETUP(ctx);
  for (const l of ['s = 0', 'CALL r(60)', 'PRINT s', 'END', 'PROC r(n):', 's = s + n', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'ENDP']) type(l);
  typeKeys(m, SY0(ctx), [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 200_000_000 });
  const st = m.cpu.state; let min = 0xFFFF, n = 0;
  while (st.pc !== iok && n < 100_000_000) { m.stepInstruction(); n++; if (st.sp < min) min = st.sp; }
  const floor = Math.max(S('NK_SS') + 1 + 256, S('MACHINE_STACK_FLOOR') ?? 0);   // P4.2: the stack is $F800-$FFFF (PLAN 1.4), above everything   // $F526 + 256 (P3.2: the native-key cells NK_NOW..NK_SS, $F520-$F526, follow the text cells $F510-$F51A)
  if (min < floor) bad.push(`the deepest SP $${min.toString(16)} is below $${floor.toString(16)}`);
  if (!chipText(m).some((r) => r.trim() === '1830')) bad.push('the recursion program did not print its sum (1830)');
  // the driver's own depth: one print with a scroll from the stack top
  const r = K.put('XYZ', 23, 30, 0x38); const sc = K.call('GFX_SCROLL_OUTPUT_UP');   // a put at row 23 whose third letter wraps and scrolls (F13), then a bare scroll
  notes.push(`recursion to depth 60: deepest SP $${min.toString(16)} (floor $${floor.toString(16)}, margin ${min - floor} B); the scrolling put from the stack top used ${0xFEFE - r.minSp} B, a bare scroll ${0xFEFE - sc.minSp} B`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-stack-floor');
