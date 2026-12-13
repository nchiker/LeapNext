// P5.1 t1:p51-exhaust (TEST_PLAN P5: exhaustion without a small machine; PLAN 3.3): on a 512K machine, data claims leave N free banks above the floor (N = 0, 1, 2, 4, 5); a data claim of N+1 is refused with nothing changed,
// a claim of N works, a statement claim of 4 still works (it may use the floor), everything released, then claimed again. Also: the refusals of MGR_CLAIM_STMT (0, 5, a second claim), the two ends of the map drawing on the one
// pool until neither gets another bank, and zeroed cells (a count of 0 holds nothing: releases free nothing, claims are refused). The rebuild from the owners' lists holds after every step.
import { pathToFileURL } from 'node:url';
import { poke, peek, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], k = mgrKit(ctx.machine('full', { images: 'build' }), ctx.syms('build-exrom', 'build-home')), { m, S } = k;
  const check = (tag) => { for (const w of k.rebuild().slice(0, 2)) bad.push(`${tag}: ${w}`); };
  const refused = (tag, fn) => { const before = k.snap(), r = fn(); if (!r.carry) bad.push(`${tag}: not refused`); if (k.snap() !== before) bad.push(`${tag}: a refused claim changed the manager's state`); };
  const ok = (tag, fn) => { const r = fn(); if (r.carry) bad.push(`${tag}: refused`); check(tag); };
  const all = k.free(), floor = k.byte('MGR_FLOOR'), count0 = k.byte('MGR_FREE_CNT');
  if (floor !== 4) bad.push(`floor ${floor}, want 4`);
  if (all !== count0 - floor) bad.push(`MGR_FREE ${all}, count ${count0}`);
  check('boot');
  for (const n of [0, 1, 2, 4, 5]) {
    const tag = `N=${n}`;
    ok(`${tag}: take all but N`, () => k.data(all - n));
    if (k.free() !== n) bad.push(`${tag}: MGR_FREE ${k.free()}`);
    refused(`${tag}: data claim of N+1`, () => k.data(n + 1));
    refused(`${tag}: compile claim of N+1`, () => k.csp(n + 1));
    ok(`${tag}: data claim of N`, () => k.data(n));
    if (k.free() !== 0) bad.push(`${tag}: MGR_FREE ${k.free()} after taking N`);
    refused(`${tag}: data claim of 1 into the floor`, () => k.data(1));
    ok(`${tag}: statement claim of 4 from the floor`, () => k.stmt(4));
    if (k.byte('MGR_STMT_N') !== 4) bad.push(`${tag}: statement count ${k.byte('MGR_STMT_N')}`);
    k.release(S('MGR_H_STMT')); check(`${tag}: statement released`);
    k.release(S('MGR_H_DATA')); check(`${tag}: data released`);
    if (k.byte('MGR_FREE_CNT') !== count0) bad.push(`${tag}: count ${k.byte('MGR_FREE_CNT')} after the releases, want ${count0}`);
    ok(`${tag}: claim again`, () => k.data(all)); k.release(S('MGR_H_DATA')); check(`${tag}: released again`);
  }
  // the statement claim's refusals
  refused('statement claim of 0', () => k.stmt(0));
  refused('statement claim of 5', () => k.stmt(5));
  ok('statement claim of 2', () => k.stmt(2));
  refused('a second statement claim', () => k.stmt(1));
  k.release(S('MGR_H_STMT')); check('statement released');
  const before = k.snap(); k.release(S('MGR_H_STMT')); k.release(S('MGR_H_DATA')); k.release(S('MGR_H_CSP')); k.release(9);
  if (k.snap() !== before) bad.push('releasing nothing (or an unknown holder) changed the state');
  // too few for the statement claim even with the floor: 3 free in all
  ok('take all above the floor', () => k.data(all));
  ok('statement claim of 1', () => k.stmt(1));
  refused('statement claim while one is held', () => k.stmt(4));
  k.release(S('MGR_H_STMT'));
  poke(m, S('MGR_FLOOR'), [0]); ok('floor 0 (planted): one data bank out of the floor', () => k.data(1)); poke(m, S('MGR_FLOOR'), [4]);
  refused('statement claim of 4 with 3 free', () => k.stmt(4));
  ok('statement claim of 3 with 3 free', () => k.stmt(3));
  k.release(S('MGR_H_STMT')); k.release(S('MGR_H_DATA')); check('released');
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
  for (const h of ['MGR_H_STMT', 'MGR_H_DATA', 'MGR_H_CSP']) k.release(S(h));
  if (peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE')).some((v) => v !== 0)) bad.push('zeroed cells: a release changed them');
  if (k.free() !== 0) bad.push(`zeroed cells: MGR_FREE ${k.free()}`);
  for (const [name, fn] of [['statement', () => k.stmt(1)], ['data', () => k.data(1)], ['compile', () => k.csp(1)]]) if (!fn().carry) bad.push(`zeroed cells: ${name} claim not refused`);
  poke(m, S('RAM_MGR'), save); check('restored');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `512K: ${count0} free banks, floor 4, ${all} above it; N = 0,1,2,4,5: data claims stop at the floor with nothing changed, a statement claim of 4 uses it, all released and claimed again; statement refusals; the two map ends exhaust one pool; zeroed cells release and claim nothing; the owners' lists give the live bitmap after every step` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p51-exhaust');
