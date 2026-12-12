// P4.3 t2:p43-user-area (docs/parts/P4.3.md 8.1, R9, plan review L4): until P4.5 the documented machine-code area (30720 = $7800) is pool free space in window bank F-7, not hidden stock RAM. The corpus cases that POKE/PEEK/USR there
// (manual:kw.usr.1, kw.usr.2, kw.poke.1, kw.peek.1; corpus:fn.usr, fn.poke.trunc, fn.peek, addr.usr_unsigned, addr.promoted_poke) run with the windows in place and equal the oracle (compare, no excusing entry). And: POKE 30720
// lands in the pool bank as the CPU sees it (poke/peek route through the view) and NOT in the stock RAM under it (m.memory.ram[$7800] stays 0), $7800 lies inside [PROG_AREA_START, V2_SOURCE_END), and a POKE at 16384 lands in segment 2
// (the interim hazard of plan review L4: a screen-range POKE corrupts the Array Store area until P4.5).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { textKit, typeKeys, runUntil, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), ids = ['manual:kw.usr.1', 'manual:kw.usr.2', 'manual:kw.poke.1', 'manual:kw.peek.1', 'corpus:fn.usr', 'corpus:fn.poke.trunc', 'corpus:fn.peek', 'corpus:addr.usr_unsigned', 'corpus:addr.promoted_poke'];
  for (const id of ids) {
    const [set, ...r] = id.split(':'), cid = r.join(':');
    let kase, base;
    try { kase = ctx.case(set, cid); base = ctx.baseline('t3r', id); } catch { bad.push(`${id}: not in the baseline`); continue; }
    const got = runCase(env, { ...kase, packages: [] }, 'run').t3r, res = compare('t3r', kase, base, got, `t3r:${id}`, ctx.expected(`t3r:${id}`));
    if (!res.pass) bad.push(`${id}: ${describe(res.diffs)}`);
  }
  if (!(0x7800 >= S('PROG_AREA_START') && 0x7FFF < S('V2_SOURCE_END'))) bad.push('$7800-$7FFF is not inside the pool');
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  ['NEW', 'POKE 30720,77', 'POKE 16384,88', 'INPUT a$', 'RUN'].forEach(type);
  if (peek(m, 0x7800, 1)[0] !== 77) bad.push(`the CPU's view of $7800 is ${peek(m, 0x7800, 1)[0]}, not the poked 77`);
  if (peek(m, 0x4000, 1)[0] !== 88) bad.push(`the CPU's view of $4000 (segment 2) is ${peek(m, 0x4000, 1)[0]}, not the poked 88`);
  if (m.memory.ram[0x7800] !== 0 || m.memory.ram[0x4000] !== 0) bad.push('a POKE reached the stock RAM under the windows');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${ids.length} POKE/PEEK/USR cases equal the oracle with the windows in place; POKE 30720 lands in the pool bank (stock RAM under it untouched); POKE 16384 lands in segment 2 (interim hazard, until P4.5)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-user-area');
