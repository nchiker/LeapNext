// P5.3 t2:p53-store-life (docs/parts/P5.3.md 1.3-1.4, 8; review M3, M5, L1): what the Array Store outlives, what releases it, error 65 at the bind sites and at DIM, and replacing an entry (compaction).
import { pathToFileURL } from 'node:url';
import { session, int, str, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

const nums = (n, at = 0) => Array.from({ length: n }, (_, i) => int(((i + at) % 30000) - 100));
const bas = (lines) => Uint8Array.from(Buffer.from(lines.map((l) => `${l}\r`).join(''), 'latin1'));

export default async function run(ctx) {
  const bad = [];
  const files = {
    'K.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]), 'S.ARR': lna(3, [2], 8, [str('abc', 8), str('de', 8)]), 'BIG.ARR': lna(2, [2000], 5, nums(2000)),
    'P2.BAS': bas(['IF 1 = 0 THEN', 'DIM k(3)', 'ENDIF', 'PRINT "p2 "; k(0)']),
    'DIMS.BAS': bas(['DIM k(2, 2)', 'PRINT "ran"']), 'WIDE.BAS': bas(['DIM s$(2, 9)', 'PRINT "ran"']), 'SIZE.BAS': bas(['PRINT "before"', 'DIM k(4)', 'PRINT "ran"']),
  };
  // ---- 1: survives RUN, an edit, undo, program LOAD, CLEAR, immediate statements; NEW releases it
  {
    const s = session(ctx, { files }), { F, out, run, key, store, check, byte, SY } = s;
    const must = (what, rows, text) => { if (!rows.includes(text)) bad.push(`${what}: ${JSON.stringify(rows.slice(-4))}, missing "${text}"`); const why = check(); if (why.length) bad.push(`${what}: ${why[0]}`); };
    const load = (n, a) => { const t = F.cmd(`LOAD "${n}" ARRAY ${a}`); if (t !== 'LOADED') bad.push(`LOAD ${n}: ${t}`); };
    load('K', 'k'); load('S', 's$'); load('BIG', 'b');
    F.setProgram(['DIM k(3)', 'DIM s$(2, 8)', 'k(0) = k(0) + 10', 'PRINT "v "; k(0); " "; s$(1)']);
    must('first RUN', run(), 'v 11 de');
    must('second RUN', run(), 'v 21 de');
    F.type('x = 1');
    must('after an edit, an immediate statement', out(':PRINT "i "; 7'), 'i 7');
    must('RUN after the edit', run(), 'v 31 de');
    key(SY.get('KEY_UNDO'));
    must('after undo', run(), 'v 41 de');
    out(':k(2) = 77');
    must('a write from an immediate statement', out(':PRINT "w "; k(2)'), 'w 77');
    if (F.cmd('LOAD "P2"') !== 'LOADED') bad.push('the program P2 did not load');
    must('after a program LOAD, read before DIM', run(), 'p2 41');
    F.type('NEW');
    if (store().length !== 0 || byte('MGR_ST_N') !== 0 || byte('MGR_DATA_N') !== 0) bad.push(`after NEW: ${byte('MGR_ST_N')} store banks, ${byte('MGR_DATA_N')} data banks`);
    { const why = check(); if (why.length) bad.push(`after NEW: ${why[0]}`); }
    F.setProgram(['DIM k(3)', 'PRINT "n "; k(0)']);
    must('after NEW the array is fresh', run(), 'n 0');
    // CLEAR right after a large array and a run array were used (L1): the stored ones are bound again, the others gone
    F.type('NEW');
    load('BIG', 'b'); load('K', 'k');
    F.setProgram(['DIM b(2000)', 'DIM k(3)', 'DIM r(2000)', 'r(1999) = 5', 'x = b(1999)', 'x = r(1999)', 'CLEAR', 'PRINT "c "; b(1999); " "; k(1)', 'PRINT r(0)']);
    const rows = run();
    must('CLEAR', rows, 'c 1899 2');
    if (rows.some((r) => r === '0')) bad.push('a run array survived CLEAR');
    ctx.release(s.m);
  }
  // ---- 2: error 65, at every bind site and at DIM
  {
    const s = session(ctx, { files }), { F, out, run, store, check } = s;
    const load = () => { for (const [n, a] of [['K', 'k'], ['S', 's$']]) if (F.cmd(`LOAD "${n}" ARRAY ${a}`) !== 'LOADED') bad.push(`LOAD ${n} failed`); };
    load();
    const image = () => JSON.stringify(store().map((e) => [e.name, e.dims, e.width, [...e.data]]));
    const before = image();
    const mismatch = (what, rows, printed) => {
      if (!rows.some((r) => r.startsWith('ARRAY SIZE MISMATCH'))) bad.push(`${what}: ${JSON.stringify(rows.slice(-4))}, want ARRAY SIZE MISMATCH`);
      if (rows.includes('ran') || rows.includes('1')) bad.push(`${what}: the statements ran`);
      if (printed && !rows.includes(printed)) bad.push(`${what}: "${printed}" was not printed before the DIM`);
      if (image() !== before) bad.push(`${what}: the store changed`);
      const why = check();
      if (why.length) bad.push(`${what}: ${why[0]}`);
    };
    for (const [p, printed] of [['DIMS'], ['WIDE'], ['SIZE', 'before']]) {
      if (F.cmd(`LOAD "${p}"`) !== 'LOADED') bad.push(`LOAD ${p} failed`);
      mismatch(`RUN ${p}`, run(), printed);
      if (!printed) mismatch(`an immediate statement starting the session of ${p}`, out(':PRINT 1'));
    }
    F.type('NEW'); load();
    mismatch('an immediate DIM of another shape', out(':DIM k(2, 2)'));
    F.setProgram(['IF 1 = 0 THEN', 'DIM k(3)', 'ENDIF']);
    if (!out(':PRINT "k "; k(1)').includes('k 2')) bad.push('after the mismatch the same shape does not bind');
    // a session statement refused at bind (M3): the session of the RUN keeps its tables
    F.type('NEW'); load();
    F.setProgram(['PRINT "go"']);
    if (!run().includes('go')) bad.push('the session program did not run');
    out(':x = 5');
    mismatch('a session statement DIM of another shape', out(':DIM k(2, 2)'));
    const kept = out(':PRINT x');
    if (!kept.includes('5') || s.byte('SESS_VALID') !== 1) bad.push(`after the mismatch the session lost its tables: ${JSON.stringify(kept.slice(-3))}, SESS_VALID ${s.byte('SESS_VALID')}`);
    out(':DIM k(3)'); out(':CLEAR');
    if (!out(':PRINT "c "; k(1); " "; x').includes('c 2 0') || s.byte('SESS_VALID') !== 1) bad.push('after the mismatch, DIM and CLEAR in the session do not bind the stored array again');
    ctx.release(s.m);
  }
  // ---- 3: replacing the middle entry, larger, smaller and of the same size (M5, L9); once also on 1,792K
  for (const memory of ['plus-512k', 'plus-1792k']) {
    const sizes = [3000, 100, 1500, 1500];
    const more = Object.fromEntries(sizes.map((n, i) => [`M${i}.ARR`, lna(2, [n], 5, nums(n, 1000 * (i + 1)))]));
    const s = session(ctx, { memory, files: { ...files, ...more, 'M.ARR': lna(2, [2000], 5, nums(2000, 7)), 'Z.ARR': lna(2, [1800], 5, nums(1800, 3)) } }), { F, store, check } = s;
    const load = (n, a) => { const t = F.cmd(`LOAD "${n}" ARRAY ${a}`); if (t !== 'LOADED') bad.push(`${memory} LOAD ${n}: ${t}`); };
    load('K', 'k'); load('M', 'm'); load('Z', 'z'); load('S', 's$');
    const others = () => store().filter((e) => e.name !== 'm').map((e) => `${e.name}:${e.dims}:${e.data.toString('hex')}`).join('|');
    const kept = others();
    let old = store();
    sizes.forEach((n, i) => {
      load(`M${i}`, 'm');
      const now = store(), m = now.find((e) => e.name === 'm'), end = now.at(-1).at + now.at(-1).size;
      const what = `${memory} m of ${n}`, want = Buffer.from(nums(n, 1000 * (i + 1)).flat());
      if (now.length !== 4) bad.push(`${what}: ${now.length} entries`);
      if (!m || m.dims[0] !== n || !m.data.equals(want)) bad.push(`${what}: its data is not the file's`);
      if (others() !== kept) bad.push(`${what}: another entry changed`);
      const order = now.map((e) => e.name).join(), expected = i === 3 ? old.map((e) => e.name).join() : 'k,z,s,m';
      if (order !== expected) bad.push(`${what}: order ${order}, want ${expected}`);
      if (s.byte('MGR_ST_N') !== Math.ceil(end / 8192)) bad.push(`${what}: ${s.byte('MGR_ST_N')} banks for an end of ${end}`);
      const why = check();
      if (why.length) bad.push(`${what}: ${why[0]}`);
      old = now;
    });
    ctx.release(s.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'the store outlives RUN, edit, undo, program LOAD, CLEAR and immediate statements and goes with NEW; error 65 at RUN, at a session start, at an immediate DIM and at DIM; replacing compacts (512K and 1,792K)' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p53-store-life');
