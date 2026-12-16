// P6.1 t1:p61-split-merge (docs/parts/P6.1.md 2.4, plan review H1): the ROM's own SRC_E_PUT/INS/DEL against a model of the program. The invariant "every adjacent pair of blocks holds more than 7,926 B" after every operation
// of a seeded churn; at most two merges (two blocks fewer) in one edit; a fill to exactly 8,184 B and one byte more (an append starts a block, an insert splits); records of 3 B and 258 B; the front-to-back and
// back-to-front shrink sequences of the plan review (block count after each step within the bound 2 x bytes / 7,926 + 1); 200,000 B of 255-character lines needs at most 51 blocks after a scripted churn; the 32,767-line cap.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { rig, lcg, lineOf, CAP, MERGE_MAX } from '../lib/p61.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { op } = R;
  let model = [];
  const chk = (tag, o = {}) => { for (const w of R.check(model, o).bad.slice(0, 2)) bad.push(`${tag}: ${w}`); return R.check(model, { pair: false }); };
  const u = (i, len = 255) => ('REM ' + String(i).padStart(5, '0')).padEnd(len, 'x');
  const bound = (bytes) => Math.floor(2 * bytes / (MERGE_MAX)) + 1;
  const put = (i, t) => { if (op.put(i, t)) return false; model[i] = t; if (i === model.length) { /* appended */ } return true; };
  const append = (t) => { if (op.put(model.length, t)) return false; model.push(t); return true; };
  const ins = (i, t) => { if (op.ins(i, t)) return false; model.splice(i, 0, t); return true; };
  const del = (i) => { if (op.del(i)) return false; model.splice(i, 1); return true; };

  // 1. exactly full: 31 records of 258 B (7,998) + one of 186 B = 8,184
  for (let i = 0; i < 31; i++) append(lineOf(255, i));
  append(lineOf(183, 0));
  let c = chk('exactly full');
  if (c.n !== 1 || c.bytes !== CAP) bad.push(`exactly full: ${c.n} block(s), ${c.bytes} B (want 1 block of ${CAP})`);
  append('A');   // 4 B: no room -> a new block by append, no split
  c = chk('one past full (append)');
  if (c.n !== 2) bad.push(`an append past a full block: ${c.n} blocks, want 2`);
  if (op.get(32).text !== 'A') bad.push('the appended record is not the last');
  // an insert into the full first block splits it
  ins(5, lineOf(100, 1)); c = chk('insert into a full block');
  if (c.n !== 3 && c.n !== 2) bad.push(`insert into a full block: ${c.n} blocks`);
  notes.push('full to 8,184 exactly; an append past it opens a block; an insert splits');

  // 2. the churn: seeded, sizes 0-255 (3 to 258 B), inserts, replaces, deletes; blocks counted per edit
  const rnd = lcg(61);
  model = []; op.free(); chk('after free');
  let maxDrop = 0, ops = 0, minB = 99, maxN = 0;
  for (let i = 0; i < 700 && bad.length < 3; i++) {
    const k = rnd(10), len = rnd(5) === 0 ? rnd(256) : 150 + rnd(106), t = lineOf(Math.max(4, len), rnd(26)).slice(0, 255) + (len < 4 ? '' : '');
    const before = R.check(model, { pair: false }).n;
    if (k < 4 || model.length < 3) ins(rnd(model.length + 1), len < 4 ? '' : t);
    else if (k < 6) put(rnd(model.length), len < 4 ? '' : t);
    else if (k < 7) append(t);
    else del(rnd(model.length));
    c = chk(`churn ${i}`); ops++;
    maxDrop = Math.max(maxDrop, before - c.n); maxN = Math.max(maxN, c.n);
    if (c.n > bound(c.bytes)) bad.push(`churn ${i}: ${c.n} blocks for ${c.bytes} B (bound ${bound(c.bytes)})`);
  }
  if (maxDrop > 2) bad.push(`an edit freed ${maxDrop} blocks (at most two merges)`);
  notes.push(`${ops} seeded edits against the model, pair invariant after each, at most ${maxDrop} blocks freed by one edit, peak ${maxN} blocks`);

  // 3. 3 B and 258 B records
  model = []; op.free();
  for (let i = 0; i < 40; i++) append(i % 2 ? '' : lineOf(255, i));
  for (let i = 0; i < 20; i++) ins(rnd(model.length + 1), i % 2 ? '' : lineOf(255, i));
  chk('3 B and 258 B records');

  // 4. shrink sequences: 25 full blocks of 255-character lines (200,000 B), then delete all but one line of each block, front to back / back to front
  for (const dir of ['front to back', 'back to front']) {
    model = []; op.free();
    for (let i = 0; i < 780; i++) append(u(i));
    c = chk(`${dir}: LOAD`);
    if (c.n > 26) bad.push(`${dir}: 200K loads into ${c.n} blocks (want <= 26)`);
    const per = 31;   // 258 B records: 31 to a block
    const starts = []; for (let b = 0; b < c.n; b++) starts.push(b * per);
    const seq = dir === 'front to back' ? [...Array(c.n).keys()] : [...Array(c.n).keys()].reverse();
    for (const b of seq) {
      // delete the lines of that block except its first: indexes shift as lines go, so address by the line text
      const first = starts[b], keep = u(first);
      for (let n = 0; n < per - 1; n++) { const at = model.findIndex((l, ix) => ix >= 0 && l !== keep && l === u(first + 1 + n)); if (at >= 0) del(at); }
      c = chk(`${dir}: block ${b} shrunk`);
      if (c.n > bound(c.bytes)) bad.push(`${dir}: ${c.n} blocks for ${c.bytes} B after block ${b} (bound ${bound(c.bytes)})`);
    }
    notes.push(`${dir}: 200K shrunk to ${model.length} lines in ${c.n} blocks (bound ${bound(c.bytes)})`);
  }

  // 5. 200,000 B after churn needs at most 51 blocks
  model = []; op.free();
  for (let i = 0; i < 780; i++) append(u(i));
  for (let i = 0; i < 300; i++) { const j = rnd(model.length); if (rnd(2)) { del(j); ins(rnd(model.length + 1), u(i)); } else { put(j, u(10000 + i, 100 + rnd(155))); } }
  c = chk('200K churn');
  if (c.n > 51) bad.push(`200K after churn: ${c.n} blocks (want <= 51)`);
  notes.push(`200K after 300 churn edits: ${c.n} blocks (<= 51)`);

  // 6. the cap: 32,767 lines, then a refusal (blank lines are 3 B records: 2,728 to a block)
  model = []; op.free();
  let n = 0; while (n < 32767 && append('')) n++;
  c = R.check(model, { pair: true });
  for (const w of c.bad.slice(0, 2)) bad.push(`cap: ${w}`);
  if (n !== 32767) bad.push(`cap: ${n} lines stored before a refusal`);
  if (!op.put(32767, 'x') ) bad.push('cap: the 32,768th line was accepted');
  if (R.check(model, { pair: true }).bad.length) bad.push('cap: a refused line changed the chain');
  notes.push('32,767 lines, the next refused, chain unchanged');

  // 7. code review H2: a split must keep the pair invariant on its left side too. 93 lines of 255 characters (three blocks of 7,998 B), delete 19 at index 31 (block 1: 3,096 B), then insert a 255-character line
  // at index 43 (the first record of block 2: the left half is beside the weak block 1); the mirror cases insert inside block 2 (so the edit lands in the left half, then in the right half). Before the fix the pair (3,096 + 4,386) stayed split.
  for (const at of [43, 44, 50, 58, 62]) {
    model = []; op.free();
    for (let i = 0; i < 93; i++) append(u(i));
    c = chk(`H2 setup (${at})`);
    if (c.n !== 3) bad.push(`H2 setup: ${c.n} blocks, want 3`);
    for (let i = 0; i < 19; i++) del(31);
    c = chk(`H2 after the deletes (${at})`);
    if (!ins(at, u(900 + at))) bad.push(`H2: the insert at ${at} was refused`);
    c = chk(`H2 insert at ${at}`);
    if (c.n > bound(c.bytes)) bad.push(`H2 insert at ${at}: ${c.n} blocks for ${c.bytes} B`);
  }
  notes.push('H2: 93 lines of 255 characters, 19 deleted at 31, an insert at 43, 44, 50, 58 and 62: the pair invariant (and the text) holds after each');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p61-split-merge');
