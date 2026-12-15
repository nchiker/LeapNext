// P5.3 t2:p53-arr-errors (docs/parts/P5.3.md 1.5, 8; review M2): a SAVE or LOAD that fails says why and changes neither the store nor, before the release step, the session's arrays.
import { pathToFileURL } from 'node:url';
import { pressKeys, runFrames, runUntil, typeKeys, partHandle, peek } from '../../tools/machine.mjs';
import { session, int, str, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const good = lna(2, [3], 5, [int(1), int(2), int(3)]), patch = (i, v) => { const b = Uint8Array.from(good); b[i] = v; return b; };
  const elem = (bytes) => lna(2, [3], 5, [int(1), bytes, int(3)]);
  const files = {
    'G.ARR': good, 'MAGIC.ARR': patch(3, 50), 'KIND.ARR': lna(3, [3], 5, [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]), 'SHORT.ARR': good.slice(0, good.length - 1), 'LONG.ARR': Uint8Array.from([...good, 0]),
    'DIMS.ARR': patch(5, 5), 'ZERO.ARR': patch(6, 0), 'WIDTH.ARR': patch(8, 4),
    'E1.ARR': elem([0, 0, 0, 0x80, 0]), 'E2.ARR': elem([0, 0xFF, 1, 0, 0]), 'E3.ARR': elem([0, 0xFF, 0, 0, 1]), 'E4.ARR': elem([0, 7, 1, 0, 0]),
    // string elements (load as s$): len = width, and (P5.4: a string holds 255, so a record of 32 in width 40 loads; t2:p54-strarr-width) a length over the width
    'LEN.ARR': lna(3, [2], 8, [[8, ...Buffer.from('abcdefg')], str('a', 8)]), 'LONGSTR.ARR': lna(3, [2], 40, [[255, ...new Array(39).fill(65)], str('a', 40)]),
    'HUGE.ARR': lna(2, [32767, 3], 5, []), 'SLOW.ARR': lna(2, [8000], 5, Array.from({ length: 8000 }, () => int(4))),
  };
  const s = session(ctx, { files, memory: 'plus-512k' });
  const { F, run, out, store, check, m, SY, S, d } = s;
  if (F.cmd('LOAD "G" ARRAY k') !== 'LOADED') bad.push('the good file did not load');
  F.setProgram(['DIM k(3)', 'DIM a(3)', 'a(2) = 42', 'PRINT "ran"']);
  if (run()[0] !== 'ran') bad.push('the program did not run');
  const image = () => JSON.stringify(store().map((e) => [e.name, e.at, e.size, [...e.data]]));
  const before = image();
  const same = (what, session) => {
    if (image() !== before) bad.push(`${what}: the store changed`);
    const why = check();
    if (why.length) bad.push(`${what}: ${why[0]}`);
    const got = out(':PRINT a(2); " "; k(1)');
    if (session && !got.includes('42 2')) bad.push(`${what}: the session's arrays changed: ${JSON.stringify(got.slice(-3))}`);
  };
  const expect = (line, msg, keeps = true) => {
    const got = F.cmd(line);
    if (got !== msg) bad.push(`${line}: "${got}", want "${msg}"`);
    same(line, keeps);
    if (!keeps) { if (run()[0] !== 'ran') bad.push(`after ${line} the program did not run`); }
  };
  expect('SAVE "n" ARRAY nothere', 'ARRAY NOT DIMD');
  if (d.get('N.ARR')) bad.push('a file was made for an array that is not DIM\'d');
  expect('LOAD "nofile" ARRAY k', 'RUNTIME ERROR 22');
  expect('VERIFY "g" ARRAY k', 'SYNTAX ERROR');
  for (const f of ['MAGIC', 'DIMS', 'ZERO', 'WIDTH']) expect(`LOAD "${f}" ARRAY k`, 'BAD FILE');
  expect('LOAD "KIND" ARRAY k', 'BAD FILE');
  // past the release step: the run arrays go, the store stays
  for (const f of ['SHORT', 'LONG', 'E1', 'E2', 'E3', 'E4']) expect(`LOAD "${f}" ARRAY k`, 'BAD FILE', false);
  for (const f of ['LEN', 'LONGSTR']) expect(`LOAD "${f}" ARRAY s$`, 'BAD FILE', false);
  expect('LOAD "HUGE" ARRAY k', 'OUT OF MEMORY', false);
  // BREAK during the data
  typeKeys(m, SY, [...Buffer.from('LOAD "SLOW" ARRAY k'), 13], { maxInstr: 300_000_000 });
  let n = 0;
  while (peek(m, S('MGR_DATA_N'))[0] === 0 && n++ < 3_000_000) m.stepInstruction();
  if (n >= 3_000_000) bad.push('the large LOAD never claimed its banks');
  pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('BREAK did not stop the LOAD');
  pressKeys(m, [[0, 0], [7, 0]], false);
  const msg = (F.rows()[23] ?? '').trim();
  F.dismiss();
  if (msg !== 'BREAK') bad.push(`BREAK during LOAD: "${msg}"`);
  same('BREAK', false);
  if (run()[0] !== 'ran') bad.push('after BREAK the program did not run');
  same('after all', true);
  // BREAK during a SAVE (a x100 host): no file is left, the handle is closed, the store and the session are unchanged
  {
    const t = session(ctx, { files: { 'K.ARR': good }, memory: 'plus-512k', slow: 1500 * 100 * 8 });
    if (t.F.cmd('LOAD "K" ARRAY k') !== 'LOADED') bad.push('SAVE BREAK: the set-up LOAD failed');
    const kept = JSON.stringify(t.store().map((e) => [e.name, [...e.data]]));
    t.F.setProgram(['DIM a(8000)', 'a(1) = 9', 'PRINT "ran"']);
    if (t.run()[0] !== 'ran') bad.push('SAVE BREAK: the program did not run');
    typeKeys(t.m, t.SY, [...Buffer.from('SAVE "z" ARRAY a'), 13], { maxInstr: 300_000_000 });
    runFrames(t.m, 20);
    if (partHandle(t.m, 3).state === 'closed') bad.push('SAVE BREAK: the SAVE was not under way');
    pressKeys(t.m, [[0, 0], [7, 0]], true); runFrames(t.m, 5);
    if (runUntil(t.m, [t.S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('BREAK did not stop the SAVE');
    pressKeys(t.m, [[0, 0], [7, 0]], false);
    const said = (t.F.rows()[23] ?? '').trim();
    t.F.dismiss();
    if (said !== 'BREAK') bad.push(`BREAK during SAVE: "${said}"`);
    if (t.d.get('Z.ARR')) bad.push(`SAVE BREAK: Z.ARR was left, ${t.d.get('Z.ARR').length} B`);
    if (partHandle(t.m, 3).state !== 'closed') bad.push('SAVE BREAK: handle 3 left open');
    if (JSON.stringify(t.store().map((e) => [e.name, [...e.data]])) !== kept) bad.push('SAVE BREAK: the store changed');
    const why = t.check();
    if (why.length) bad.push(`SAVE BREAK: ${why[0]}`);
    if (!t.out(':PRINT a(1)').includes('9')) bad.push('SAVE BREAK: the session\'s array changed');
    ctx.release(t.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'ARRAY NOT DIMD, a missing file, VERIFY, 13 bad files, OUT OF MEMORY, BREAK in LOAD and in SAVE: each message, the store byte for byte, the manager rebuilt, and the session kept before the release step' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p53-arr-errors');
