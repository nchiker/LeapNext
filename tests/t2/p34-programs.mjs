// P3.4 t2:p34-programs: the pixel family on the chip against Leap's own screens. 27 edge programs (corners, off-screen, negative and fractional values, zero-length lines, OVER, INVERSE, BRIGHT/FLASH, lines across cells of
// other colours, text plus graphics, the ghost path of P3.1 and its LINE variant) and 120 fixed-seed random programs (the corrected generator of the plan review, H2) run on LeapNext through the T3r procedure and are
// compared field by field (rows, attrs, pixels, purity against 0, status, ce, ve, msg, line) with the record that tools/oracle-p34.mjs made from Leap's release ROM on the plain machine (out/baseline/p34.json, p34.lock.json).
// The unit never runs Leap. Every program must compile (ce 0, on both): `PRINT AT r,c;` is a syntax error in Leap V2 (plan review H2), and a blank-versus-blank comparison would prove nothing, so it also counts the
// programs that drew a pixel. The programs keep INK different from PAPER at every plot (class I: t2:p34-clash). Acceptance of PLAN 5.1: pixel-exact against the oracle's screens.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { programs } from '../lib/p34-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], rec = JSON.parse(Buffer.from(ctx.file('out/baseline/p34.json')).toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p34.lock.json')).toString('utf8'));
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  if (sha(Buffer.from(ctx.file('out/baseline/p34.json'))) !== lock.sha256) bad.push('out/baseline/p34.json does not match p34.lock.json');
  if (sha(Buffer.from(ctx.file('tests/lib/p34-cases.mjs'))) !== rec.cases_sha256) bad.push('tests/lib/p34-cases.mjs changed since the oracle was recorded: node tools/oracle-p34.mjs --rebuild --reason "..." --relock');
  const env = ctxEnv(ctx);
  let n = 0, drew = 0, ce = 0, rowsText = 0;
  for (const k of programs().filter((p) => !p.id.startsWith('c'))) {
    const want = rec.programs[k.id];
    if (!want) { bad.push(`${k.id}: not recorded`); continue; }
    const got = runCase(env, k, 'run').t3r;
    n++;
    if (got.ce !== 0 || want.ce !== 0) { ce++; bad.push(`${k.id}: compile error ${got.ce} (oracle ${want.ce}): the program is not valid Leap V2`); continue; }
    if (k.lines.some((l) => /PLOT|LINE/.test(l))) drew++;
    if (want.rows.some((r) => r.trim() !== '')) rowsText++;
    const res = compare('t3r', k, want, got, `t3r:p34:${k.id}`, []);
    if (!res.pass) bad.push(`${k.id} [${k.lines.join(' : ').slice(0, 120)}]: ${describe(res.diffs)}`);
  }
  if (n !== 147) bad.push(`${n} programs ran, want 147`);
  if (drew < 130) bad.push(`only ${drew} programs contain PLOT or LINE`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 3).join(' | ') : `${n} programs (27 edge, 120 fixed-seed random; ${drew} with PLOT or LINE, ${rowsText} with a non-blank screen) all compile and equal Leap's recorded screens in every T3r field (purity 0); 0 differences` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-programs');
