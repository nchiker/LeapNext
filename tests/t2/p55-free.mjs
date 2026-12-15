// P5.5 t2:p55-free (docs/parts/P5.5.md 4): FREE() = the largest array a DIM can still take, in bytes, a multiple of 16:
//   (free banks above the floor + the claimed data banks) x 8192 - DS_NEXT - 16 (the next descriptor). An INT up to 32,767, a FLOAT above (PRINT shows four decimals).
// Pinned: a fresh machine (458,720), k banks above the floor (k x 8192 - 32), after a DIM, FREE(1) the same figure, a DIM of exactly FREE() bytes taking all of it and the next 16 B refused
// with error 64 and nothing changed, the 1,792K layout, and the float-size rule (review L7: DIM a(FREE()/16) is error 11, DIM a(INT(FREE()/16)) runs).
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
  const go = (program) => { F.setProgram(program); F.type('RUN'); return { rows: F.rows().map((r) => r.trim()).filter(Boolean), err: byte('VM_ERROR_CODE') }; };
  const check = (what, program, expect, { leave = null, err = 0 } = {}) => {
    fresh(); if (leave !== null) claim(leave);
    const r = go(program), got = r.rows.join(' | ');
    if (got !== expect) bad.push(`${what}: "${got}", want "${expect}"`);
    if (r.err !== err) bad.push(`${what}: error ${r.err}, want ${err}`);
  };
  check('a fresh machine', ['PRINT FREE()'], '458720.0000');
  check('FREE(1) is FREE() (float)', ['PRINT FREE(1); " "; FREE()'], '458720.0000 458720.0000');
  check('after DIM a(100): 101 x 5 B = 505 -> 512 B + the 16 B descriptor', ['DIM a(100)', 'PRINT FREE()'], '458720.0000'.replace('458720', String(458720 - 512 - 16)) + '');
  // the figure is k x 8192 - 32 with k banks above the floor (INT up to 32,767: no decimals)
  for (const [k, want] of [[0, '0'], [3, '24544'], [4, '32736'], [5, '40928.0000'], [6, '49120.0000'], [12, '98272.0000']]) check(`${k} banks above the floor`, ['PRINT FREE()'], want, { leave: k });
  check('3 banks: FREE(1) the same', ['PRINT FREE(1); " "; FREE()'], '24544 24544', { leave: 3 });
  check('INT below, FLOAT above 32,767: comparison and arithmetic', ['PRINT FREE() > 32767; " "; FREE() - 32767; " "; FREE() / 16'], '1 425953.0000 28670.0000');
  // a DIM of exactly FREE() bytes takes everything; the next 16 B are refused and nothing changes (3 banks: 24,544 B = 4,908 elements of 5 B at most: DIM a(4907))
  check('DIM of exactly FREE() bytes', ['DIM a(4907)', 'PRINT FREE()'], '0', { leave: 3 });
  check('DIM of FREE() + 16 bytes is refused (error 64), nothing changes', ['PRINT FREE()', 'DIM a(4910)', 'PRINT 1'], '24544 | OUT OF MEMORY LINE 2', { leave: 3, err: 64 });
  fresh(); claim(3);
  { const cells = () => ['MGR_FREE_CNT', 'MGR_DATA_N', 'MGR_DATA_BASE'].map((n) => byte(n)).concat([0, 1, 2].map((i) => byte('DS_NEXT', i))).join(',');
    const before = cells(), r = go(['DIM a(4910)']);
    if (r.err !== 64) bad.push(`DIM over FREE(): error ${r.err}, want 64`);
    if (cells() !== before) bad.push(`the refused DIM changed the manager's cells: ${before} -> ${cells()}`); }
  // review L7: a float size is refused (error 11); INT() makes it an integer
  check('DIM a(FREE()/16) is error 11 (a float size)', ['DIM a(FREE() / 16)', 'PRINT 1'], 'RUNTIME ERROR 11 LINE 1', { err: 11 });
  check('DIM a(INT(FREE()/16)) runs', ['DIM a(INT(FREE() / 16))', 'PRINT FREE() < 458720'], '1');
  // 1,792K: the figure after boot is pinned (216 free banks above the floor: 216 x 8192 - 32)
  fresh({ memory: 'plus-1792k' });
  { const r = go(['PRINT FREE(); " "; BANKS()']); const k = byte('MGR_FREE_CNT') - byte('MGR_FLOOR'), want = `${k * 8192 - 32}.0000 224`;
    if (r.rows.join(' ') !== want) bad.push(`1,792K: "${r.rows.join(' ')}", want "${want}" (${k} banks above the floor)`); if (k * 8192 - 32 !== 1769440) bad.push(`1,792K: ${k} banks above the floor, the figure ${k * 8192 - 32}, pinned 1,769,440 (216 banks)`); }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'FREE() = k x 8192 - 32 B (458,720 fresh, 1,769,440 on 1,792K), INT to 32,767 and float above, FREE(1) the same, a DIM of exactly FREE() bytes fits and 16 B more is error 64 with nothing changed, DIM with a float size is error 11 and INT() fixes it' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-free');
