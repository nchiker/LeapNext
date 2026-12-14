// P4.10 t2:p410-errline: a compile error in the stored program shows the failing line at once, with "LINE n" at column 51 of the status row; the next key is not typed.
// A typed statement's own error shows no "LINE n"; a run-time error shows it after the message (P4.11).
import { pathToFileURL } from 'node:url';
import { editorText, fileKit, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY');
  let m;
  const go = () => { if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 400_000_000 }); go(); };
  const type = (s) => key(...Buffer.from(s, 'latin1'), 13);
  const fresh = (lines) => { m = ctx.machine('full', { images: 'build' }); go(); for (const l of lines) type(l); };
  const index = () => { const b = peek(m, S('CUR_EDIT_INDEX'), 2); return b[0] | (b[1] << 8); };
  const filler = Array.from({ length: 30 }, (_, i) => `a = ${i}`);
  const CASES = [
    ['bad line 2 of 32, off screen', ['b = 1', 'c = )', ...filler], 1],
    ['bad line near the end, on screen', [...filler, 'c = )', 'b = 1'], 30],
    ['missing NEXT: the FOR line', ['for i = 1 to 3', 'a = i'], 0],
    ['missing ENDIF, found at end of source', ['if 1 > 0 then', 'a = 1'], 2],
  ];
  for (const [name, lines, at] of CASES) {
    fresh(lines);
    type('run');
    const t = editorText(m), row = t[23];
    if (!row.startsWith('SYNTAX ERROR ')) bad.push(`${name}: message "${row}"`);
    if (row.slice(51, 61).trimEnd() !== `LINE ${at + 1}`) bad.push(`${name}: line text "${row.slice(51)}", want LINE ${at + 1}`);
    if (lines[at] !== undefined && !t.slice(0, 23).some((r) => r.trimEnd() === lines[at])) bad.push(`${name}: the bad line is not on screen before a key`);
    if (index() !== at) bad.push(`${name}: index ${index()} at the message, want ${at}`);
    key(32);
    const after = editorText(m);
    if (index() !== at) bad.push(`${name}: index ${index()} after the key, want ${at}`);
    if (!after[23].startsWith(`LINE ${at + 1}/${lines.length}`) || !after[23].trimEnd().endsWith('COL 1')) bad.push(`${name}: status "${after[23]}"`);
    if (lines[at] !== undefined && !after.slice(0, 23).some((r) => r.trimEnd() === lines[at])) bad.push(`${name}: the line changed after the key`);
    notes.push(`${name}: LINE ${at + 1}`);
  }
  // a typed statement's own compile error, and a run-time error: no line number
  fresh(['a = 1']);
  type(':PRINT )');
  if (!/^SYNTAX ERROR \d+$/.test(editorText(m)[23].trimEnd())) bad.push(`typed statement: row 23 "${editorText(m)[23]}"`);
  fresh(['print 1/0']);
  type('run');
  if (peek(m, S('V2_MSG_LINE'), 1)[0] !== 0) bad.push('run-time error: the line flag is set');
  const rt = fileKit(m, SY).row23();
  if (rt.trimEnd() !== 'RUNTIME ERROR 5 LINE 1') bad.push(`run-time error: row 23 "${rt}"`);   // P4.11
  notes.push(`run-time: "${rt.trim()}"`);
  // F1 runs the stored program through the same path as the typed word
  fresh(['b = 1', 'c = )', ...filler]);
  key(S('KEY_F1'));
  const f1 = editorText(m);
  if (!f1[23].startsWith('SYNTAX ERROR ') || f1[23].slice(51, 61).trimEnd() !== 'LINE 2' || index() !== 1) bad.push(`F1: row 23 "${f1[23]}", index ${index()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p410-errline');
