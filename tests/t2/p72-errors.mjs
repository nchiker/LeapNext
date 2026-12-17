// P7.2 t2:p72-errors: every range is run error 14 before any chip write; the old cell-sprite forms and a missing comma stop at compile time; LIST shows the words.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, shape } from '../lib/p71.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { editorText } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  for (const s of ['SPRITE 64, 0, 0, 0', 'SPRITE 0 - 1, 0, 0, 0', 'SPRITE 0, 0, 0, 256', 'SPRITE 0, 0, 0, 0 - 1', 'SPRITE 0, 0, 0, 0, 4', 'MOVE 64, 1, 1', 'SHOW 64', 'HIDE 0 - 1', 'GRAB 256, 0, 0', 'a = TOUCH(64)', 'a = TOUCH(0 - 1)', 'a = HIT(64, 0)', 'a = HIT(0, 64)', 'a = HIT(256, 0)']) {
    const k = kit(ctx); k.program([s]); k.go(); k.wait();
    const r = k.v.sprite(0);
    if (k.cell('VM_ERROR_CODE')[0] !== 14 || r.some((b) => b) || (k.reg(0x64) & 7) || shape(k, 0).some((b) => b)) bad.push(`${s}: error ${k.cell('VM_ERROR_CODE')[0]}`);
  }
  const env = ctxEnv(ctx);
  for (const [line, ce] of [['GRAB 1, 2, 3, 4, 5', 64], ['SHOW 0, 1, 1', 64], ['SPRITE 1, 2, 3', 28], ['MOVE 1, 2', 28], ['GRAB 1, 2', 28], ['HIDE', 2]]) {
    const got = runCase(env, { id: 'p72', set: 'p72', lines: [line], keys: [], maxi: 60_000_000, packages: [], post_lost: false, tags: [] }, 'compile').t3c.ce;
    if (ce === 2 ? got === 0 : got !== ce) bad.push(`${line}: compile error ${got}, want ${ce}`);
  }
  const lines = ['SPRITE 1, 2, 3, 4, 1', 'MOVE 1, 2, 3', 'SHOW 1 : HIDE 1', 'GRAB 1, 0, 0', 'PRINT TOUCH(1) + HIT(1, 2)'];
  const k = kit(ctx); k.program(lines); k.type('LIST');
  const got = editorText(k.m).slice(0, lines.length).map((r) => r.trim().toUpperCase());
  if (got.join('|') !== lines.join('|')) bad.push(`LIST shows ${got.join(' / ')}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'run error 14 on every range with nothing written; compile errors 64 and 28; LIST' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-errors');
