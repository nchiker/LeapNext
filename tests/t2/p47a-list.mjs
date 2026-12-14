// P4.7a t2:p47a-list: LIST at 64 columns: a long line wraps at 64, keywords upper case, a page is rows 0-22, a key gives the next page, BREAK ends the listing at a page end.
import { pathToFileURL } from 'node:url';
import { fileKit, editorText, chipState, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY');
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const prog = Array.from({ length: 40 }, (_, i) => `print "line ${i + 10}" : print "${'q'.repeat(50)}"`);
  F.setProgram(prog);
  const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  keys([...Buffer.from('LIST', 'latin1'), 13]);
  const p1 = editorText(m);
  const whole = `PRINT "line 10" : PRINT "${'q'.repeat(50)}"`;             // 75 characters: a word break would be at the space before the last string
  if (chipState(m).mode !== 4) bad.push(`LIST is in mode ${chipState(m).mode}`);
  if (p1[0] !== whole.slice(0, whole.lastIndexOf(' ')) || p1[1] !== whole.slice(whole.lastIndexOf(' ') + 1)) bad.push(`page 1 rows 0, 1: ${JSON.stringify(p1.slice(0, 2))}`);
  if (p1[21] === '' || p1[22] !== '' || p1[23] !== '') bad.push(`page 1 is not lines 10-20 on rows 0-21 (P4.7c: a line that would cross row 23 moves whole): ${JSON.stringify(p1.slice(21))}`);
  keys([13]);
  const p2 = editorText(m);
  // P4.7c: line 21 does not fit on row 22, so page 2 starts with it
  if (p2[0] !== 'PRINT "line 21" : PRINT' || p2[1] !== `"${'q'.repeat(50)}"` || p2[2] !== 'PRINT "line 22" : PRINT') bad.push(`page 2 rows 0-2: ${JSON.stringify(p2.slice(0, 3))}`);
  keys([S('KEY_BREAK')]);
  const after = editorText(m);
  if (!/^LINE \d+\/40/.test(after[23])) bad.push(`after BREAK row 23 reads ${JSON.stringify(after[23])} (the editor is back)`);
  notes.push('LIST in mode 4: 64-column word wrap, upper-case keywords, a page of rows 0-22, the next page on a key, BREAK back to the editor');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47a-list');
