// P5.1 t1:p51-exhaust (TEST_PLAN P5: exhaustion without a small machine; PLAN 3.3): on a 512K machine the floor at boot is 0 and every free bank is claimable; data claims leave N free (N = 0, 1, 2, 4, 5); a claim of N+1 is refused
// with nothing changed, a claim of N works, everything released, then claimed again. The editor's share (OD19; P13.D 6b: the only floor left): one source claim raises the floor to 1, data and compile claims then stop at 1 free, a source
// claim takes the last bank, the next is refused with nothing changed, releasing holder 0 changes nothing. Then the two ends of the map drawing on the one pool until neither gets another bank, and zeroed cells (a count of 0 holds
// nothing: releases free nothing, claims are refused). The rebuild from the owners' lists holds after every step.
import { pathToFileURL } from 'node:url';
import { poke, peek, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], k = mgrKit(ctx.machine('full', { images: 'build' }), ctx.syms('build-exrom', 'build-home')), { m, S } = k;
  const check = (tag) => { for (const w of k.rebuild().slice(0, 2)) bad.push(`${tag}: ${w}`); };
  const refused = (tag, fn) => { const before = k.snap(), r = fn(); if (!r.carry) bad.push(`${tag}: not refused`); if (k.snap() !== before) bad.push(`${tag}: a refused claim changed the manager's state`); };
  const ok = (tag, fn) => { const r = fn(); if (r.carry) bad.push(`${tag}: refused`); check(tag); };
  const all = k.free(), floor = k.byte('MGR_FLOOR'), count0 = k.byte('MGR_FREE_CNT');
  if (floor !== 0) bad.push(`boot floor ${floor}, want 0`);
  if (all !== count0) bad.push(`MGR_FREE ${all}, count ${count0}: every free bank must be claimable`);
  check('boot');
  ok('every free bank claimed', () => k.data(all)); refused('data claim of 1 with none free', () => k.data(1)); k.release(S('MGR_H_DATA')); check('released');
  for (const n of [0, 1, 2, 4, 5]) {
    const tag = `N=${n}`;
    ok(`${tag}: take all but N`, () => k.data(all - n));
    if (k.free() !== n) bad.push(`${tag}: MGR_FREE ${k.free()}`);
    refused(`${tag}: data claim of N+1`, () => k.data(n + 1));
    refused(`${tag}: compile claim of N+1`, () => k.csp(n + 1));
    ok(`${tag}: data claim of N`, () => k.data(n));
    if (k.free() !== 0) bad.push(`${tag}: MGR_FREE ${k.free()} after taking N`);
    k.release(S('MGR_H_DATA')); check(`${tag}: data released`);
    if (k.byte('MGR_FREE_CNT') !== count0) bad.push(`${tag}: count ${k.byte('MGR_FREE_CNT')} after the releases, want ${count0}`);
    ok(`${tag}: claim again`, () => k.data(all)); k.release(S('MGR_H_DATA')); check(`${tag}: released again`);
  }
  // the editor's share (OD19): one source claim raises the floor to 1; data and compile claims then leave one bank free, a source claim takes it, the next is refused with nothing changed
  const src = () => { const at = S('MGR_E_CLAIM_SRC'), far = S('FARCALL'), STUB = 0xF940; poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]); const r = k.K.call(STUB); return { a: r.a, carry: (r.f & 1) === 1 }; };
  const first = src();
  if (first.carry || k.byte('MGR_FLOOR') !== 1 || k.byte('SRC_NBLK') !== 1) bad.push(`the first source claim: carry ${first.carry}, floor ${k.byte('MGR_FLOOR')}, blocks ${k.byte('SRC_NBLK')}`);
  const held = k.byte('MGR_FREE_CNT');   // the claimed block is on no chain yet, so the rebuild is not asked while it is held
  if (k.data(held - 1).carry) bad.push('data claim down to the share refused');
  refused('data claim into the editor\'s share', () => k.data(1));
  refused('compile claim into the editor\'s share', () => k.csp(1));
  if (k.byte('MGR_FREE_CNT') !== 1) bad.push(`${k.byte('MGR_FREE_CNT')} free at the share, want 1`);
  const last = src(); if (last.carry || k.byte('MGR_FREE_CNT') !== 0) bad.push(`the source claim of the last bank: carry ${last.carry}, free ${k.byte('MGR_FREE_CNT')}`);
  { const before = k.snap(), r = src(); if (!r.carry) bad.push('a source claim with no bank free was granted'); if (k.snap() !== before) bad.push('the refused source claim changed the state'); }
  { const before = k.snap(); k.release(0); if (k.snap() !== before) bad.push('releasing holder 0 changed the state'); }
  const rel = (b) => { const at = S('MGR_E_RELEASE_ONE'), far = S('FARCALL'), STUB = 0xF940; poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]); k.K.call(STUB, { a: b }); };
  rel(last.a); rel(first.a); k.release(S('MGR_H_DATA'));
  if (k.byte('MGR_FLOOR') !== 0 || k.byte('SRC_NBLK') !== 0 || k.byte('MGR_FREE_CNT') !== count0) bad.push(`after the releases: floor ${k.byte('MGR_FLOOR')}, blocks ${k.byte('SRC_NBLK')}, free ${k.byte('MGR_FREE_CNT')}`);
  check('released');
  const before = k.snap(); k.release(S('MGR_H_DATA')); k.release(S('MGR_H_CSP')); k.release(0); k.release(9);
  if (k.snap() !== before) bad.push('releasing nothing (or an unknown holder) changed the state');
  // the two ends meet: they draw on one pool
  ok('data 20', () => k.data(20)); ok('compile rest', () => k.csp(all - 20));
  refused('data when the ends have met', () => k.data(1));
  refused('compile when the ends have met', () => k.csp(1));
  const d = k.byte('MGR_DATA_N'), c = k.byte('MGR_CSP_N');
  if (d !== 20 || c !== all - 20) bad.push(`ends: ${d} data, ${c} compile`);
  if (k.byte('RAM_MAP', 0) === 0xFF || k.byte('RAM_MAP', 19) === 0xFF || k.byte('RAM_MAP', 255) === 0xFF || k.byte('RAM_MAP', 256 - c) === 0xFF || k.byte('RAM_MAP', 20) !== 0xFF) bad.push('the map ends are not index 0 upward and 255 downward');
  k.release(S('MGR_H_DATA')); check('data end released, compile end kept'); k.release(S('MGR_H_CSP')); check('compile end released');
  // zeroed cells (H1): nothing held, nothing free: releases free nothing (bank 0 is a real bank), claims are refused
  const save = Array.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE')));
  poke(m, S('RAM_MGR'), new Array(S('RAM_MGR_SIZE')).fill(0));
  for (const h of [0, S('MGR_H_DATA'), S('MGR_H_CSP')]) k.release(h);
  if (peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE')).some((v) => v !== 0)) bad.push('zeroed cells: a release changed them');
  if (k.free() !== 0) bad.push(`zeroed cells: MGR_FREE ${k.free()}`);
  for (const [name, fn] of [['data', () => k.data(1)], ['compile', () => k.csp(1)]]) if (!fn().carry) bad.push(`zeroed cells: ${name} claim not refused`);
  poke(m, S('RAM_MGR'), save); check('restored');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `512K: ${count0} free banks, floor 0, all claimable; N = 0,1,2,4,5: data claims stop with nothing changed, all released and claimed again; the editor's share: floor 1, data and compile stop at 1 free, a source claim takes it, the next refused; the two map ends exhaust one pool; zeroed cells release and claim nothing; the owners' lists give the live bitmap after every step` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p51-exhaust');
