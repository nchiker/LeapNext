// P4.5 t2:p45-out-guard (PLAN 1.7, Q4): OUT to a port whose low byte is $27 or $2F (39, 47, 65319, 65327) is error 15, in a program that was just compiled and typed after LIST; the machine goes on. OUT 254, 245, 246 as before.
import { pathToFileURL } from 'node:url';
import { typeKeys, fileKit, peek, windowsBack } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym; F.boot();
  const err = () => peek(m, F.ERRC, 1)[0];
  const runOne = (port, want) => {
    for (const [tag, lines] of [['RUN', ['NEW', `OUT ${port},1`, 'RUN']], ['after LIST', ['LIST']]]) {
      if (tag === 'after LIST') { F.type('LIST'); F.dismiss(); F.type(`:OUT ${port},0`); } else lines.forEach(F.type);
      if (err() !== want) bad.push(`OUT ${port} (${tag}): error ${err()}, wanted ${want} (${F.rows().filter(Boolean).slice(-2).join('|')})`);
      F.dismiss();
      if (tag === 'RUN') typeKeys(m, SY, [SY.get('KEY_PAGE_DOWN')]);   // P4.8: from the failing line back to the new line
      const w = windowsBack(m, S); if (w) bad.push(`OUT ${port} (${tag}): ${w}`);
    }
  };
  for (const port of [39, 47, 65319, 65327]) runOne(port, 15);
  for (const port of [254, 245, 246]) runOne(port, 0);
  F.type('NEW'); F.type('PRINT 6*7'); F.type('PAUSE 0'); F.type('RUN'); if (!F.rows().includes('42')) bad.push('the machine did not go on');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'OUT 39, 47, 65319, 65327: error 15 from a RUN and typed after LIST; OUT 254, 245, 246: no error; the machine goes on' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p45-out-guard');
