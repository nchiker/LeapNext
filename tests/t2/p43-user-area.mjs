// P4.3 t2:p43-user-area (docs/parts/P4.3.md 8.1; changed by P4.5, PLAN 1.7): the documented machine-code area (30720 = $7800) is stock RAM, hidden under the windows. The corpus cases that POKE/PEEK/USR there
// (manual:kw.usr.1, kw.usr.2, kw.poke.1, kw.peek.1; corpus:fn.usr, fn.poke.trunc, fn.peek, addr.usr_unsigned, addr.promoted_poke) run and equal the oracle (compare, no excusing entry). And: POKE 30720 and POKE 16384
// land in stock RAM and not in the window banks the CPU sees between statements (P4.3's interim hazard, a screen-range POKE into the Array Store, is gone).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { textKit, typeKeys, runUntil, peek, stockPeek } from '../../tools/machine.mjs';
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
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  ['NEW', 'POKE 30720,77', 'POKE 16384,88', 'INPUT a$', 'RUN'].forEach(type);
  if (stockPeek(m, 0x7800, 1)[0] !== 77 || stockPeek(m, 0x4000, 1)[0] !== 88) bad.push(`stock RAM holds ${stockPeek(m, 0x7800, 1)[0]} at $7800 and ${stockPeek(m, 0x4000, 1)[0]} at $4000, not the poked 77 and 88`);
  if (peek(m, 0x7800, 1)[0] !== 0 || peek(m, 0x4000, 1)[0] === 88) bad.push(`a POKE reached a window bank: the view of $7800 is ${peek(m, 0x7800, 1)[0]}, of $4000 ${peek(m, 0x4000, 1)[0]}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${ids.length} POKE/PEEK/USR cases equal the oracle with the windows in place; POKE 30720 and 16384 land in stock RAM, the window banks under them untouched` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-user-area');
