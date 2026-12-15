// P5.5 t2:p55-banks (docs/parts/P5.5.md 4): BANKS() is the number of 8K banks fitted: 64 on the 512K machine, 224 on the 1,792K machine, an integer, and it tracks WIN_FIT.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home');
  const out = [];
  for (const [memory, want] of [['plus-512k', 64], ['plus-1792k', 224]]) {
    const m = ctx.machine('full', { images: 'build', memory }), F = fileKit(m, SY);
    F.boot(); F.setProgram(['PRINT BANKS()', 'x = BANKS()', 'PRINT x + 1', 'PRINT BANKS() = 8 * 8']); F.type('RUN');
    const rows = F.rows().map((r) => r.trim()).filter(Boolean).join(' | ');
    if (rows !== `${want} | ${want + 1} | ${want === 64 ? 1 : 0}`) bad.push(`${memory}: "${rows}", want "${want} | ${want + 1} | ${want === 64 ? 1 : 0}"`);
    if (peek(m, SY.get('WIN_FIT'))[0] !== want) bad.push(`${memory}: WIN_FIT ${peek(m, SY.get('WIN_FIT'))[0]}`);
    out.push(`${memory} ${want}`);
  }
  {   // it reads WIN_FIT: change the cell, the figure follows
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
    F.boot(); poke(m, SY.get('WIN_FIT'), [40]); F.setProgram(['PRINT BANKS()']); F.type('RUN');
    const r2 = F.rows().map((r) => r.trim()).filter(Boolean).join(' ');
    if (r2 !== '40') bad.push(`BANKS() does not track WIN_FIT: "${r2}"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `BANKS() is an integer, ${out.join(', ')}, and tracks WIN_FIT` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-banks');
