// P6.6b t1:p66-session-damage (docs/parts/P6.6.md 3.4, 6): damaged session files. After each failed LOAD ... ALL: the message, the program right, no session, no handle open, no Array Store, no data bank, and the free banks as after
// a load without variables (FREE() back).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { pressKeys, runFrames, runUntil, typeKeys, peek } from '../../tools/machine.mjs';
import { kit, lns, text, padded, latin, int, arr, num, sval, entry } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const files = {};
  let readHook = null;
  const k = kit(ctx, bad, { files: {}, onHost: (h) => { const read = h.read; h.read = (...a) => readHook?.() ?? read(...a); } });
  const { d, F, S, SY, m } = k;
  const put = (name, bytes) => d.put(name, bytes);
  const cell = (n) => peek(m, S(n))[0];
  const state = () => `${cell('MGR_FREE_CNT')}/${cell('MGR_ST_N')}/${cell('MGR_DATA_N')}`;
  const lines = ['x = 1', 's$ = "q"', 'DIM a(3)', 'DIM b(3,3)', 'DIM c$(2,4)', 'PRINT "ok"'];
  const src = (ls) => Buffer.concat(ls.map((l) => Buffer.from([(l.length + 1) & 255, (l.length + 1) >> 8, ...latin(l), 13]))).toString('latin1');
  put('REF.LNS', lns({ lines }));
  k.chk('LOAD "ref" ALL', 'NO VARIABLES');
  const ref = state();
  // the free banks with a program loaded and nothing else: per program (its source blocks)
  const refs = new Map();
  const refOf = (program) => { const key = program.join('\n'); if (!refs.has(key)) { put('R.LNS', lns({ lines: program })); k.chk('LOAD "r" ALL', 'NO VARIABLES'); refs.set(key, state()); } return refs.get(key); };
  // one case: the file, the message wanted, and the program that must be there after it
  let n = 0;
  const one = (tag, bytes, want = 'NO VARIABLES', program = lines) => {
    n++;
    const want0 = refOf(program);
    put('C.LNS', bytes);
    k.chk('LOAD "ref" ALL', 'NO VARIABLES');
    const t = k.cmd('LOAD "c" ALL');
    if (t !== want) bad.push(`${tag}: "${t}", wanted "${want}"`);
    if (F.prog().toString('latin1') !== src(program)) bad.push(`${tag}: the program is not right (${F.prog().length} B)`);
    if (cell('SESS_VALID') !== 0) bad.push(`${tag}: a session is left`);
    if (state() !== want0) bad.push(`${tag}: free/store/data ${state()}, wanted ${want0}`);
  };
  const el = (...b) => Buffer.from(b);
  const na = (dims, elems) => arr(2, dims, 5, elems);
  const three = [int(1), int(2), int(3)];
  const good = lns({ lines, store: [entry(2, 'kept', na([3], three))], vars: [num('x', int(5)), sval('s', 'hi'), entry(2, 'a', na([3], three))] });
  put('GOOD.LNS', good);
  k.chk('LOAD "good" ALL', 'LOADED');
  // ---- the store part ----
  const st = (tag, e) => one(`store: ${tag}`, lns({ lines, store: [e] }));
  for (const kind of [0, 1, 4]) st(`kind ${kind}`, entry(kind, 'k', na([3], three)));
  st('name length 0', entry(2, '', na([3], three)));
  st('name length 32', entry(2, 'n'.repeat(32), na([3], three)));
  const h = (i, v) => { const b = Buffer.from(na([3], three)); b[i] = v; return entry(2, 'k', b); };
  st('magic', h(0, 0x4D)); st('kind of the image', h(4, 3)); st('0 dimensions', h(5, 0)); st('5 dimensions', h(5, 5)); st('size 0', h(6, 0)); st('size negative', h(7, 0x80)); st('element bytes 4', h(8, 4));
  st('string array of 2 dimensions', entry(3, 'k', arr(3, [2, 2], 4, [])));
  st('string width 1', entry(3, 'k', arr(3, [2], 1, [])));
  st('string longer than its width', entry(3, 'k', arr(3, [1], 4, [el(4, 65, 66, 67)])));
  st('a bad element', entry(2, 'k', na([3], [int(1), el(0, 0, 0, 0x80, 0), int(3)])));
  st('too many elements', entry(2, 'k', arr(2, [32767, 32767], 5, [])));
  st('more than memory', entry(2, 'k', arr(2, [2000, 100], 5, [])));
  one('flag 2', lns({ lines, flag: 2 }));
  // ---- the variables ----
  const va = (tag, ...e) => one(`variables: ${tag}`, lns({ lines, vars: e }));
  va('kind 4', entry(4, 'x', int(1)));
  va('name length 0', num('', int(1)));
  va('name length 32', num('n'.repeat(32), int(1)));
  va('a bad number', num('x', el(0, 7, 1, 0, 0)));
  va('a minus zero decimal', num('x', el(0, 0xFF, 0, 0, 1)));
  va('an array of other dimensions', entry(2, 'a', na([2, 2], [int(1), int(2), int(3), int(4)])));
  va('an array given twice (M4)', entry(2, 'a', na([3], three)), entry(2, 'a', na([3], three)));
  va('a bad record in an array', entry(2, 'a', na([3], [int(1), el(0, 7, 1, 0, 0), int(3)])));
  va('more than memory', entry(2, 'b', arr(2, [3000, 100], 5, [])));
  va('an unknown array cut short (L5)', entry(2, 'ghost', na([50], three)));
  va('an unknown array with a bad header (L5)', entry(2, 'ghost', arr(2, [0], 5, [])));
  // ---- the session start fails (M2) ----
  one('M2: the program does not compile', lns({ lines: ['x = 1', 'PRINT ('], vars: [num('x', int(5))] }), 'NO VARIABLES', ['x = 1', 'PRINT (']);
  one('M2: a stored array of another shape', lns({ lines, store: [entry(2, 'a', na([2, 2], [int(1), int(2), int(3), int(4)]))], vars: [num('x', int(5))] }));
  const many = Array.from({ length: 2100 }, (_, i) => `v${i} = 1`);
  one('M2: no room for the variable tables', lns({ lines: many, vars: [num('v0', int(5))] }), 'NO VARIABLES', many);
  notes.push(`${n} damaged files: NO VARIABLES, the program there, no session, store, data bank or lost bank`);
  // ---- an array in the store and among the variables: the stored one wins (code review M1; it was NO VARIABLES under the plan review's M4) ----
  {
    put('C.LNS', lns({ lines, store: [entry(2, 'a', na([3], three))], vars: [entry(2, 'a', na([3], [int(7), int(8), int(9)])), num('x', int(5))] }));
    k.chk('LOAD "c" ALL', 'LOADED');
    F.type(':PRINT a(0); " "; a(1); " "; a(2); " "; x'); const got = F.rows().slice(0, 23).filter((x) => x).join(''); F.dismiss();
    if (!got.includes('1 2 3 5')) bad.push(`an array in the store and among the variables: ${got.slice(-40)}, wanted 1 2 3 5`);
    notes.push('an array in the store and among the variables: LOADED, the stored values, the records after it read');
  }
  // ---- a driver error in the variables is shown as it is, the program there, the rest empty (code review M2) ----
  {
    let fails = 0;
    // the variables run over several 256 B pieces (the first one is read with the store, before the session starts)
    put('C.LNS', lns({ lines, store: [entry(2, 'kept', na([3], three))], vars: [num('x', int(5)), entry(2, 'ghost', na([400], Array.from({ length: 400 }, () => int(4)))), sval('s', 'hi')] }));
    k.chk('LOAD "ref" ALL', 'NO VARIABLES');
    // 6 = the host's "failed" status (storage-part.js ERROR.failed; a unit may not import vendor/): the driver's error is 20 + status
    readHook = () => (cell('SESS_VALID') !== 0 ? (fails++, { error: 6 }) : null);
    const t = k.cmd('LOAD "c" ALL');
    readHook = null;
    if (!fails) bad.push('driver error set-up: no read in the variables failed');
    if (t !== 'RUNTIME ERROR 26') bad.push(`a read that fails in the variables: "${t}", wanted "RUNTIME ERROR 26"`);
    if (F.prog().toString('latin1') !== src(lines) || cell('SESS_VALID') !== 0 || state() !== ref) bad.push(`a read that fails: program, session or memory ${state()} wrong`);
    notes.push('a read that fails in the variables: RUNTIME ERROR 26, the program there, everything else back');
  }
  // ---- cut at every length ----
  {
    const whole = lns({ lines, store: [entry(2, 'kept', na([3], three))], vars: [num('x', int(5)), sval('s', 'hi'), entry(2, 'a', na([3], three))] });
    let cuts = 0;
    for (let len = 261; len < whole.length; len++) { one(`cut at ${len}`, whole.subarray(0, len)); cuts++; }
    for (const [len, want] of [[0, 'BAD FILE'], [3, 'BAD FILE'], [5, 'BAD FILE'], [100, 'BAD FILE'], [260, 'BAD FILE']]) {
      put('C.LNS', whole.subarray(0, len)); F.setProgram(['REM old']); const t = k.cmd('LOAD "c" ALL');
      if (t !== want || F.prog().toString('latin1') !== src(['REM old'])) bad.push(`cut at ${len}: "${t}", or the old program went`);
    }
    // text of two pieces cut in the second: as a failed LOAD, the empty program
    const long = Array.from({ length: 4 }, (_, i) => `REM ${i} ${'z'.repeat(120)}`);
    put('C.LNS', lns({ lines: long }).subarray(0, 300)); F.setProgram(['REM old']);
    const t = k.cmd('LOAD "c" ALL'); if (t !== 'BAD FILE' || F.prog().length !== 0) bad.push(`cut in the second piece of text: "${t}", ${F.prog().length} B of program`);
    notes.push(`cut at each of ${cuts} lengths after the text: NO VARIABLES; in the first piece the old program stays; in a later one it is empty`);
  }
  // ---- L2: the old store goes at the first good read, and a newer format releases it too ----
  {
    k.chk('LOAD "good" ALL', 'LOADED');
    if (cell('MGR_ST_N') === 0) bad.push('set-up: no store');
    put('C.LNS', lns({ lines, fmt: 2 }));
    k.chk('LOAD "c" ALL', 'NO VARIABLES');
    if (state() !== ref) bad.push(`a newer format: free/store/data ${state()}, wanted ${ref}`);
  }
  // ---- BREAK during the data ----
  {
    put('SLOW.LNS', lns({ lines, store: [entry(2, 'slow', na([8000], Array.from({ length: 8000 }, () => int(4))))] }));
    k.chk('LOAD "ref" ALL', 'NO VARIABLES');
    typeKeys(m, SY, [...latin('LOAD "slow" ALL'), 13], { maxInstr: 300_000_000 });
    let i = 0; while (cell('MGR_DATA_N') === 0 && i++ < 3_000_000) m.stepInstruction();
    if (i >= 3_000_000) bad.push('the large load never claimed its banks');
    pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
    if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('BREAK did not stop the load');
    pressKeys(m, [[0, 0], [7, 0]], false);
    const msg = F.row23(); F.dismiss();
    if (msg !== 'BREAK') bad.push(`BREAK during LOAD ALL: "${msg}"`);
    if (F.prog().toString('latin1') !== src(lines) || cell('SESS_VALID') !== 0 || state() !== ref || F.own() !== 0) bad.push(`BREAK: program, session, memory ${state()} or handle wrong`);
    notes.push('BREAK mid load: BREAK, the program there, everything else back');
  }
  // ---- the machine still works ----
  k.chk('LOAD "good" ALL', 'LOADED');
  F.type(':PRINT x; s$; a(2)'); const got = F.rows().slice(0, 23).filter((x) => x).join(''); F.dismiss();
  if (!got.includes('5hi3') || cell('MGR_ST_N') === 0) bad.push(`after all that, the good file: ${got.slice(-120)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') + (bad.length > 5 ? ` (+${bad.length - 5})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p66-session-damage');
