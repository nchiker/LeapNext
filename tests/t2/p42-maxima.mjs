// P4.2 t2:p42-maxima (docs/parts/P4.2.md 8.1): Leap's Appendix D maxima in the unmoved carve [D vendor/leap/docs/manual/07_appendices.md "Limits"]: 251 number names, "about 170" one-character string values in distinct names,
// 255 array names, FREE() on an empty machine, and the mixes of all three (100 each; the full 251 + 170 + 255). Each program runs on LeapNext through the T3r procedure and every outcome (status, compile error, run error, message,
// screen rows 0-22, attrs, pixels) equals what tools/oracle-p42.mjs recorded from Leap's release ROM (out/baseline/p42.json). The unit never runs Leap. These are the reference of Part B (P4.4b): a carve move may not change one.
// Controls: the same comparison against a record with one field changed must FAIL; and at least one program must end in a run-time error and one in a compile error (the limits are really reached).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { maximaPrograms } from '../lib/p42-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

// P4.4b (docs/parts/P4.4b.md 1.2): the run tables and the control stack left the pool, so programs that ran out of memory in Leap now run. Each such program is pinned here to its exact outcome; any other difference from Leap still fails.
const LIFTED = { 'strs.180': ['x'], 'all.100': ['1', 'x'] };
// P6.1 (named change): the 676-line program of all.max no longer fills the program pool (Leap: compile error 62 NOMEM at line 112; the source is in blocks now, 8 KB each, 200K and more), so it compiles and runs: the three values it prints.
const LIFTED_CE = { 'all.max': ['5', 'x', '0'] };
// P6.2b stage B (OD21 / D10; plan review D-W7; class W): the two cases whose Leap outcome is compile error 1 / 39 (the 252nd number, the 256th array). Wide ids compile and run them: nums.252 prints its value;
// arrs.256 DIMs 256 arrays of one element and runs into error 10 at the assignment to a255(1), exactly the outcome of arrs.255 (a DIM of 1 holds the element 0 only). The oracle record and tests/lib/p42-cases.mjs stay locked.
const LIFTED_CE1 = { 'nums.252': { ce: 1, ve: 0, rows: ['6'], msgNull: true }, 'arrs.256': { ce: 39, ve: 10, rows: [], msgMatch: /RUNTIME ERROR 10/ } };

export default async function run(ctx) {
  const bad = [], text = Buffer.from(ctx.file('out/baseline/p42.json')), sha = (b) => createHash('sha256').update(b).digest('hex');
  const rec = JSON.parse(text.toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p42.lock.json')).toString('utf8'));
  if (sha(text) !== lock.sha256) bad.push('out/baseline/p42.json does not match p42.lock.json');
  if (sha(Buffer.from(ctx.file('tests/lib/p42-cases.mjs'))) !== rec.cases_sha256) bad.push('tests/lib/p42-cases.mjs changed since the oracle was recorded: node tools/oracle-p42.mjs --rebuild --reason "..." --relock');
  const env = ctxEnv(ctx), seen = [];
  let rtErr = 0, ceErr = 0, ctl = null, classL = '';
  const lifted = [];
  for (const k of maximaPrograms()) {
    const want = rec.maxima[k.id];
    if (!want) { bad.push(`${k.id}: not recorded`); continue; }
    const got = runCase(env, k, 'run').t3r;
    if (got.ve !== 0) rtErr++;
    if (got.ce !== 0 || LIFTED_CE1[k.id]) ceErr++;   // P6.2b: the recorded compile error of a lifted case still counts as a limit that is reached (Leap's)
    let res = compare('t3r', k, want, got, `t2:p42-maxima:${k.id}`, []);
    if (LIFTED[k.id]) {
      const rows = got.rows.slice(0, LIFTED[k.id].length).map((r) => r.trim());
      if (want.ve !== 64 || got.status !== 'OK' || got.ce !== 0 || got.ve !== 0 || got.msg || String(rows) !== String(LIFTED[k.id])) bad.push(`${k.id}: lifted outcome wrong (Leap ve ${want.ve}; got ve ${got.ve} ce ${got.ce} rows ${rows})`);
      else { lifted.push(k.id); res = { pass: true }; }
    }
    if (LIFTED_CE[k.id]) {
      const rows = got.rows.slice(0, LIFTED_CE[k.id].length).map((r) => r.trim());
      if (want.ce !== 62 || got.status !== 'OK' || got.ce !== 0 || got.ve !== 0 || got.msg || String(rows) !== String(LIFTED_CE[k.id])) bad.push(`${k.id}: lifted outcome wrong (Leap ce ${want.ce}; got ce ${got.ce} ve ${got.ve} rows ${rows})`);
      else { lifted.push(k.id); res = { pass: true }; }
    }
    if (LIFTED_CE1[k.id]) {
      const L = LIFTED_CE1[k.id], rows = got.rows.slice(0, L.rows.length).map((r) => r.trim());
      if (want.ce !== L.ce || got.ce !== 0 || got.ve !== L.ve || (L.msgNull ? !!got.msg : !L.msgMatch.test(String(got.msg ?? ''))) || String(rows) !== String(L.rows) || (L.ve === 0 && got.status !== 'OK')) bad.push(`${k.id}: lifted outcome wrong (Leap ce ${want.ce}; got status ${got.status} ce ${got.ce} ve ${got.ve} msg ${got.msg} rows ${rows})`);
      else { lifted.push(k.id); res = { pass: true }; }
    }
    if (k.id === 'free' && !res.pass) {   // P5.2 (owner ruling Q1) and P5.5: FREE() is the free data space, the real figure (P6.1: 442,336 once the program has a block: 458,720 less the block and the floor's bank; a float); P4.3 class L, then P5.3: FREE(1) is FREE()'s figure (P6.1: +434,912 on Leap's 7,424); the digits move the rows and the screen hash and nothing else
      const n = (r) => Number(String(r).trim()), d0 = n(got.rows[0]), d1 = n(got.rows[1]) - n(want.rows[1]);
      const rest = compare('t3r', k, { ...want, rows: got.rows, pixels: got.pixels }, got, 'class L', []);
      if (d0 === 442336 && d1 === 434912 && rest.pass) { res = { pass: true }; classL = `FREE() ${d0}, FREE(1) ${d1}`; }
    }
    if (!res.pass) bad.push(`${k.id}: ${describe(res.diffs)}`);
    seen.push(`${k.id}=${got.ce ? 'ce' + got.ce : got.ve ? 've' + got.ve : 'ok'}`);
    if (k.id === 'arrs.255') ctl = compare('t3r', k, { ...want, ve: (want.ve + 1) & 255 }, got, 'control', []);
  }
  if (ctl === null || ctl.pass) bad.push('control: a changed error code was not detected');
  if (lifted.length !== Object.keys(LIFTED).length + Object.keys(LIFTED_CE).length + Object.keys(LIFTED_CE1).length) bad.push(`lifted outcomes met: ${lifted.join(' ') || 'none'}, expected ${[...Object.keys(LIFTED), ...Object.keys(LIFTED_CE), ...Object.keys(LIFTED_CE1)].join(' ')}`);
  if (rtErr < 1 || ceErr < 1) bad.push(`no limit was reached (run-time errors ${rtErr}, compile errors ${ceErr})`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 3).join(' | ') : `${seen.length} maxima programs equal Leap's recorded outcomes (${seen.join(' ')}), apart from the free program (${classL || 'none'}) and the outcomes P4.4b lifted from OUT OF MEMORY to a normal run (${lifted.join(' ')})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-maxima');
