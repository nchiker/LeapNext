// P4.7a t2:p47a-status (H1): the status row in 64 columns at boot, after a second Enter (the editor return with the chip already in mode 4: no switch, no clear) and with a message: text from column 0, the bar to column 60, the swatches in columns 61-63.
import { pathToFileURL } from 'node:url';
import { editorText, chipWide, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY'), m = ctx.machine('full', { images: 'build' });
  const go = () => { if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const row = (what, text) => {
    const t = editorText(m)[23], w = chipWide(m);
    if (t !== text) bad.push(`${what}: row 23 "${t}", want "${text}"`);
    for (let c = 0; c < 61; c++) { const x = w.cell(23, c); if (x.ink !== 7 || x.paper !== 0 || x.flags !== 0) { bad.push(`${what}: column ${c} is not the bar (${x.ink}/${x.paper}/${x.flags})`); break; } }
    const sw = [61, 62, 63].map((c) => w.cell(23, c).paper).join(); if (sw !== '2,4,1') bad.push(`${what}: swatch papers ${sw}`);
    const cols = peek(m, S('TXT_COLS'), 1)[0]; if (cols !== 64) bad.push(`${what}: TXT_COLS ${cols}`);
  };
  row('boot', '2068 LEAP V3.0.0');
  type('a = 1'); row('after the first Enter', 'LINE 2/1'.padEnd(53) + 'COL 1');
  type('b = 2'); row('after the second Enter', 'LINE 3/2'.padEnd(53) + 'COL 1');
  if (editorText(m).slice(0, 2).join('|') !== 'a = 1|b = 2') bad.push(`rows 0, 1: ${JSON.stringify(editorText(m).slice(0, 2))}`);
  type(':PRINT )');
  if (!/^SYNTAX ERROR \d+$/.test(editorText(m)[23])) bad.push(`message: "${editorText(m)[23]}"`); else row('message', editorText(m)[23]);
  notes.push('the version at boot, LINE n/m after each Enter and a compile message, all on row 23 of 64 columns with the swatches in columns 61-63');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47a-status');
