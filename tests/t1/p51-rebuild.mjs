// P5.1 t1:p51-rebuild: the bitmap rebuilt from the owners' lists (the shim's copy bank, the window cells, the statement cells, the two map ends) equals the live one after every operation of a mixed sequence (seeded), on a 512K and a
// 1,792K machine; the free count cell equals the bitmap's count; an unused entry holding 0 (a real bank) is a fault. Controls: a flipped bit, a wrong count and a 0 in an unused map and statement entry are each found.
import { pathToFileURL } from 'node:url';
import { poke, peek, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  for (const memory of ['plus-512k', 'plus-1792k']) {
    const k = mgrKit(ctx.machine('full', { images: 'build', memory }), ctx.syms('build-exrom', 'build-home')), { m, S } = k;
    let seed = 51, ops = 0, refusals = 0;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF; return (seed >> 16) % n; };
    for (let i = 0; i < 120 && bad.length === 0; i++) {
      const kind = rnd(5), big = rnd(4) === 0 ? 120 : 9;
      let r = { carry: false }, what;
      if (kind === 0) { const b = rnd(6); what = `statement ${b}`; r = k.stmt(b); }
      else if (kind === 1) { const b = rnd(big); what = `data ${b}`; r = k.data(b); }
      else if (kind === 2) { const b = rnd(big); what = `compile ${b}`; r = k.csp(b); }
      else if (kind === 3) { what = 'release statement'; k.release(S('MGR_H_STMT')); }
      else { const h = rnd(2) ? 'MGR_H_DATA' : 'MGR_H_CSP'; if (rnd(3)) continue; what = `release ${h}`; k.release(S(h)); }
      ops++; if (r.carry) refusals++;
      for (const w of k.rebuild().slice(0, 2)) bad.push(`${memory} op ${i} (${what}): ${w}`);
    }
    for (const h of ['MGR_H_STMT', 'MGR_H_DATA', 'MGR_H_CSP']) k.release(S(h));
    for (const w of k.rebuild().slice(0, 2)) bad.push(`${memory} end: ${w}`);
    // controls
    const control = (tag, at, value) => { const old = peek(m, at)[0]; poke(m, at, [value]); if (k.rebuild().length === 0) bad.push(`${memory} control (${tag}) was not found`); poke(m, at, [old]); };
    control('a flipped bitmap bit', S('MGR_BITMAP'), peek(m, S('MGR_BITMAP'))[0] ^ 1);
    control('a wrong free count', S('MGR_FREE_CNT'), k.byte('MGR_FREE_CNT') - 1);
    control('a 0 in an unused map entry', S('RAM_MAP') + 100, 0);
    control('a 0 in an unused statement entry', S('MGR_STMT') + 3, 0);
    for (const w of k.rebuild()) bad.push(`${memory} after the controls: ${w}`);
    notes.push(`${memory}: ${ops} operations (${refusals} refused), the rebuild equals the live bitmap after each; four controls found`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p51-rebuild');
