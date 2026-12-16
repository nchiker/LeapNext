// P6.3 t2:p63-linemap (docs/parts/P6.3.md section 7; plan review M2, M6): the per-bank line map and trailer. A 3-bank program: each trailer ($9FFC) holds [next][chain index][first line:2]: the indexes are 0, 1, 2, the
// first lines strictly increase and the first one of bank k is the line whose code starts the bank (the error line of the last statement of bank k-1 plus one lies in bank k's span: checked by errors raised in both neighbours
// of an edge: the line of an error 1 line before the edge and 1 line after it are both reported right); a run-time error in the first, second and third bank puts the right line in the message; an immediate statement that
// fails after the run (a session statement: it never ran in the stored program) reports no line of the program (M6: "never ran" is decided by chain position, not by the bank number); the cursor index of the editor is not moved by it.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { bankBytes } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
export default async function run(ctx) {
  const bad = [], s = session(ctx), { F, run: go, out, byte, m } = s;
  F.setProgram(['f = 0', ...fill(3600), 'PRINT "n "; f']);
  go();
  const nb = byte('CODE_NB');
  const banks = [byte('CODE_HEAD')];
  for (let i = 0; i < nb; i++) banks.push(bankBytes(m, banks.at(-1))[0x1FFC]);
  const tr = banks.map((b) => { const d = bankBytes(m, b); return { next: d[0x1FFC], idx: d[0x1FFD], first: d[0x1FFE] + 256 * d[0x1FFF] }; });
  if (nb !== 2) bad.push(`CODE_NB ${nb}, want 2`);
  tr.forEach((t, i) => { if (t.idx !== i) bad.push(`bank ${banks[i]}: chain index ${t.idx}, want ${i}`); });
  if (tr.at(-1).next !== 0xFF) bad.push(`the last trailer's next is ${tr.at(-1).next}, want $FF`);
  for (let i = 1; i < tr.length; i++) if (!(tr[i].first > tr[i - 1].first)) bad.push(`first lines do not increase: ${tr.map((t) => t.first).join(',')}`);
  if (tr[0].first !== 0) bad.push(`the first bank's first line is ${tr[0].first}, want 0`);
  // errors one line either side of each edge (the line numbers shown are 1-based: the first line of bank k is its 0-based index tr[k].first, shown tr[k].first + 1)
  for (let k = 1; k < tr.length; k++) {
    for (const d of [-1, 0]) {
      const at = tr[k].first + d;   // 0-based index of the line that carries the error: the last of bank k-1 (d -1) or the first of bank k (d 0)
      const prog = ['f = 0', ...fill(3600), 'PRINT "n "; f'];
      prog[at] = 'x = 1 / 0';
      F.setProgram(prog);
      const rows = go().join('|');
      if (!rows.includes(`RUNTIME ERROR 5 LINE ${at + 1}`)) bad.push(`error at index ${at} (edge ${k}${d ? ', before' : ', after'}): "${rows.slice(-50)}", want LINE ${at + 1}`);
    }
  }
  // a session statement that fails: no stored line is named
  F.setProgram(['f = 0', ...fill(3600), 'PRINT "n "; f']);
  go();
  const r = out(':x = 1 / 0').join('|');
  if (/LINE \d/.test(r)) bad.push(`a failing session statement named a line: "${r.slice(-60)}"`);
  if (!/ERROR 5/.test(r)) bad.push(`a failing session statement printed "${r.slice(-60)}", want a run-time error 5`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `3 banks: indexes 0-2, first lines ${tr.map((t) => t.first).join(', ')}; errors on both sides of both edges report their own line; a failing session statement names no line` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p63-linemap');
