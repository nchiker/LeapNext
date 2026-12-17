// P6.5 t2:p65-thread (docs/parts/P6.5.md section 2, plan check fix 1): the open IF slots are threaded through the placeholders (IF_HEAD, bit 6 of a link's high byte marks the first slot of an IF).
//  (1) IF_HEAD is zero after a good compile; a compile error leaves it stale (non-zero: the IF was open) and the next compile clears it and compiles right;
//  (2) slots in other code banks: IFs whose bodies are over 8 KB of bytecode, so a cond slot is in bank n and is closed from bank n+1 (and an ELSEIF chain over the edge): every arm runs right;
//  (3) code bank ids of 128 or more (the 1,792K machine, banks 0-139 taken in the manager's bitmap): the bank byte of a slot is stored whole (bit 7 is not a mark: MGR_MAX_BANKS is 224), the program runs right.
// Control: the same program with its arms swapped shows the other text (the check is not vacuous).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { peek, poke } from '../../tools/machine.mjs';


export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], notes = [], rowsOf = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');
  const one = (lines) => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 600_000_000, packages: [], tags: [] }, 'run');
  // (2) other banks
  const FILL = Array.from({ length: 1400 }, (_, i) => `q = ${i}`);
  const p2 = (x) => [`x = ${x}`, 'IF x = 1 THEN', 'PRINT "A"', ...FILL, 'ELSEIF x = 2 THEN', 'PRINT "B"', ...FILL, 'ELSEIF x = 3 THEN', 'PRINT "C"', 'ELSE', 'PRINT "D"', 'ENDIF', 'PRINT "E"'];
  let banks = 0;
  for (const [x, want] of [[1, 'A|E'], [2, 'B|E'], [3, 'C|E'], [9, 'D|E']]) {
    const r = one(p2(x));
    banks = Math.max(banks, r.t3c.codeBanks);
    if (r.t3c.ce !== 0 || r.t3r.ve !== 0 || rowsOf(r) !== want) bad.push(`x = ${x}: ce ${r.t3c.ce} ve ${r.t3r.ve} shows "${rowsOf(r)}", wanted "${want}"`);
  }
  if (banks < 3) bad.push(`only ${banks} code banks: the slots do not cross a bank edge`);
  const sw = one(p2(1).map((l) => (l === 'PRINT "A"' ? 'PRINT "Z"' : l)));
  if (rowsOf(sw) !== 'Z|E') bad.push(`control: shows "${rowsOf(sw)}", wanted "Z|E"`);
  notes.push(`4 programs over ${banks} code banks run every arm`);
  // (1) the IF_HEAD cell
  const B3 = ctx.syms('build-bank3'), HEAD = B3.get('IF_HEAD');
  const s = session(ctx), { F, m } = s, head = () => Array.from(peek(m, HEAD, 3));
  F.type(':PRINT 1'); F.dismiss();
  if (head().some((b) => b !== 0)) bad.push(`IF_HEAD after a good compile: ${head()}`);
  F.type(':IF 1 THEN : IF 2 THEN : PRINT 1'); F.dismiss();
  const stale = head();
  if (!stale.some((b) => b !== 0)) bad.push('IF_HEAD is zero after a compile error inside two open IFs (the check is vacuous)');
  F.type(':IF 0 THEN : PRINT 1 : ELSEIF 1 THEN : PRINT 2 : ENDIF'); const rows = F.rows().map((x) => x.trim()).filter(Boolean); F.dismiss();
  if (head().some((b) => b !== 0) || !rows.includes('2')) bad.push(`after the error: IF_HEAD ${head()}, rows ${JSON.stringify(rows.slice(0, 3))}`);
  notes.push(`IF_HEAD zero after a good compile, stale ${stale.join('.')} after an error, zero again after the next`);
  // (3) bank ids of 128 or more
  const h = session(ctx, { memory: 'plus-1792k' }), { SY } = h, MB = SY.get('MGR_BITMAP'), MF = SY.get('MGR_FREE_CNT');
  const bm = Array.from(peek(h.m, MB, 28));
  let cleared = 0;
  for (let b = 0; b < 140; b++) if (bm[b >> 3] & (1 << (b & 7))) { bm[b >> 3] &= ~(1 << (b & 7)); cleared++; }
  poke(h.m, MB, bm); poke(h.m, MF, [peek(h.m, MF)[0] - cleared]);
  h.F.setProgram(p2(2));
  const got = h.run().join('|'), head2 = peek(h.m, B3.get('CODE_HEAD'))[0];
  if (head2 < 128) bad.push(`the head code bank is ${head2}, not 128 or more (the manager's bitmap poke did not take)`);
  if (got !== 'B|E') bad.push(`bank ids from ${head2}: shows "${got}", wanted "B|E"`);
  notes.push(`code banks from id ${head2} (bit 7 of the bank byte set) run right`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-thread');
