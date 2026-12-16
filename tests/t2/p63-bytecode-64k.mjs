// P6.3 t2:p63-bytecode-64k (docs/parts/P6.3.md section 7: the acceptance row's test): a program of at least 65,536 B of code (the code bytes are measured on a 1,000-line program and the filler count is sized from them;
// maps, trailers and far jumps are not counted) in about 10 code banks, with a forward GOTO across 3+ banks, a backward loop across a boundary, a PROC defined in the last bank and called from the first and from itself (recursion
// across banks), FOR with EXIT FOR across banks, an IF/ELSE block spanning edges, (the chains with nodes in several banks, a label and CALL from three banks and EXIT FOR from two, are in t2:p63-banks), a DEF FN called across a bank. It RUNs and prints known sums; CODE_NB is the chain length;
// a second RUN gives the same result with the same banks; NEW and an edit release them (the manager's bitmap agrees: free count back to the pre-run figure); a session statement after the run runs in the last bank.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { w16, typeKeys, runUntil } from '../../tools/machine.mjs';

const PER = 20;   // statements per filler line (fat lines keep the source under the editor's 400-page walk: about 700 lines hold 65 KB of code)
const fill = (n) => Array.from({ length: n }, () => Array(PER).fill('f = f + 1').join(' : '));

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, out, byte, S, m, SY } = s;
  const BIG = 4_000_000_000;   // the budget of a typed RUN of 20,000 lines (the kit's 200 M is for small programs)
  const iok = S('IO_READ_KEY');
  const go = () => {
    typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: BIG });
    if (runUntil(m, [iok], { maxInstr: BIG }).status !== 'HIT') throw new Error('no key wait after RUN');
    const rows = F.rows().map((r) => r.trim()).filter(Boolean);
    F.dismiss();
    for (let i = 0; i < 4; i++) s.key(SY.get('KEY_PAGE_DOWN'));
    return rows;
  };
  // the code bytes of one filler line, measured: EMIT_PTR after a one-bank program of 50 of them
  F.setProgram(['f = 0', ...fill(50), 'END']); go();
  const bpl = (w16(m, S('EMIT_PTR')) - 0x8000 - 10) / 50;
  if (!(bpl >= 40 && bpl <= 200)) bad.push(`a filler line of ${PER} statements compiles to ${bpl} B: out of the expected range`);
  const total = Math.ceil(65600 / bpl), K = Math.ceil(total / 11) + 1;   // 11 spans of K filler lines (K, 2K, K, K, K, K, K, 2K, K)
  const src = [
    'f = 0', 'n = 0', 'GOTO l1',                    // forward GOTO across the whole first block
    ...fill(K), 'l1:', 'GOTO l2',                   // a label chain: l2 is referenced from here (bank ~1)
    ...fill(2 * K), 'l2:', ...fill(K),
    'top:', 'n = n + 1', ...fill(K), 'IF n < 2 THEN GOTO top',   // backward loop over a boundary
    'FOR i = 1 TO 5', 'IF i > 1 THEN', 'EXIT FOR', 'ENDIF', ...fill(K), 'NEXT i',
    'IF f > 0 THEN', ...fill(K), 'ELSE', 'PRINT "bad"', 'ENDIF',
    'CALL a(3)', 'DEF FN d(x) = x * 2', ...fill(K),
    'PRINT "r "; f; " "; n; " "; i; " "; s; " "; FN d(21)', 'GOTO done',
    ...fill(2 * K), 'done:', 'END',
    'PROC a(n):', 's = s + n', 'IF n > 0 THEN', 'CALL a(n - 1)', 'ENDIF', ...fill(K), 'ENDP'];
  F.setProgram(src);
  const freeBefore = byte('MGR_FREE_CNT');   // the stored program's source blocks are claimed; the code banks are not yet
  let rows = go().join('|');
  const nb = byte('CODE_NB');
  // f: first block skipped (K), l1..: 2K skipped by GOTO l2, K after l2 once, K per loop pass x2, FOR: K once, IF: K, proc a(3): 4 calls x K
  // f: l2 block K + loop 2K + FOR K + IF K + the line after DEF FN K + 4 proc calls 4K = 10K filler lines of PER statements
  const wantF = 10 * K * PER;
  if (!rows.includes(`r ${wantF} 2 2 6 42`)) bad.push(`the 64K program printed "${rows.slice(-70)}", want "r ${wantF} 2 2 6 42"`);
  if (freeBefore - byte('MGR_FREE_CNT') < nb) bad.push(`the run claimed ${freeBefore - byte('MGR_FREE_CNT')} banks, fewer than the ${nb} code banks held beyond the first`);
  if (nb < 9) bad.push(`${nb} code banks beyond the first: a 65,536 B program needs about 9 or more`);
  const why = s.check(); if (why.length) bad.push(why[0]);
  const rows2 = go().join('|');
  if (!rows2.includes(`r ${wantF} 2 2 6 42`) || byte('CODE_NB') !== nb) bad.push(`second RUN: "${rows2.slice(-60)}", ${byte('CODE_NB')} banks, was ${nb}`);
  const r3 = out(':PRINT "z "; f - f + 5').at(-1);
  if (r3 !== 'z 5') bad.push(`a session statement after the run printed "${r3}"`);
  F.type('x = 1'); F.dismiss();
  if (byte('CODE_NB') !== 0) bad.push(`after an edit ${byte('CODE_NB')} code banks are held`);
  if (byte('MGR_FREE_CNT') < freeBefore - 1) bad.push(`after the edit ${byte('MGR_FREE_CNT')} banks are free, before the run ${freeBefore} (one more source block at most)`);
  const why2 = s.check(); if (why2.length) bad.push(`after the edit: ${why2[0]}`);
  notes.push(`${bpl} B a filler line, ${11 * K + 25} lines: about ${Math.round(11 * K * bpl)} B of code on ${nb + 1} banks; goto, label chain, loop, FOR/EXIT FOR, IF/ELSE, recursion across banks, DEF FN: sums right; a second RUN the same; an edit releases them (free ${freeBefore} before the run, ${byte('MGR_FREE_CNT')} after the edit)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p63-bytecode-64k');
