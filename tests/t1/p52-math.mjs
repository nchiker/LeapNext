// P5.2 t1:p52-math (docs/parts/P5.2.md 8): the 24-bit arithmetic of the arrays against a host reference: ARR_MUL (A:HL x DE, carry = over 24 bits), DIM's limits (count at 2^24-1 and 2^24, bytes at 2^21-1 and 2^21:
// refused before any claim), and the row-major strides of 4 dimensions, read straight from the data bank. Control: a wrong expected value is seen.
import { pathToFileURL } from 'node:url';
import { textKit, fileKit, bankBytes, peek, poke, typeKeys, runUntil } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  // ARR_MUL through a direct call
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  let n = 0;
  const xs = [0, 1, 2, 3, 255, 256, 257, 4095, 4097, 32767, 65535, 65536, 0x7FFFFF, 0x800000, 0xFFFFFF], ys = [0, 1, 2, 5, 255, 256, 257, 4095, 4097, 32767, 65535];
  for (const x of xs) for (const y of ys) {
    const r = K.call('ARR_MUL', { a: x >> 16, h: (x >> 8) & 255, l: x & 255, d: y >> 8, e: y & 255 }), want = x * y, over = want > 0xFFFFFF, carry = (r.f & 1) === 1;
    const got = r.a * 65536 + r.h * 256 + r.l;
    if (carry !== over || (!over && got !== want)) bad.push(`${x} x ${y}: got ${got} carry ${carry}, want ${want}`);
    n++;
  }
  // DIM's limits: every one ends in error 64 with the manager's cells untouched
  const env = ctxEnv(ctx);
  const limits = [['count 2^24', 'DIM a(256, 256, 256)'], ['count 2^24-1', 'DIM a(4095, 4097)'], ['bytes just under 2^21 (419,430 elements of 5 B)', 'DIM a(1023, 410)'], ['bytes over 2^21 (419,432)', 'DIM a(4033, 104)'], ['string bytes 2^21-1', 'DIM a$(16513, 127)'], ['string count 32767 w 255', 'DIM a$(32767, 255)']];
  for (const [what, line] of limits) {
    let mm = null;
    const r = runCase(env, { set: 'p52', id: what, lines: [line], keys: [], maxi: 200_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { mm = x; } }).t3r;
    if (r.ve !== 64) bad.push(`${what}: error ${r.ve}, want 64`);
    if (peek(mm, S('MGR_DATA_N'))[0] !== 0 || peek(mm, S('DS_NEXT'))[0] !== 16) bad.push(`${what}: something was claimed`);
  }
  // strides: m(i,j,k,l) is element ((i*5+j)*3+k)*4+l; the first array's data starts at 32 of the first data bank
  const D = [7, 5, 3, 4], lines = [`DIM m(${D.join(', ')})`];
  for (const [a, b] of [['i', 7], ['j', 5], ['k', 3], ['l', 4]]) lines.push(`FOR ${a} = 0 TO ${b - 1}`);
  lines.push('m(i, j, k, l) = i * 1000 + j * 100 + k * 10 + l', 'NEXT l', 'NEXT k', 'NEXT j', 'NEXT i');
  let mm = null;
  const r = runCase(env, { set: 'p52', id: 'strides', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { mm = x; } }).t3r;
  if (r.ve !== 0 || r.ce !== 0) bad.push(`strides: ce ${r.ce} ve ${r.ve}`);
  const bank = bankBytes(mm, peek(mm, S('RAM_MAP'))[0]), want = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 3; k++) for (let l = 0; l < 4; l++) want.push(i * 1000 + j * 100 + k * 10 + l);
  const got = want.map((_, e) => bank.readUInt16LE(32 + 5 * e + 2));
  const wrong = got.findIndex((v, e) => v !== want[e]);
  if (wrong >= 0) bad.push(`strides: element ${wrong} holds ${got[wrong]}, want ${want[wrong]}`);
  if (got.every((v, e) => v === want[e] + 1)) bad.push('control');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `${n} products and their carry as the host; ${limits.length} limit DIMs refused with nothing claimed; ${want.length} elements of a 4-dimension array at their row-major places` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p52-math');
