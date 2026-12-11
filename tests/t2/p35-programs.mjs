// P3.5 t2:p35-programs: the graphics statements (CIRCLE FILL BLOCK FRAME INVERT CPLOT) built in, against Leap's own screens. 74 edge programs (corners, order, off-screen, negative and fractional values, the low-byte rules of
// CIRCLE/CPLOT/FILL, one-pixel and one-line boxes, OVER, INVERSE, BRIGHT/FLASH, text plus graphics, fills of shapes, nested shapes and screens, combs and spirals that overflow Leap's seed stack, dotted screens, and eight error
// programs) and 100 fixed-seed random programs run on LeapNext (no packages: the words are built in) through the T3r procedure and are compared field by field (rows, attrs, pixels, purity against 0, status, ce, ve, msg, line)
// with the record tools/oracle-p35.mjs made from Leap's release ROM (shapes and graphics packages installed) on the plain machine (out/baseline/p35.json, p35.lock.json). The unit never runs Leap. Programs that draw a
// pixel are counted, so a blank-versus-blank comparison cannot pass. Acceptance of PLAN 5.1: pixel-exact against the oracle's screens. COPY is new in LeapNext: no Leap oracle (t2:p35-copy).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { programs } from '../lib/p35-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], rec = JSON.parse(Buffer.from(ctx.file('out/baseline/p35.json')).toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p35.lock.json')).toString('utf8'));
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  if (sha(Buffer.from(ctx.file('out/baseline/p35.json'))) !== lock.sha256) bad.push('out/baseline/p35.json does not match p35.lock.json');
  if (sha(Buffer.from(ctx.file('tests/lib/p35-cases.mjs'))) !== rec.cases_sha256) bad.push('tests/lib/p35-cases.mjs changed since the oracle was recorded: node tools/oracle-p35.mjs --rebuild --reason "..." --relock');
  const env = ctxEnv(ctx);
  let n = 0, drew = 0, errs = 0, ok = 0;
  for (const k of programs()) {
    const want = rec.programs[k.id];
    if (!want) { bad.push(`${k.id}: not recorded`); continue; }
    const got = runCase(env, { ...k, packages: [] }, 'run').t3r;
    n++;
    if (want.ce !== 0 || want.status !== 'OK') errs++; else ok++;
    if (want.rows.some((r) => r.trim() !== '') || k.lines.some((l) => /BLOCK|FRAME|INVERT|CPLOT|CIRCLE|FILL|PLOT|LINE/.test(l))) drew++;
    const res = compare('t3r', k, want, got, `t3r:p35:${k.id}`, []);
    if (!res.pass) bad.push(`${k.id} [${k.lines.join(' : ').slice(0, 120)}]: ${describe(res.diffs)}`);
  }
  if (n !== 174) bad.push(`${n} programs ran, want 174`);
  if (errs < 6) bad.push(`only ${errs} error programs recorded`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 3).join(' | ') : `${n} programs (${errs} error programs and ${ok} that run clean on Leap; ${drew} draw) equal Leap's recorded screens in every T3r field (purity 0); 0 differences` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-programs');
