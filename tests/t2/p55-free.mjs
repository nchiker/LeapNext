// P5.5 t2:p55-free (docs/parts/P5.5.md 4): FREE() = the largest array a DIM can still take, in bytes, a multiple of 16:
//   (free banks above the floor + the claimed data banks) x 8192 - DS_NEXT - 16 (the next descriptor). An INT up to 32,767, a FLOAT above (PRINT shows four decimals).
// Pinned: a fresh machine (491,488), k banks above the floor (k x 8192 - 32), after a DIM, FREE(1) the same figure, a DIM of exactly FREE() bytes taking all of it and the next 16 B refused
// with error 64 and nothing changed, the 1,792K layout, and the float-size rule (review L7, renewed by OD21-g: DIM a(FREE()/16) runs, a fraction is error 11).
import { pathToFileURL } from 'node:url';
import { fileKit, textKit, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let m, F;
  const fresh = (opts = {}) => { m = ctx.machine('full', { images: 'build', ...opts }); F = fileKit(m, SY); F.boot(); };
  const byte = (n, i = 0) => peek(m, S(n) + i)[0];
  const claim = (leave) => {
    const far = S('FARCALL'), at = S('MGR_E_CLAIM_CSP'), STUB = 0xF940, st = m.cpu.state, saved = { ...st }, stack = Array.from(peek(m, 0xFEC0, 0x40));
    const n = byte('MGR_FREE_CNT') - byte('MGR_FLOOR') - leave;
    poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
    const r = textKit(m, S).call(STUB, { b: n });
    poke(m, 0xFEC0, stack); Object.assign(st, saved);
    if (r.f & 1) bad.push(`the claim of ${n} banks was refused`);
  };
  // run a program; returns the screen rows (trimmed, non-empty) and the run error code
  const go = (program, leave = null) => { F.setProgram(program); if (leave !== null) claim(leave); F.type('RUN');   // P6.1: the program's block is claimed first (a source claim never takes the floor); the floor is then 1
    return { rows: F.rows().map((r) => r.trim()).filter(Boolean), err: byte('VM_ERROR_CODE') }; };
  const check = (what, program, expect, { leave = null, err = 0 } = {}) => {
    fresh();
    const r = go(program, leave), got = r.rows.join(' | ');
    if (got !== expect) bad.push(`${what}: "${got}", want "${expect}"`);
    if (r.err !== err) bad.push(`${what}: error ${r.err}, want ${err}`);
  };
  check('a fresh machine', ['PRINT FREE()'], '475104');
  check('FREE(1) is FREE() (float)', ['PRINT FREE(1); " "; FREE()'], '475104 475104');
  check('after DIM a(100): 101 x 5 B = 505 -> 512 B + the 16 B descriptor', ['DIM a(100)', 'PRINT FREE()'], String(475104 - 512 - 16));
  // the figure is k x 8192 - 32 with k banks above the floor (INT up to 32,767: no decimals)
  for (const [k, want] of [[0, '0'], [3, '24544'], [4, '32736'], [5, '40928'], [6, '49120'], [12, '98272']]) check(`${k} banks above the floor`, ['PRINT FREE()'], want, { leave: k });
  check('3 banks: FREE(1) the same', ['PRINT FREE(1); " "; FREE()'], '24544 24544', { leave: 3 });
  check('INT below, FLOAT above 32,767: comparison and arithmetic', ['PRINT FREE() > 32767; " "; FREE() - 32767; " "; FREE() / 16'], '1 442337 29694');
  // a DIM of exactly FREE() bytes takes everything; the next 16 B are refused and nothing changes (3 banks: 24,544 B = 4,908 elements of 5 B at most: DIM a(4907))
  check('DIM of exactly FREE() bytes', ['DIM a(4907)', 'PRINT FREE()'], '0', { leave: 3 });
  check('DIM of FREE() + 16 bytes is refused (error 64), nothing changes', ['PRINT FREE()', 'DIM a(4910)', 'PRINT 1'], '24544 | OUT OF MEMORY LINE 2', { leave: 3, err: 64 });
  fresh(); F.setProgram(['DIM a(4910)']); claim(3);   // P6.1: the program's block first
  { const cells = () => ['MGR_FREE_CNT', 'MGR_DATA_N', 'MGR_DATA_BASE'].map((n) => byte(n)).concat([0, 1, 2].map((i) => byte('DS_NEXT', i))).join(',');
    const before = cells(); F.type('RUN'); const r = { err: byte('VM_ERROR_CODE') };
    if (r.err !== 64) bad.push(`DIM over FREE(): error ${r.err}, want 64`);
    if (cells() !== before) bad.push(`the refused DIM changed the manager's cells: ${before} -> ${cells()}`); }
  // review L7, renewed by OD21-g (P12.1): a whole FLOAT size is a size (DIM a(FREE()/16) runs: 29,694 elements); a fraction is still error 11, a size of 65,536 or more error 64
  check('DIM a(FREE()/16) runs (a whole float size, OD21-g)', ['DIM a(FREE() / 16)', 'PRINT 1'], '1');
  check('DIM a(FREE()/16 + 0.5) is error 11 (a fraction)', ['DIM a(FREE() / 16 + 0.5)', 'PRINT 1'], 'RUNTIME ERROR 11 LINE 1', { err: 11 });
  check('DIM a(FREE()) is error 64 (65,536 or more)', ['DIM a(FREE())', 'PRINT 1'], 'OUT OF MEMORY LINE 1', { err: 64 });
  check('DIM a(INT(FREE()/16)) runs', ['DIM a(INT(FREE() / 16))', 'PRINT FREE() < 491488'], '1');
  // 1,792K: the figure after boot is pinned (220 free banks above the floor: 220 x 8192 - 32)
  fresh({ memory: 'plus-1792k' });
  { const k = byte('MGR_FREE_CNT') - byte('MGR_FLOOR'); const r = go(['PRINT FREE(); " "; BANKS()']), want = `${(k - 2) * 8192 - 32} 224`;   // k is read before the program's block (2 banks with the floor)
    if (r.rows.join(' ') !== want) bad.push(`1,792K: "${r.rows.join(' ')}", want "${want}" (${k} banks above the floor)`); if (k * 8192 - 32 !== 1802208) bad.push(`1,792K: ${k} banks above the floor, the figure ${k * 8192 - 32}, pinned 1,802,208 (220 banks)`); }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'FREE() = k x 8192 - 32 B (491,488 with no program, 475,104 with one, 1,802,208 before it on 1,792K), INT to 32,767 and float above, FREE(1) the same, a DIM of exactly FREE() bytes fits and 16 B more is error 64 with nothing changed, DIM with a whole float size runs, a fraction is error 11 and 65,536 or more error 64' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-free');
