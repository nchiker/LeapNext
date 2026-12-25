// P6.1 t2:p61-200k (docs/parts/P6.1.md section 7; PLAN 1.2 "200K of source"): a program of more than 200,000 B of source (790 lines of 255 characters, then a few real statements) in the chain on the 512K machine:
// it takes at most 51 blocks, RUN compiles it all (the chunk reader crosses every block edge: the program prints the values it computes in its last lines), LIST of the last lines shows them, FREE() falls by the blocks held,
// and NEW gives every block back.
import { pathToFileURL } from 'node:url';
import { fileKit, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const b = (n) => peek(m, S(n))[0];
  const free0 = b('MGR_FREE_CNT');
  const lines = Array.from({ length: 790 }, (_, i) => ('REM ' + String(i).padStart(4, '0')).padEnd(255, 'x'));
  lines.push('a = 40', 'b = a + 2', 'PRINT "answer "; b', 'PRINT 790 + a');
  F.setProgram(lines);
  const c = ss.chain(m, S), bytes = c.headers.reduce((t, h) => t + h.used, 0);
  if (bytes < 200_000) bad.push(`only ${bytes} B of source`);
  if (c.n > 51) bad.push(`${c.n} blocks for ${bytes} B (the bound is 51)`);
  if (b('MGR_FREE_CNT') !== free0 - c.n) bad.push(`free count ${b('MGR_FREE_CNT')}, want ${free0 - c.n}`);
  F.type('RUN');
  const rows = F.rows().map((r) => r.trim()).filter(Boolean);
  if (!rows.includes('answer 42') || !rows.includes('830')) bad.push(`RUN: ${JSON.stringify(rows.slice(0, 4))}`);
  if (peek(m, S('COMPILE_ERROR_CODE'))[0] !== 0) bad.push(`compile error ${peek(m, S('COMPILE_ERROR_CODE'))[0]}`);
  F.dismiss();
  notes.push(`${bytes} B in ${c.n} blocks; RUN reads every block and prints its last lines`);
  F.type('NEW');
  if (b('SRC_NBLK') !== 0 || b('MGR_FREE_CNT') !== free0 || b('MGR_FLOOR') !== 0) bad.push(`NEW: ${b('SRC_NBLK')} blocks, free ${b('MGR_FREE_CNT')}, floor ${b('MGR_FLOOR')}`);
  notes.push('NEW gives every block back');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-200k');
