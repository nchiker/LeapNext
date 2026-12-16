// P0.3: `node tests/run.mjs --selftest`. Proves the skip rule both ways (steps 1-10 of the P0.3 note, plus the review fixes).
// Everything happens under out/tests/selftest/ (its own state, images, baseline, expected_diffs.json and a COPY of tests/lib for the harness
// hash); the real state and the real tests/lib are untouched. Every step that cannot run FAILS: nothing passes by being skipped.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { abs, LN } from './inputs.mjs';
import { makeCtx, ctxProblems } from './ctx.mjs';
import { invariantFaults } from './footprint.mjs';
import { starts } from './fence.mjs';
import { processUnit, decide, currentOf, loadState, lintUnit, discover, harnessHash, resetCaches, why, unusedExpected, LINT_EXEMPT, NodeChanged } from './units.mjs';

const W = 'out/tests/selftest';
const MACHINE = pathToFileURL(join(LN, 'tools/machine.mjs')).href;
const results = [];
const check = (step, name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} step ${step}: ${name}${detail ? '  ' + detail : ''}`); return ok; };

const put = (rel, text) => { mkdirSync(abs(join(rel, '..')), { recursive: true }); writeFileSync(abs(rel), text); };
const made = new Map();   // the self-test's own units, for --why
const unitOf = (name, body) => {
  const file = `${W}/units/${name}.mjs`;
  put(file, body);
  const u = { id: `selftest:${name}`, tier: 'selftest', file, caseId: null };
  made.set(u.id, u);
  return u;
};
const whyOf = (files) => { resetCaches(); return why(files, [...made.values()]); };
const copy = (from, to) => { mkdirSync(abs(join(to, '..')), { recursive: true }); copyFileSync(abs(from), abs(to)); };
const flip = (file, at) => { const b = readFileSync(abs(file)); b[at] ^= 0xFF; writeFileSync(abs(file), b); };
// Files change inside this one process, so the caches are cleared before every look.
const verdict = (unit) => { resetCaches(); return decide(loadState(unit.id), currentOf(unit)); };
const proc = async (unit) => { resetCaches(); return processUnit(unit); };
const fpOf = (unit, key) => loadState(unit.id).footprint[key] ?? [];
const inRuns = (runs, i) => runs.some(([s, e]) => i >= s && i < e);
const first = (rs) => rs.find(([s, e]) => e > s);

const seeds = (dir, withBanks) => {
  copy('vendor/hw-core/roms/ts2068-0.rom', `${dir}/home.rom`); copy('vendor/hw-core/roms/ts2068-1.rom', `${dir}/ex.rom`);
  if (withBanks) copy('vendor/hw-core/roms/commands.bin', `${dir}/banks.bin`);
};

// A small routine, run from RAM at $8000 (DI first, so no interrupt). Returns the bytes and the address of its final JR $.
const routine = (bytes) => ({ bytes, end: 0x8000 + bytes.length - 2 });
const outReg = (reg, value) => [0x3E, reg, 0xD3, 0x27, 0x3E, value, 0xD3, 0x2F]; // select register, write it
// The unit builds its machine from an image SET (the machine loads the bytes itself: only the footprint is recorded).
const unitRunning = (name, imgDir, machineOpts, code, frames) => unitOf(name, `
import { runFrames, runUntil, callRoutine, poke } from '${MACHINE}';
export default async function (ctx) {
  const m = ctx.machine('full', { images: 'dir:${imgDir}', ${machineOpts} });
  ${frames ? `runFrames(m, ${frames});` : ''}
  poke(m, 0x8000, ${JSON.stringify(code.bytes)});
  callRoutine(m, 0x8000, { retTo: ${code.end} });
  const r = runUntil(m, [${code.end}], { maxInstr: 20000 });
  return { pass: r.status === 'HIT', detail: r.status + ' in ' + r.instr + ' instructions' };
}
`);

export async function selftest() {
  const saved = { t: process.env.LN_TESTS_ROOT, b: process.env.LN_BASELINE_DIR, e: process.env.LN_EXPECTED_FILE, l: process.env.LN_LIB_DIR };
  if (!abs(W).endsWith(join('out', 'tests', 'selftest'))) throw new Error('selftest path');
  rmSync(abs(W), { recursive: true, force: true });
  // The harness hash is taken over a copy of tests/lib: step 3 plants its file there, never in the real tests/lib.
  mkdirSync(abs(`${W}/lib`), { recursive: true });
  for (const n of readdirSync(abs('tests/lib'))) if (n.endsWith('.mjs')) copy(`tests/lib/${n}`, `${W}/lib/${n}`);
  process.env.LN_TESTS_ROOT = `${W}/run`; process.env.LN_BASELINE_DIR = `${W}/baseline`; process.env.LN_EXPECTED_FILE = `${W}/expected_diffs.json`; process.env.LN_LIB_DIR = `${W}/lib`;
  try {
    // ---- steps 1 and 2: HOME, plain machine, stock ROM, 300 frames ----
    seeds(`${W}/s1`, false);
    const u1 = unitOf('plainstock', `
import { createHash } from 'node:crypto';
import { runFrames } from '${MACHINE}';
export default async function (ctx) {
  const m = ctx.machine('plain', { images: 'dir:${W}/s1' });
  runFrames(m, 300);
  return { pass: true, detail: 'screen ' + createHash('sha256').update(m.memory.ram.subarray(0x4000, 0x5B00)).digest('hex').slice(0, 12) };
}
`);
    let r = await proc(u1);
    const fp1 = r.status === 'PASS' ? fpOf(u1, 'home') : [];
    check(1, 'unit ran and recorded a HOME footprint', r.status === 'PASS' && fp1.length > 0, r.status === 'PASS' ? `${r.fp} B` : r.text);
    check(1, 'no change: SKIP', verdict(u1).run === false, verdict(u1).reason);
    let out = 16383; while (out > 0 && inRuns(fp1, out)) out--;
    flip(`${W}/s1/home.rom`, out);
    let v = verdict(u1);
    check(1, `HOME byte $${out.toString(16)} outside the footprint: SKIP`, v.run === false, v.reason);
    flip(`${W}/s1/home.rom`, out);
    const run = first(fp1.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))), inside = run[0] + ((run[1] - run[0]) >> 1);
    const before = r.detail;
    flip(`${W}/s1/home.rom`, inside);
    v = verdict(u1);
    check(2, `HOME byte $${inside.toString(16)} inside the footprint: RUN`, v.run === true && /^home\+\$[0-9A-F]{4} changed/.test(v.reason), v.reason);
    const r2 = await proc(u1);
    console.log(`  (step 2 record) rerun with the byte flipped: ${r2.status}; ${before} -> ${r2.detail ?? r2.text}`);
    flip(`${W}/s1/home.rom`, inside);
    r = await proc(u1); // state for the flipped-back image

    // ---- step 1b (F1): equal bytes from two files are two keys, and each file is checked ----
    seeds(`${W}/s1a`, false); seeds(`${W}/s1b`, false);
    const u1b = unitOf('twofiles', `
import { runFrames } from '${MACHINE}';
export default async function (ctx) {
  const a = ctx.machine('plain', { images: 'dir:${W}/s1a' }); runFrames(a, 40);
  const b = ctx.machine('plain', { images: 'dir:${W}/s1b' }); runFrames(b, 40);
  return { pass: true, detail: 'two machines, equal bytes, two files' };
}
`);
    const r1b = await proc(u1b);
    const st1b = r1b.status === 'PASS' ? loadState(u1b.id) : null;
    check('1b', 'two files with equal bytes give two image keys with their own sources', st1b !== null && st1b.images.home?.src === `${W}/s1a/home.rom` && st1b.images['home#1']?.src === `${W}/s1b/home.rom`, st1b ? Object.entries(st1b.images).map(([k, x]) => `${k}=${x.src}`).join(' ') : r1b.text);
    if (st1b) {
      const at = fpOf(u1b, 'home#1')[0]?.[0] ?? 0;
      flip(`${W}/s1b/home.rom`, at); v = verdict(u1b);
      check('1b', `a footprint byte of the SECOND file ($${at.toString(16)}): RUN, naming home#1`, v.run === true && /^home#1\+\$/.test(v.reason), v.reason);
      const wl = await whyOf([`${W}/s1b/home.rom`]);
      check('1b', '--why on the second file lists the unit', wl.some((l) => l.includes('selftest:twofiles') && /home#1/.test(l)), wl.join(' / '));
      flip(`${W}/s1b/home.rom`, at);
      const at0 = fpOf(u1b, 'home')[0]?.[0] ?? 0;
      flip(`${W}/s1a/home.rom`, at0); v = verdict(u1b);
      check('1b', `a footprint byte of the FIRST file ($${at0.toString(16)}): RUN, naming home`, v.run === true && /^home\+\$/.test(v.reason), v.reason);
      flip(`${W}/s1a/home.rom`, at0);
      check('1b', 'both restored: SKIP', verdict(u1b).run === false, verdict(u1b).reason);
    }

    // ---- step 4 unit: bank arithmetic ----
    seeds(`${W}/s4`, true);
    const code4 = routine([0xF3, ...outReg(0x32, 3),
      0x3A, 0x00, 0x20, 0x3A, 0x01, 0x20, 0x3A, 0x02, 0x20, 0x3A, 0x03, 0x20,
      0x3A, 0x00, 0x21, 0x3A, 0x01, 0x21, 0x3A, 0x02, 0x21, 0x3A, 0x03, 0x21,
      0x3E, 0xFF, 0xD3, 0x2F, 0x18, 0xFE]);
    const u4 = unitRunning('banks', `${W}/s4`, '', code4, 300);
    const r4 = await proc(u4);

    // ---- step 3: the harness (in the copy of tests/lib), the unit file, the pins, the Node version, the role set ----
    const probe = abs(`${W}/lib/_selftest_probe.mjs`), h0 = (resetCaches(), harnessHash());
    try {
      writeFileSync(probe, '// planted by --selftest\n');
      resetCaches();
      const hit = [u1, ...(r4.status === 'PASS' ? [u4] : [])].map((u) => verdict(u));
      check(3, 'a new file in the harness copy changes the harness hash and every unit RUNs', harnessHash() !== h0 && hit.every((x) => x.run && x.reason === 'harness changed'), hit.map((x) => x.reason).join(', '));
    } finally { rmSync(probe, { force: true }); }
    resetCaches();
    check(3, 'harness hash restored', harnessHash() === h0);
    check(3, 'the real tests/lib has no probe file', !existsSync(abs('tests/lib/_selftest_probe.mjs')));
    const src1 = readFileSync(abs(u1.file), 'utf8');
    writeFileSync(abs(u1.file), src1 + '\n// changed\n'); v = verdict(u1);
    check(3, 'a change to the unit file: RUN', v.run === true && v.reason === 'unit file changed', v.reason);
    writeFileSync(abs(u1.file), src1);
    resetCaches(); const cur1 = currentOf(u1), st1 = loadState(u1.id);
    v = decide(st1, { ...cur1, pins: 'changed' }); check(3, 'a change to the pins: RUN', v.run === true && v.reason === 'pins changed', v.reason);
    let nodeStop = false; try { decide(st1, { ...cur1, node: 'v0.0.0' }); } catch (e) { nodeStop = e instanceof NodeChanged; }
    check(3, 'a different Node version stops the runner (NodeChanged)', nodeStop);
    seeds(`${W}/s3b`, false);
    const u3c = unitOf('roleset', `
import { runFrames } from '${MACHINE}';
export default async function (ctx) {
  const m = ctx.machine('plain', { images: 'dir:${W}/s3b' });
  runFrames(m, 5);
  return { pass: true, detail: 'machine from a dir set' };
}
`);
    const r3c = await proc(u3c);
    if (r3c.status === 'PASS') {
      copy('vendor/hw-core/roms/commands.bin', `${W}/s3b/banks.bin`); v = verdict(u3c);
      check(3, 'a dir: set that gains a role (banks.bin): RUN (the role-set check)', v.run === true && /imageset/.test(v.reason), v.reason);
      rmSync(abs(`${W}/s3b/banks.bin`)); check(3, 'role removed again: SKIP', verdict(u3c).run === false, verdict(u3c).reason);
    } else check(3, 'role-set unit 2 ran', false, r3c.text);

    // ---- step 4 ----
    if (r4.status !== 'PASS') {
      // The patched-copy error would mean a stock door fired. The spec allows it, but then nothing was tested: that is a FAIL here (F6).
      check(4, 'unit ran without a patched-copy error', false, r4.text.slice(0, 200));
      check(6, 'length steps not run because step 4 did not run', false);
    } else {
      check(4, 'unit ran without a patched-copy error', true);
      const bk = fpOf(u4, 'banks'), want = [[3 * 8192, 3 * 8192 + 4], [3 * 8192 + 0x100, 3 * 8192 + 0x104]];
      check(4, 'footprint in banks is exactly bank 3, offsets 0-3 and $100-$103', JSON.stringify(bk) === JSON.stringify(want), JSON.stringify(bk));
      for (const [name, at, wantRun] of [['bank 3 $2001', 3 * 8192 + 1, true], ['bank 3 $2050', 3 * 8192 + 0x50, false], ['bank 2 $2001', 2 * 8192 + 1, false]]) {
        flip(`${W}/s4/banks.bin`, at);
        v = verdict(u4);
        check(4, `flip ${name}: ${wantRun ? 'RUN' : 'SKIP'}`, v.run === wantRun, v.reason);
        flip(`${W}/s4/banks.bin`, at);
      }
      check(4, 'restored: SKIP', verdict(u4).run === false, verdict(u4).reason);

      // ---- step 6: lengths ----
      const bytes = readFileSync(abs(`${W}/s4/banks.bin`));
      writeFileSync(abs(`${W}/s4/banks.bin`), Buffer.concat([bytes, Buffer.alloc(8192, 0xFF)]));
      v = verdict(u4); check(6, '6-bank file: RUN (length differs)', v.run === true && /length/.test(v.reason), v.reason);
      writeFileSync(abs(`${W}/s4/banks.bin`), bytes.subarray(0, bytes.length - 8192));
      v = verdict(u4); check(6, '4-bank file: RUN (length differs)', v.run === true && /length/.test(v.reason), v.reason);
      writeFileSync(abs(`${W}/s4/banks.bin`), bytes);
    }

    // ---- step 5: EXROM ----
    seeds(`${W}/s5`, false); copy('vendor/hw-core/roms/leap-0.rom', `${W}/s5/home.rom`); copy('vendor/hw-core/roms/leap-1.rom', `${W}/s5/ex.rom`);
    const u5 = unitOf('leapboot', `
import { runUntil } from '${MACHINE}';
export default async function (ctx) {
  const iok = ctx.sym('home', 'IO_READ_KEY');
  const m = ctx.machine('plain', { images: 'dir:${W}/s5' });
  const r = runUntil(m, [iok], { maxInstr: 80_000_000 });
  return { pass: r.status === 'HIT', detail: r.status + ' after ' + r.instr };
}
`);
    const r5 = await proc(u5);
    const ex = r5.status === 'PASS' ? fpOf(u5, 'ex') : [];
    check(5, 'Leap boots to IO_READ_KEY and its EXROM footprint is not empty', r5.status === 'PASS' && ex.length > 0, r5.status === 'PASS' ? r5.detail : r5.text);
    if (ex.length) {
      const inEx = ex[0][0];
      let notEx = 8191; while (notEx > 0 && inRuns(ex, notEx)) notEx--;
      flip(`${W}/s5/ex.rom`, inEx); v = verdict(u5); check(5, `EXROM byte $${inEx.toString(16)} fetched by the boot: RUN`, v.run === true && /^ex\+/.test(v.reason), v.reason); flip(`${W}/s5/ex.rom`, inEx);
      flip(`${W}/s5/ex.rom`, notEx); v = verdict(u5); check(5, `EXROM byte $${notEx.toString(16)} not touched: SKIP`, v.run === false, v.reason); flip(`${W}/s5/ex.rom`, notEx);
    } else check(5, 'EXROM steps not run because the boot unit did not run', false);

    // ---- step 7: recorded inputs ----
    put(`${W}/s7/t.sym`, 'FOO: EQU 0x00000010\n'); put(`${W}/s7/data.bin`, 'data');
    const cases = [{ set: 'selftest', id: 'a', x: 1 }, { set: 'selftest', id: 'b', x: 2 }];
    put(`${W}/baseline/cases.json`, JSON.stringify(cases)); put(`${W}/baseline/t3r.json`, JSON.stringify({ 'selftest:a': { v: 1 } }));
    const exp = [{ unit: 'selftest:*', field: 'x', want: '*', got: '*', reason: 'r', part: 'p' }, { unit: 'other:*', field: 'y', want: 1, got: 2, reason: 'r', part: 'p' }];
    put(`${W}/expected_diffs.json`, JSON.stringify(exp));
    const u7 = unitOf('inputs', `
export default async function (ctx) {
  const a = ctx.sym('file:${W}/s7/t.sym', 'FOO'), c = ctx.case('selftest', 'a'), b = ctx.baseline('t3r', 'selftest:a');
  const f = ctx.file('${W}/s7/data.bin'), e = ctx.expected();
  return { pass: true, detail: JSON.stringify([a, c.x, b.v, f.length, e.length]) };
}
`);
    const r7 = await proc(u7);
    check(7, 'unit ran', r7.status === 'PASS', r7.status === 'PASS' ? r7.detail : r7.text);
    if (r7.status === 'PASS') {
      const changes = [
        ['symbol value', () => put(`${W}/s7/t.sym`, 'FOO: EQU 0x00000011\n'), () => put(`${W}/s7/t.sym`, 'FOO: EQU 0x00000010\n'), true],
        ['its case record', () => put(`${W}/baseline/cases.json`, JSON.stringify([{ ...cases[0], x: 9 }, cases[1]])), () => put(`${W}/baseline/cases.json`, JSON.stringify(cases)), true],
        ['its baseline record', () => put(`${W}/baseline/t3r.json`, JSON.stringify({ 'selftest:a': { v: 2 } })), () => put(`${W}/baseline/t3r.json`, JSON.stringify({ 'selftest:a': { v: 1 } })), true],
        ['a file it read', () => put(`${W}/s7/data.bin`, 'DATA'), () => put(`${W}/s7/data.bin`, 'data'), true],
        ['its expected_diffs entry', () => put(`${W}/expected_diffs.json`, JSON.stringify([{ ...exp[0], reason: 'changed' }, exp[1]])), () => put(`${W}/expected_diffs.json`, JSON.stringify(exp)), true],
        ['an unrelated case record', () => put(`${W}/baseline/cases.json`, JSON.stringify([cases[0], { ...cases[1], x: 9 }])), () => put(`${W}/baseline/cases.json`, JSON.stringify(cases)), false],
        ['an unrelated expected_diffs entry', () => put(`${W}/expected_diffs.json`, JSON.stringify([exp[0], { ...exp[1], got: 3 }])), () => put(`${W}/expected_diffs.json`, JSON.stringify(exp)), false],
      ];
      for (const [name, change, undo, wantRun] of changes) {
        change(); v = verdict(u7);
        check(7, `change ${name}: ${wantRun ? 'RUN' : 'SKIP'}`, v.run === wantRun, v.reason);
        undo();
      }
      // ---- --why (F7): symbol ids and the path-less case, baseline and expected inputs ----
      let wl = await whyOf([`${W}/s7/t.sym`]); check(7, '--why on a file: symbol file lists the unit', wl.some((l) => l.includes('selftest:inputs') && /input sym/.test(l)), wl.join(' / '));
      put(`${W}/baseline/cases.json`, JSON.stringify([{ ...cases[0], x: 9 }, cases[1]])); resetCaches();
      wl = await whyOf([`${W}/baseline/cases.json`]); check(7, '--why on cases.json lists the unit whose record changed', wl.some((l) => l.includes('selftest:inputs') && /input case selftest:a changed/.test(l)), wl.join(' / '));
      put(`${W}/baseline/cases.json`, JSON.stringify(cases));
      put(`${W}/baseline/t3r.json`, JSON.stringify({ 'selftest:a': { v: 2 } })); resetCaches();
      wl = await whyOf([`${W}/baseline/t3r.json`]); check(7, '--why on t3r.json lists the unit whose record changed', wl.some((l) => l.includes('selftest:inputs')), wl.join(' / '));
      put(`${W}/baseline/t3r.json`, JSON.stringify({ 'selftest:a': { v: 1 } }));
      put(`${W}/expected_diffs.json`, JSON.stringify([{ ...exp[0], reason: 'changed' }, exp[1]])); resetCaches();
      wl = await whyOf([`${W}/expected_diffs.json`]); check(7, '--why on expected_diffs.json lists the unit whose entry changed', wl.some((l) => l.includes('selftest:inputs')), wl.join(' / '));
      put(`${W}/expected_diffs.json`, JSON.stringify(exp)); resetCaches();
      const ub = unitOf('buildsym', "export default async function (ctx) { return { pass: ctx.sym('build-home', 'IO_READ_KEY') > 0, detail: 'build-home id' }; }\n");
      const rb = await proc(ub);
      wl = rb.status === 'PASS' ? await whyOf(['out/build/home.sym']) : [rb.text];
      check(7, '--why on out/build/home.sym lists a unit that used the id build-home', rb.status === 'PASS' && wl.some((l) => l.includes('selftest:buildsym')), wl.join(' / '));
      // ---- WARN unused (P0.4 request) ----
      resetCaches();
      const un = unusedExpected(['selftest:a', 't2:x'], `${W}/expected_diffs.json`);
      check(7, 'an expected_diffs entry that matches no unit gives one WARN unused line', un.length === 1 && /^WARN unused .*\[1\] unit=other:\*/.test(un[0]), un.join(' / '));
    }

    // ---- N6: ctx.caseIds records the id LIST as an input when a unit calls it (not at discovery) ----
    const uIds = unitOf('caseids', "export default async function (ctx) { const ids = ctx.caseIds('selftest'); return { pass: ids.length >= 2, detail: ids.join(',') }; }\n");
    const rIds = await proc(uIds);
    check('N6', 'a unit that calls ctx.caseIds ran', rIds.status === 'PASS', rIds.status === 'PASS' ? rIds.detail : rIds.text);
    if (rIds.status === 'PASS') {
      const cs = JSON.parse(readFileSync(abs(`${W}/baseline/cases.json`), 'utf8'));
      put(`${W}/baseline/cases.json`, JSON.stringify([...cs, { set: 'selftest', id: 'c', x: 3 }]));
      v = verdict(uIds); check('N6', 'a case id ADDED to the set: RUN', v.run === true && /caseids/.test(v.reason), v.reason);
      put(`${W}/baseline/cases.json`, JSON.stringify([cs[0], { ...cs[1], x: 99 }]));
      v = verdict(uIds); check('N6', 'a case record changed, the id list the same: SKIP', v.run === false, v.reason);
      put(`${W}/baseline/cases.json`, JSON.stringify(cs));
      check('N6', 'restored: SKIP', verdict(uIds).run === false);
      const wl6 = await whyOf([`${W}/baseline/cases.json`]);
      check('N6', '--why on cases.json does not list the unit while the id list is unchanged', !wl6.some((l) => l.includes('selftest:caseids')), wl6.join(' / '));
    }
    const listCtx = makeCtx('x:list', { list: true });
    listCtx.ctx.caseIds('selftest');
    check('N6', 'at discovery (list: true) ctx.caseIds records nothing', listCtx.rec.inputs.length === 0, JSON.stringify(listCtx.rec.inputs));

    // ---- F2: image bytes that a unit holds ----
    seeds(`${W}/s2`, false);
    const uNoDecl = unitOf('imgnodecl', `export default async function (ctx) { const i = ctx.images('dir:${W}/s2'); return { pass: i.home.length > 0, detail: 'read bytes' }; }\n`);
    const rn = await proc(uNoDecl);
    check(8, 'a unit that loads images, builds no machine and declares nothing FAILS', rn.status === 'FAIL' && /built no machine/.test(rn.text), rn.text.slice(0, 140));
    const uHold = unitOf('imgheld', `export default async function (ctx) { const i = ctx.images('dir:${W}/s2'); ctx.noMachine([i]); return { pass: true, detail: 'byte ' + i.home[0x3000] }; }\n`);
    const rh = await proc(uHold);
    if (rh.status === 'PASS') {
      flip(`${W}/s2/home.rom`, 0x3000); v = verdict(uHold);
      check(8, 'bytes the unit holds are whole-file inputs: any changed byte RUNs', v.run === true && /input changed: file/.test(v.reason), v.reason);
      flip(`${W}/s2/home.rom`, 0x3000);
    } else check(8, 'whole-file unit ran', false, rh.text);
    const uSyms = unitOf('symtable', `export default async function (ctx) { const s = ctx.syms('file:${W}/s7/t.sym'); return { pass: s.get('FOO') === 16, detail: 'FOO ' + s.get('FOO') }; }\n`);
    const rs = await proc(uSyms);
    if (rs.status === 'PASS') {
      put(`${W}/s7/t.sym`, 'FOO: EQU 0x00000010\nBAR: EQU 0x00000020\n'); v = verdict(uSyms);
      check(8, 'ctx.syms records the whole file: a new name RUNs', v.run === true && /input changed: file/.test(v.reason), v.reason);
      put(`${W}/s7/t.sym`, 'FOO: EQU 0x00000010\n');
    } else check(8, 'ctx.syms unit ran', false, rs.text);
    // The resolve hook: a module a unit loads from inside LeapNext is hashed. (The lint would refuse such an import; this one is exempted by name.)
    put(`${W}/helper.mjs`, 'export const answer = 42;\n');
    const uMod = unitOf('modhook', "import { answer } from '../helper.mjs';\nexport default async function () { return { pass: answer === 42, detail: 'helper ' + answer }; }\n");
    LINT_EXEMPT[uMod.file] = ['../helper.mjs'];
    const rm = await proc(uMod);
    if (rm.status === 'PASS') {
      put(`${W}/helper.mjs`, 'export const answer = 42; // edited\n'); v = verdict(uMod);
      check(8, 'a module a unit imports is hashed (resolve hook): a change RUNs', v.run === true && /input changed: file out\/tests\/selftest\/helper\.mjs/.test(v.reason), v.reason);
      put(`${W}/helper.mjs`, 'export const answer = 42;\n');
    } else check(8, 'module-hook unit ran', false, rm.text);
    delete LINT_EXEMPT[uMod.file];
    // N5: a module loaded from OUTSIDE LeapNext cannot be tracked, so it FAILS the unit (it used to be skipped silently).
    const outDir = mkdtempSync(join(tmpdir(), 'ln-selftest-'));
    try {
      writeFileSync(join(outDir, 'outside.mjs'), 'export const v = 1;\n');
      put(`${W}/helper2.mjs`, `export { v } from '${pathToFileURL(join(outDir, 'outside.mjs')).href}';\n`);
      const uOut = unitOf('outside', "import { v } from '../helper2.mjs';\nexport default async function () { return { pass: v === 1, detail: 'outside ' + v }; }\n");
      LINT_EXEMPT[uOut.file] = ['../helper2.mjs'];
      const ro = await proc(uOut);
      check('N5', 'a module loaded from outside LeapNext FAILS the unit', ro.status === 'FAIL' && /outside LeapNext/.test(ro.text), ro.text.slice(0, 160));
      delete LINT_EXEMPT[uOut.file];
    } finally { rmSync(outDir, { recursive: true, force: true }); }

    // ---- step 8: the lint is enforced by the runner, with an import allowlist ----
    const bads = [
      ['node:fs', "import { readFileSync } from 'node:fs';\nexport default async () => ({ pass: true, detail: String(readFileSync) });\n"],
      ['fs (bare)', "import fs from 'fs';\nexport default async () => ({ pass: true, detail: String(fs.readFile) });\n"],
      ['fs/promises', "import { readFile } from 'fs/promises';\nexport default async () => ({ pass: true, detail: String(readFile) });\n"],
      ['import(\'node:\' + \'fs\')', "export default async () => { const f = await import('node:' + 'fs'); return { pass: true, detail: String(f) }; };\n"],
      ['node:child_process', "import cp from 'node:child_process';\nexport default async () => ({ pass: true, detail: String(cp.spawnSync) });\n"],
      ['a tools/ module', "import '../../../../tools/t0.mjs';\nexport default async () => ({ pass: true, detail: 'x' });\n"],
      ['syms from machine.mjs', `import { syms } from '${MACHINE}';\nexport default async () => ({ pass: true, detail: String(syms) });\n`],
      ['require', "export default async () => { const r = require('fs'); return { pass: true, detail: String(r) }; };\n"],
      // N1a: harness modules that are not on the named list (their functions read files outside the footprint, or make a ctx that records nothing)
      ['tests/lib/inputs.mjs (caseRecord, fileSha ...)', "import { caseRecord } from '../../../../tests/lib/inputs.mjs';\nexport default async () => ({ pass: true, detail: String(caseRecord) });\n"],
      ['tests/lib/ctx.mjs (makeCtx, a ctx that records nothing)', "import { makeCtx } from '../../../../tests/lib/ctx.mjs';\nexport default async () => ({ pass: true, detail: String(makeCtx) });\n"],
      ['tests/lib/units.mjs', "import { discover } from '../../../../tests/lib/units.mjs';\nexport default async () => ({ pass: true, detail: String(discover) });\n"],
      ['tests/lib/footprint.mjs', "import { pack } from '../../../../tests/lib/footprint.mjs';\nexport default async () => ({ pass: true, detail: String(pack) });\n"],
      // N1b: reads through the machine object that go round cpuBus
      ['m.bus.peek(addr) (reads the mapped ROM directly)', "export default async (ctx) => { const m = ctx.machine('plain', { images: 'leap' }); return { pass: true, detail: String(m.bus.peek(0)) }; };\n"],
      ['.map.read (the mapper views)', "export default async (ctx) => { const m = ctx.machine('plain', { images: 'leap' }); return { pass: true, detail: String(m.map.read[0][0]) }; };\n"],
      ['a .peek( method on any object', "export default async (ctx) => { const o = { peek() { return 1; } }; return { pass: true, detail: String(o.peek(0)) }; };\n"],
      ['.added.memory (added RAM read directly)', "export default async (ctx) => { const m = ctx.machine('full', { images: 'stock' }); return { pass: true, detail: String(m.added.memory.ram[0]) }; };\n"],
    ];
    for (const [name, body] of bads) {
      const u = unitOf('lintbad', body);
      const res = await proc(u);
      check(8, `the runner FAILS a unit that uses ${name} (lint)`, res.status === 'FAIL' && /^lint:/.test(res.text) && !existsSync(abs(`${W}/run/state/selftest%3Alintbad.json`)), res.text.slice(0, 120));
    }
    const good = unitOf('lintgood', `import { createHash } from 'node:crypto';\nimport { runFrames } from '${MACHINE}';\nexport default async (ctx) => ({ pass: true, detail: String(createHash) + typeof runFrames + typeof ctx });\n`);
    check(8, 'a unit that imports only the allowed modules has no lint problem', (resetCaches(), lintUnit(good.file).problems.length === 0), lintUnit(good.file).problems.join(','));
    const good2 = unitOf('lintgood2', `import { peek, readMapped } from '${MACHINE}';\nexport default async (ctx) => ({ pass: true, detail: typeof peek + typeof readMapped + typeof ctx.machine });\n`);
    check(8, 'control: peek(m, ...) and readMapped(m, ...) as functions are not flagged by the N1b lint', (resetCaches(), lintUnit(good2.file).problems.length === 0), lintUnit(good2.file).problems.join(','));
    // N1c / N4: text the lint cannot see are stopped at run time by the child's import check. `'/*'` ... `'*/'` inside strings hide the import from
    // stripComments; a computed specifier and process['getBuiltinModule'] are the other known tricks.
    const runtime = [
      ["import fs from 'fs' hidden by '/*' and '*/' strings", "const a = '/*';\nimport fs from 'fs';\nconst b = '*/';\nexport default async () => ({ pass: true, detail: String(fs.statSync) });\n", /not allowed/],
      ["a computed import() hidden by '/*' and '*/' strings", "export default async () => { const a = '/*'; const f = await import(['node', 'fs'].join(':')); const b = '*/'; return { pass: true, detail: String(f) }; };\n", /not allowed/],
      ["tests/lib/inputs.mjs reached by a specifier the lint reads as a comment", "const a = '/*';\nimport { fileSha } from '../../../../tests/lib/inputs.mjs';\nconst b = '*/';\nexport default async () => ({ pass: true, detail: String(fileSha) });\n", /not allowed/],
      ["process['getBuiltinModule']('fs')", "export default async () => { const f = process['getBuiltinModule']('fs'); return { pass: true, detail: String(f.statSync) }; };\n", /getBuiltinModule/],
      ["process['binding']('fs')", "export default async () => { const f = process['binding']('fs'); return { pass: true, detail: String(f) }; };\n", /binding/],
    ];
    for (const [name, body, want] of runtime) {
      const u = unitOf('lintbad', body);
      const res = await proc(u);
      check(8, `run time: a unit that uses ${name} FAILS in the child (not by the lint) and keeps no state`, res.status === 'FAIL' && !/^lint:/.test(res.text) && want.test(res.text) && !existsSync(abs(`${W}/run/state/selftest%3Alintbad.json`)), res.text.slice(0, 140));
    }
    const real = await discover();
    const dirty = [...new Set(real.map((u) => u.file))].filter((f) => lintUnit(f).problems.length);
    check(8, `the real unit files (${new Set(real.map((u) => u.file)).size}) pass the lint`, dirty.length === 0, dirty.map((f) => `${f}: ${lintUnit(f).problems}`).join('; '));

    // ---- F9: one line per unit ----
    const uMulti = unitOf('multiline', "export default async () => ({ pass: false, detail: 'first line\\nsecond line\\nthird line' });\n");
    const rml = await proc(uMulti);
    check(8, 'a FAIL detail with line breaks is one line in the summary', rml.status === 'FAIL' && !/\n/.test(rml.text) && /first line \| second line/.test(rml.text), rml.text);

    // ---- F4: a stop does not leave the last summary behind ----
    const stopRun = (args, env) => {
      const dir = `${W}/stop`;
      put(`${dir}/summary.txt`, 'PASS t2:old 0.1s\nTOTAL pass=9 fail=0 skip=0 time=1.0s\n');
      const p = spawnSync('node', ['tests/run.mjs', ...args], { cwd: LN, encoding: 'utf8', env: { ...process.env, LN_TESTS_ROOT: dir, ...env } });
      return { code: p.status, text: existsSync(abs(`${dir}/summary.txt`)) ? readFileSync(abs(`${dir}/summary.txt`), 'utf8') : null };
    };
    let sr = stopRun(['--tier', 'nosuchtier'], {});
    check(8, 'a usage stop replaces the old summary with a STOP line and fail=1', sr.code === 2 && sr.text !== null && /^STOP /.test(sr.text) && /fail=1/.test(sr.text) && !/pass=9/.test(sr.text), JSON.stringify(sr.text?.split('\n').slice(0, 2)));
    put(`${W}/badbase/cases.json`, '{ not json');
    sr = stopRun(['--tier', 't3c'], { LN_BASELINE_DIR: `${W}/badbase` });
    check(8, 'a throw while discovering units also leaves a STOP line (no stale green)', sr.code === 2 && sr.text !== null && /^STOP /.test(sr.text) && !/pass=9/.test(sr.text), JSON.stringify(sr.text?.split('\n').slice(0, 2)));

    // N10: an unknown unit id, or an empty selection, is a stop, never a green TOTAL pass=0 fail=0
    sr = stopRun(['--force', 't2:no-such-unit', '--reason', 'selftest'], {});
    check(8, 'N10: --force with an unknown unit id leaves a STOP line (exit 2), not a green summary', sr.code === 2 && sr.text !== null && /^STOP no unit has the id t2:no-such-unit/.test(sr.text) && /fail=1/.test(sr.text) && !/pass=9/.test(sr.text), JSON.stringify(sr.text?.split('\n').slice(0, 2)));
    sr = stopRun(['--all', 't2:no-such-unit'], {});
    check(8, 'N10: any unknown unit id with --all is a STOP too', sr.code === 2 && /^STOP no unit has the id/.test(sr.text ?? ''), JSON.stringify(sr.text?.split('\n').slice(0, 2)));
    // every tier has units now (t1 since P2.2), so an empty selection is made by a tier and a unit of another tier
    sr = stopRun(['--tier', 't1', '--force', 't2:p0-boot-stock', '--reason', 'selftest N10'], {});
    check(8, 'N10: an empty selection (a tier and a unit outside it) is a STOP, not pass=0 fail=0', sr.code === 2 && /^STOP no units selected/.test(sr.text ?? '') && /fail=1/.test(sr.text ?? ''), JSON.stringify(sr.text?.split('\n').slice(0, 2)));
    // N2: a harness module that fails to load must not leave the old green summary. A COPY of the runner and tests/lib is planted with a syntax error.
    const n2 = `${W}/n2`;
    mkdirSync(abs(`${n2}/tests/lib`), { recursive: true });
    copy('tests/run.mjs', `${n2}/tests/run.mjs`);
    for (const n of readdirSync(abs('tests/lib'))) if (n.endsWith('.mjs')) copy(`tests/lib/${n}`, `${n2}/tests/lib/${n}`);
    writeFileSync(abs(`${n2}/tests/lib/footprint.mjs`), readFileSync(abs(`${n2}/tests/lib/footprint.mjs`), 'utf8') + '\nthis is a syntax error (\n');
    put(`${n2}/out/tests/summary.txt`, 'PASS t2:old 0.1s\nTOTAL pass=9 fail=0 skip=0 time=1.0s\n');
    const p2 = spawnSync('node', [abs(`${n2}/tests/run.mjs`), '--all'], { cwd: LN, encoding: 'utf8', env: { ...process.env, LN_TESTS_ROOT: 'out/tests' } });
    const t2 = existsSync(abs(`${n2}/out/tests/summary.txt`)) ? readFileSync(abs(`${n2}/out/tests/summary.txt`), 'utf8') : null;
    check(8, 'N2: a lib module with a syntax error replaces the old green summary with a STOP line and exit 2', p2.status === 2 && t2 !== null && /^STOP a harness module failed to load/.test(t2) && /fail=1/.test(t2) && !/pass=9/.test(t2), `exit ${p2.status} ${JSON.stringify(t2?.split('\n')[0])}`);

    // N9: the build self-test unit declares EVERY bank listing build.json names
    const bst = await import(pathToFileURL(abs('tests/t0/build-selftest.mjs')).href);
    const decl = bst.declaredFiles({ banks: [{ index: 0 }, { index: 1 }, { index: 2 }] });
    check(8, 'N9: t0:build-selftest declares bank.lst of every bank in build.json (3 planted)', [0, 1, 2].every((i) => decl.includes(`out/build/banks/${i}/bank.lst`)), decl.filter((x) => /bank\.lst/.test(x)).join(' '));
    const onDisk = existsSync(abs('out/build/banks')) ? readdirSync(abs('out/build/banks')).filter((d) => existsSync(abs(`out/build/banks/${d}/bank.lst`))) : [];
    const realDecl = bst.declaredFiles(JSON.parse(readFileSync(abs('out/build/build.json'), 'utf8')));
    check(8, 'N9: for the real build.json it covers every bank listing on disk', onDisk.length > 0 && onDisk.every((d) => realDecl.includes(`out/build/banks/${d}/bank.lst`)), onDisk.join(','));

    // ---- step 9: copy-loop rule and the RAM copy as HOME (synthetic: no shim exists before P1.1; real symbols then) ----
    seeds(`${W}/s9`, true);
    const ldir = 0x8000 + 1 + 8 + 9;   // address of the LDIR below
    // DI; slot 5 shows `bank`; HL=0 DE=de BC=bc LDIR; optionally slot 0 shows bank 63; four reads at `readAt`; slot restore.
    const copyCode = ({ bank = 63, de = 0xA000, bc = 0x2000, map0 = true, readAt = 0x0100, pre = [] }) => routine([0xF3, ...outReg(0x15, bank), 0x21, 0x00, 0x00, 0x11, de & 255, de >> 8, 0x01, bc & 255, bc >> 8, ...pre, 0xED, 0xB0,
      ...(map0 ? outReg(0x10, 63) : []), ...[0, 1, 2, 3].flatMap((k) => [0x3A, (readAt + k) & 255, (readAt + k) >> 8]), 0x3E, 0xFF, 0xD3, 0x2F, 0x18, 0xFE]);
    const loopOpt = `copyLoop: { start: ${ldir}, end: ${ldir + 2} }`;
    const loopPre = `copyLoop: { start: ${ldir + 1}, end: ${ldir + 3} }`;   // the same loop after one extra instruction
    const nine = {
      on: await proc(unitRunning('copyon', `${W}/s9`, loopOpt, copyCode({}), 0)),
      off: await proc(unitRunning('copyoff', `${W}/s9`, '', copyCode({}), 0)),
      slot5: await proc(unitRunning('copyslot5', `${W}/s9`, loopOpt, copyCode({ map0: false, readAt: 0xA100 }), 0)),
      offset: await proc(unitRunning('copyoffset', `${W}/s9`, loopOpt, copyCode({ de: 0xA001, bc: 0x1FFF, map0: false, readAt: 0xA100 }), 0)),
      wrong: await proc(unitRunning('copywrong', `${W}/s9`, loopOpt, copyCode({ bank: 62, map0: false, readAt: 0xA100 }), 0)),
      // N3: `ld a,(hl)` (HL=0) right before the LDIR reads HOME $0000 with pc == the loop's start: it must be recorded
      pre: await proc(unitRunning('copypre', `${W}/s9`, loopPre, copyCode({ pre: [0x7E] }), 0)),
    };
    const nineOk = Object.values(nine).every((x) => x.status === 'PASS');
    check(9, 'all six copy-loop units ran', nineOk, Object.entries(nine).map(([k, x]) => `${k}:${x.status}`).join(' '));
    if (nineOk) {
      const f9 = (name) => JSON.stringify(fpOf({ id: `selftest:${name}` }, 'home'));
      check(9, 'copy loop excluded: only the bytes read through the RAM copy ($100-$103) are HOME footprint', f9('copyon') === '[[256,260]]', f9('copyon'));
      check(9, 'without the exclusion the loop reads $0000-$1FFF', f9('copyoff') === '[[0,8192]]', f9('copyoff'));
      check(9, 'the RAM copy read through slot 5 (slot 0 never shows it) is still HOME while the loop is declared (rule is unconditional)', f9('copyslot5') === '[[256,260]]', f9('copyslot5'));
      check(9, 'a loop whose DE is at a different offset than HL is NOT excluded', f9('copyoffset') === '[[0,8191]]', f9('copyoffset'));
      check(9, 'a loop that copies into a bank other than the copy bank is NOT excluded', f9('copywrong') === '[[0,8192]]', f9('copywrong'));
      check(9, 'N3: `ld a,(hl)` right before the LDIR: its HOME read at $0000 is recorded (the loop range starts after its first byte)', f9('copypre') === '[[0,1],[256,260]]', f9('copypre'));
    }

    // ---- step 10: DMA rule ----
    const dmaCode = (src, dst, prefix = []) => routine([0xF3, ...prefix, ...outReg(0xF2, 0), 0x3E, 0xF3, 0xD3, 0x27,
      ...[1, ...src, 1, ...dst, 0x10, 0, 0, 0].flatMap((b) => [0x3E, b, 0xD3, 0x2F]), ...outReg(0xF1, 1), 0x18, 0xFE]);
    const lo = 63 * 8192, fromCopy = [lo & 255, (lo >> 8) & 255, lo >> 16];
    const force = 'forceCopyBank: true';
    const ten = {
      bad: await proc(unitRunning('dmacopy', `${W}/s9`, force, dmaCode(fromCopy, [0, 0, 0]), 0)),
      ok: await proc(unitRunning('dmaok', `${W}/s9`, force, dmaCode([0, 0, 0], [0, 0x20, 0]), 0)),
      slot0: await proc(unitRunning('dmaslot0', `${W}/s9`, '', dmaCode(fromCopy, [0, 0, 0], outReg(0x10, 63)), 0)),
      loop: await proc(unitRunning('dmaloop', `${W}/s9`, loopOpt, dmaCode(fromCopy, [0, 0, 0]), 0)),
      plain: await proc(unitRunning('dmaplain', `${W}/s9`, '', dmaCode(fromCopy, [0, 0x20, 0]), 0)),
    };
    const isErr = (x) => x.status === 'FAIL' && /DMA read of the copy bank/.test(x.text);
    check(10, 'DMA from the copy bank fails with "DMA read of the copy bank" (forceCopyBank)', isErr(ten.bad), ten.bad.text.slice(0, 160));
    check(10, 'the same routine with a source in bank 0 passes', ten.ok.status === 'PASS', ten.ok.text);
    check(10, 'the real condition: slot 0 showing the copy bank (bank number vs index) makes the DMA read fail', isErr(ten.slot0), ten.slot0.text.slice(0, 160));
    check(10, 'with a copy loop declared the DMA rule needs no slot 0 condition', isErr(ten.loop), ten.loop.text.slice(0, 160));
    check(10, 'without a copy loop and with slot 0 not showing it, the copy bank is ordinary RAM: passes', ten.plain.status === 'PASS', ten.plain.text);

    // ---- step 11 (P1.1): the invariant, the real shim's copy loop, and the $0055 fetch counter ----
    // (a) The invariant is on by itself for LeapNext's HOME on a machine with added RAM, and each planted fault fails its own check only. The machines are
    // built in this process through a real ctx (the plants poke the parts directly, which a unit may not do).
    const bootedBuild = (opts = {}) => {
      const c = makeCtx('selftest:inv'), m = c.ctx.machine('full', { images: 'build', ...opts }), st = m.cpu.state;
      let n = 0;
      while (st.pc !== 0x100 && n++ < 30000) m.stepInstruction();
      return { ...c, m, booted: st.pc === 0x100 };
    };
    const base = bootedBuild();
    const checksOf = (b) => invariantFaults(b.rec).map((f) => f.check);
    check(11, 'a booted LeapNext machine (HOME from out/build) has the invariant on by itself and passes it (control)', base.booted && base.rec.machines[0].inv === true && checksOf(base).length === 0 && ctxProblems(base.rec).filter((x) => /invariant/.test(x)).length === 0, checksOf(base).join(','));
    check(11, 'the invariant adds its counts to the unit log, with the $0055 fetch count', base.logLines.some((l) => /^invariant: machine 0: slot0=63 protect=1 startups=0 vectors=0 entries=0 errors=0 fetch55=\d+$/.test(l)), base.logLines.filter((l) => /invariant/.test(l)).join(' / '));
    const planted = [
      ['slot 0 put back to stock', 'slot0', (b) => b.m.added.memory.show(0, 0xFF)],
      ['$19 cleared', 'protect', (b) => b.m.added.memory.write(0x19, 0)],
      ['a start-up door entered (doors.seen.startups)', 'startups', (b) => { b.m.added.doors.seen.startups = 1; }],
      ['a vector door seen (doors.seen.vectors)', 'vectors', (b) => { b.m.added.doors.seen.vectors = 1; }],
      ['a command door entered (commands.seen.entries[3])', 'entries', (b) => { b.m.added.commands.seen.entries[3] = 1; }],
      ['a door error counted (commands.seen.errors)', 'errors', (b) => { b.m.added.commands.seen.errors = 1; }],
      ['a command bank left over slot 1', 'command', (b) => b.m.added.memory.showCommand(0)],
      ['GATE_JP overwritten (P2.3 M1)', 'gatejp', (b) => { b.m.memory.ram[b.ctx.sym('build-home', 'GATE_JP')] = 0; }],
      ['an instruction fetch at $0055 (P4.1: the $0055 count is a hard check)', 'fetch55', (b) => { b.m.cpu.state.pc = 0x55; b.m.stepInstruction(); }],
      ['slot 3 register changed behind its shadow (P4.3: the shadow-agree check)', 'winshadow', (b) => { const r = b.m.memory.ram, S = (n) => b.ctx.sym('build-home', n); r[S('WIN_FIT')] = 64; r.fill(0xFF, S('WIN_SH'), S('WIN_SH') + 3); b.m.added.memory.write(0x13, 0x30); }],   // the shim-only selftest machine has WIN_FIT 0: set it, the shadows to stock, then change one register
      ['GATE_SHOWN overwritten (P2.3 M1)', 'gateshown', (b) => { b.m.memory.ram[b.ctx.sym('build-home', 'GATE_SHOWN')] = 0x12; }],
    ];
    for (const [name, want, plant] of planted) {
      const b = bootedBuild();
      plant(b);
      const got = checksOf(b);
      check(11, `invariant planted fault: ${name} fails "${want}" only`, JSON.stringify(got) === JSON.stringify([want]) && ctxProblems(b.rec).some((x) => /invariant/.test(x)), got.join(','));
    }
    // P4.1 control: a fetch at $0056 (FARCALL) is not a fetch at $0055 and raises no fault
    const ctl56 = bootedBuild();
    ctl56.m.cpu.state.pc = 0x56; ctl56.m.stepInstruction();
    check(11, 'control: a fetch at $0056 does not raise "fetch55" (the count stays 0)', !checksOf(ctl56).includes('fetch55') && ctl56.rec.machines[0].counts.f55 === 0, checksOf(ctl56).join(','));
    const off = bootedBuild({ invariant: { off: 'selftest reason' } });
    off.m.added.memory.show(0, 0xFF);
    check(11, '`invariant: { off: reason }` turns it off and the log says so', off.rec.machines[0].inv === false && checksOf(off).length === 0 && off.logLines.includes('invariant: off (selftest reason)'), off.logLines.join(' / '));
    let badOpt = null; try { bootedBuild({ invariant: false }); } catch (e) { badOpt = e.message; }
    check(11, '`invariant: false` (no reason) is refused', badOpt !== null && /invariant is only ever given as/.test(badOpt), String(badOpt));
    const byFile = (() => { const c = makeCtx('selftest:invfile'); const m = c.ctx.machine('full', { home: c.ctx.file('out/build/leapnext-0.rom'), ex: c.ctx.file('out/build/leapnext-1.rom'), banks: c.ctx.file('out/build/leapnext-banks.bin') }); return c.rec.machines[0].inv && m !== null; })();
    check(11, 'the key is the HOME file, not the images: route: bytes read with ctx.file from out/build/leapnext-0.rom turn it on too', byFile === true);
    const leapImg = (() => { const c = makeCtx('selftest:invleap'); c.ctx.machine('full', { images: 'leap', banks: c.ctx.file('out/build/leapnext-banks.bin') }); return c.rec.machines[0].inv; })();
    const plainImg = (() => { const c = makeCtx('selftest:invplain'); c.ctx.machine('plain', { images: 'build' }); return c.rec.machines[0].inv; })();
    check(11, 'Leap\'s HOME on the full machine and LeapNext\'s HOME on the plain machine have no invariant', leapImg === false && plainImg === false, `${leapImg} ${plainImg}`);
    // P5.2: the pool-shown invariant. A fetch at a pool reader with slots 2,3 showing the pool pair passes; with another bank in slot 3 it fails.
    const poolFetch = (skew) => {
      const b = bootedBuild(), r = b.m.memory.ram, S = (n) => b.ctx.sym('build-home', n), mem = b.m.added.memory;
      r[S('WIN_FIT')] = 64; r[S('WIN_POOL_LO')] = mem.slots[2]; r[S('WIN_POOL_HI')] = mem.slots[3] ^ skew;
      b.m.cpu.state.pc = S('V2_ERR_CURSOR'); b.m.stepInstruction();
      return ctxProblems(b.rec).filter((x) => /pool-shown invariant/.test(x));
    };
    const poolOk = poolFetch(0), poolBad = poolFetch(1);
    check(11, 'pool-shown invariant: a pool reader with the pool pair shown passes (control)', poolOk.length === 0, poolOk.join(' / '));
    check(11, 'pool-shown invariant planted fault: another bank in slot 3 at V2_ERR_CURSOR fails (P6.1: MEM_LINE_FIRST is gone)', poolBad.length === 1 && /at V2_ERR_CURSOR/.test(poolBad[0]), poolBad.join(' / '));

    // (a2) ctx.release: a released machine is checked at its release, exactly as at the end of the unit, and the recorder drops it.
    {
      const clean = bootedBuild();
      clean.ctx.release(clean.m);
      check(12, 'a released clean machine leaves no problem, and the recorder no longer holds it', clean.rec.machines.length === 0 && clean.rec.made === 1 && ctxProblems(clean.rec).length === 0 && clean.logLines.filter((l) => /^invariant: machine 0:/.test(l)).length === 1, ctxProblems(clean.rec).join('; '));
      for (const [name, want, plant] of planted) {
        const b = bootedBuild();
        plant(b);
        const direct = invariantFaults(b.rec).map((f) => f.text);
        b.ctx.release(b.m);
        check(12, `planted fault on a released machine still fails: ${want}`, b.rec.machines.length === 0 && direct.length === 1 && JSON.stringify(ctxProblems(b.rec)) === JSON.stringify(direct), `${name}: ${ctxProblems(b.rec).join('; ')}`);
      }
      const unhooked = bootedBuild();
      unhooked.m.bus.cpuBus.fetch = () => 0;
      unhooked.ctx.release(unhooked.m);
      check(12, 'displaced footprint hooks are reported for a released machine', ctxProblems(unhooked.rec).some((x) => /hooks were displaced/.test(x)), ctxProblems(unhooked.rec).join('; '));
      let twice = null; try { clean.ctx.release(clean.m); } catch (e) { twice = e.message; }
      check(12, 'releasing a machine twice is refused', twice !== null && /released already/.test(twice), String(twice));
    }

    // (a4) the phase fence through the recorder's own fetch hook (t2:p44-fence asks fenceFault directly): a fetch inside an instruction is an error in
    // bank H and in bank 3, a fetch at a start is not, and `fence: { off }` turns it off.
    {
      const list = (f) => starts(readFileSync(abs(f), 'latin1'));
      for (const [name, lst, show] of [['bank H', 'out/build/home.lst', () => {}], ['bank 3', 'out/build/banks/3/bank.lst', (b) => b.m.added.memory.showCommand(3)]]) {
        const set = list(lst), good = [...set].find((a) => a >= 0x2000 && a <= 0x3FFF), inside = [...set].map((a) => a + 1).find((a) => a > 0x2000 && a <= 0x3FFF && !set.has(a));
        const faults = (at, opts) => {
          const b = bootedBuild(opts);
          show(b);
          const before = b.rec.errors.length;
          b.m.cpu.state.pc = at; b.m.stepInstruction();
          return b.rec.errors.slice(before).filter((x) => /^phase fence/.test(x));
        };
        const bad = faults(inside), ok = faults(good), off = faults(inside, { fence: { off: 'selftest reason' } });
        check(14, `${name}: the recorder's fence faults a fetch inside an instruction, not one at a start, and not with the fence off`, bad.length === 1 && bad[0].includes(name) && ok.length === 0 && off.length === 0, `${bad.join('; ')} | ${ok.join('; ')} | ${off.join('; ')}`);
      }
    }

    // (a3) ctx.derived: a patched copy of a ctx.file image does not force a rerun by itself; a change of its source file still does.
    {
      seeds(`${W}/s13`, false);
      const u = unitOf('derived', `
import { runFrames } from '${MACHINE}';
export default async function (ctx) {
  const home = ctx.file('${W}/s13/home.rom'), ex = ctx.file('${W}/s13/ex.rom'), patched = ctx.derived(home);
  patched[0x3FFF] ^= 0xFF;
  for (const h of [home, patched]) { const m = ctx.machine('plain', { home: h, ex }); runFrames(m, 40); ctx.release(m); }
  return { pass: true, detail: 'a file image and a derived one' };
}
`);
      const r13 = await proc(u), st13 = r13.status === 'PASS' ? loadState(u.id) : null;
      check(13, 'the state marks the derived image with its source file and saves the unit ms', st13 !== null && st13.images['home#1']?.from === `${W}/s13/home.rom` && st13.images['home#1'].src === null && st13.ms > 0, st13 ? JSON.stringify(st13.images['home#1']) : r13.text);
      if (st13) {
        let v = verdict(u);
        check(13, 'nothing changed: SKIP', v.run === false, v.reason);
        for (const at of [0, 0x3FFF]) {   // a byte the machines run, and the byte the patch changes
          flip(`${W}/s13/home.rom`, at); v = verdict(u);
          check(13, `the source file changed at $${at.toString(16)}: RUN`, v.run === true && /input changed: file .*s13.home\.rom/.test(v.reason), v.reason);
          flip(`${W}/s13/home.rom`, at);
        }
        const bare = { ...st13, inputs: st13.inputs.filter((s) => s.path !== `${W}/s13/home.rom`) };
        resetCaches(); v = decide(bare, currentOf(u));
        check(13, 'a derived image whose source is not a recorded file input: RUN (as before)', v.run === true && /home#1 has no file source/.test(v.reason), v.reason);
      }
    }

    // (b) the real symbols: a HOME byte read only by the shim's copy loop gives SKIP; a byte Leap's code reads through slot 0 gives RUN (P0.3 step 9, real shim)
    const lsym = (n) => { const t = readFileSync(abs('out/build/home.sym'), 'utf8').match(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm')); return t ? parseInt(t[1], 16) : null; };
    const cs = lsym('SHIM_COPY_START'), ce = lsym('SHIM_COPY_END');
    check(11, 'the build\'s home.sym has SHIM_COPY_START and SHIM_COPY_END', cs !== null && ce === cs + 2, `${cs} ${ce}`);
    if (cs !== null) {
      for (const [f, to] of [['home.rom', 'out/build/leapnext-0.rom'], ['ex.rom', 'out/build/leapnext-1.rom'], ['banks.bin', 'out/build/leapnext-banks.bin']]) copy(to, `${W}/s11/${f}`);
      const boot = (name, loop) => unitOf(name, `
import { runUntil } from '${MACHINE}';
export default async function (ctx) {
  const m = ctx.machine('full', { images: 'dir:${W}/s11'${loop ? `, copyLoop: { start: ${cs}, end: ${ce} }` : ''} });
  const r = runUntil(m, [0x100], { maxInstr: 20000 });
  for (let i = 0; i < 30; i++) m.stepInstruction();
  return { pass: r.status === 'HIT', detail: r.status + ' after ' + r.instr };
}
`);
      const withLoop = await proc(boot('shimloop', true)), noLoop = await proc(boot('shimnoloop', false));
      check(11, 'the real-shim boot units ran', withLoop.status === 'PASS' && noLoop.status === 'PASS', `${withLoop.status} ${noLoop.status}`);
      if (withLoop.status === 'PASS' && noLoop.status === 'PASS') {
        const fpL = fpOf({ id: 'selftest:shimloop' }, 'home'), fpN = fpOf({ id: 'selftest:shimnoloop' }, 'home');
        check(11, 'with the copy loop declared, HOME $1500 (read only by the loop) is not in the footprint; $0100 (run through slot 0 after the shim) is', !inRuns(fpL, 0x1500) && inRuns(fpL, 0x100) && inRuns(fpL, 0x0003), JSON.stringify(fpL.slice(0, 6)));
        check(11, 'without it, the loop reads all of $0000-$1FFF', inRuns(fpN, 0x1500) && inRuns(fpN, 0x1FFF), JSON.stringify(fpN.slice(0, 4)));
        flip(`${W}/s11/home.rom`, 0x1500); v = verdict({ id: 'selftest:shimloop', file: `${W}/units/shimloop.mjs` });
        check(11, 'a byte only the copy loop reads ($1500): SKIP', v.run === false, v.reason);
        v = verdict({ id: 'selftest:shimnoloop', file: `${W}/units/shimnoloop.mjs` });
        check(11, 'the same byte without the copy-loop rule: RUN', v.run === true && /^home\+\$1500 changed/.test(v.reason), v.reason);
        flip(`${W}/s11/home.rom`, 0x1500);
        flip(`${W}/s11/home.rom`, 0x0100); v = verdict({ id: 'selftest:shimloop', file: `${W}/units/shimloop.mjs` });
        check(11, 'a byte Leap\'s code runs through slot 0 after the shim ($0100): RUN', v.run === true && /^home\+\$0100 changed/.test(v.reason), v.reason);
        flip(`${W}/s11/home.rom`, 0x0100);
        check(11, 'both restored: SKIP', verdict({ id: 'selftest:shimloop', file: `${W}/units/shimloop.mjs` }).run === false);
      }
    }

    // (c) the $0055 fetch count: a second watcher on the bus (not the footprint wrapper); it counts fetches at $0055 and nothing else
    {
      const c = makeCtx('selftest:f55'), m = c.ctx.machine('full', { images: 'leap', banks: c.ctx.file('out/build/leapnext-banks.bin') }), st = m.cpu.state, k = () => c.rec.machines[0].counts.f55;
      st.pc = 0x55; m.stepInstruction(); const one = k();
      st.pc = 0x56; m.stepInstruction(); const still = k();
      st.pc = 0x55; m.stepInstruction(); const two = k();
      const pc = makeCtx('selftest:f55plain'), mp = pc.ctx.machine('plain', { images: 'leap' });
      mp.cpu.state.pc = 0x55; mp.stepInstruction();
      check(11, 'the $0055 fetch counter counts a fetch at $0055 (1), not at $0056 (still 1), and again at $0055 (2); a machine with no doors has none', one === 1 && still === 1 && two === 2 && pc.rec.machines[0].counts.f55 === 0, `${one} ${still} ${two} ${pc.rec.machines[0].counts.f55}`);
    }
  } finally {
    for (const [k, e] of [['t', 'LN_TESTS_ROOT'], ['b', 'LN_BASELINE_DIR'], ['e', 'LN_EXPECTED_FILE'], ['l', 'LN_LIB_DIR']]) { if (saved[k] === undefined) delete process.env[e]; else process.env[e] = saved[k]; }
    resetCaches();
  }
  const failed = results.filter((x) => !x).length;
  console.log(`selftest: ${results.length - failed} checks passed, ${failed} failed`);
  return failed === 0;
}
