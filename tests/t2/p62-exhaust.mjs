// P6.2 t2:p62-exhaust (note 6, plan review M5, D3, D14): the compile space runs out. Every bank above the floor but one is taken by a data claim; a program of 1,400 labels needs the second compile bank, which the
// manager refuses (the floor is never taken): compile error 62 (OUT OF MEMORY), no bank below the floor taken, the failed compile gave its bank back (M5) so an immediate DIM a(10) works, the editor still stores a
// line, FILL still claims its banks. Code 55 (bytecode over 8,192 B) is unchanged; codes 5 and 6 are raised by no compiler site (grep). The compile stack's cap (1,170 frames; the 1,171st gives carry, error 62, pointer unchanged) is checked on the rig in t1:p62-claims (L2: a
// 1,171st frame cannot be reached from source, the bytecode limit of 8 KB comes first); here the deepest nesting the bytecode allows compiles with no 62.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { labels, cs, claimData } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, run: go, out, k, m, S, byte } = s;
  F.setProgram([...labels(1400), 'PRINT "never"', 'END']);
  const left = byte('MGR_FREE_CNT') - byte('MGR_FLOOR') - 1;
  if (claimData(m, S, left) !== left) bad.push('the data claim failed');
  const before = byte('MGR_FREE_CNT');
  const rows = go();
  const msg = rows.join('|');
  if (!/OUT OF MEMORY/.test(msg)) bad.push(`RUN gave "${msg.slice(-80)}", want OUT OF MEMORY`);
  if (byte('COMPILE_ERROR_CODE') !== 62) bad.push(`compile error ${byte('COMPILE_ERROR_CODE')}, want 62`);
  if (byte('MGR_FREE_CNT') < byte('MGR_FLOOR')) bad.push('a bank below the floor was taken');
  if (byte('MGR_CSP_N') !== 0 || byte('MGR_FREE_CNT') !== before) bad.push(`after the 62 the compile banks were not given back (CSP_N ${byte('MGR_CSP_N')}, free ${byte('MGR_FREE_CNT')}, was ${before}) (M5)`);
  for (let i = 0; i < 90; i++) s.key(S('KEY_PAGE_DOWN'));   // the cursor to the end of the 1,400 lines, so that a typed line is a command
  const r3 = out(':DIM a(10): a(3) = 5: PRINT a(3)').at(-1);
  if (r3 !== '5') bad.push(`an immediate DIM after the 62 did not work: "${r3}"`);
  F.type('x = 1'); F.dismiss();
  const why = s.check(); if (why.length) bad.push(why[0]);
  if (s.byte('SESS_VALID') !== 0) notes.push('no session');
  // 55: bytecode over 8,192 B stays 55
  const s2 = session(ctx);
  s2.F.setProgram(Array.from({ length: 2600 }, (_, i) => `PRINT ${i % 9}`));
  s2.run();
  if (s2.byte('COMPILE_ERROR_CODE') !== 55) bad.push(`2,600 PRINT lines: compile error ${s2.byte('COMPILE_ERROR_CODE')}, want 55`);
  // deep nesting: as many nested FORs as the bytecode holds, no 62
  const s3 = session(ctx);
  s3.F.setProgram([...Array.from({ length: 700 }, () => 'FOR i = 1 TO 1'), 'PRINT 1', ...Array.from({ length: 700 }, () => 'NEXT i'), 'END']);
  s3.run();
  if (s3.byte('COMPILE_ERROR_CODE') === 62) bad.push('700 nested FORs gave 62');
  // 5 and 6: no compiler site raises them (L4: wider than a direct ld a,N / COMPILE_RAISE_ERROR pair)
  const symtab = Buffer.from(ctx.file('src/rom/exrom_v2_symtab.asm')).toString('utf8'), comp = Buffer.from(ctx.file('src/rom/exrom_v2_compiler.asm')).toString('utf8');
  const code = (t) => t.split('\n').map((l) => l.replace(/;.*$/, '')).join('\n');
  const raiseStyle = /ld a,[56]\b[^\n]*\n(?:[^\n]*\n){0,2}?[^\n]*\b(?:COMPILE_RAISE_ERROR|scf)\b/;   // ld a,N then (within three lines) the raise call or a scf return
  if (raiseStyle.test(code(symtab)) || raiseStyle.test(code(comp))) bad.push('a compiler site raises 5 or 6 (ld a,N then COMPILE_RAISE_ERROR or scf)');
  if (/ld a,[56]\b/.test(code(symtab))) bad.push('symtab.asm has an ld a,5 or ld a,6 (it raises no such code)');
  const caps = /SYM_CAPS:\s*\n((?:\s*db [^\n]*\n){5})/.exec(symtab);
  const codes = caps ? [...new Set(caps[1].trim().split('\n').map((l) => l.replace(/;.*$/, '').trim().replace(/^db\s+/, '').split(',').pop().trim()))].sort().join(',') : null;
  if (codes !== '0,1,39') bad.push(`SYM_CAPS error codes are {${codes}}, want {0,1,39}`);
  notes.push(`62 with the floor kept (free ${byte('MGR_FREE_CNT')}, floor ${byte('MGR_FLOOR')}), the bank given back at once, DIM and an edit work after it; 55 unchanged; 700 nested FORs compile; no site raises 5 or 6`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62-exhaust');
