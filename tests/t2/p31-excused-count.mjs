// P3.1 t2:p31-excused-count: the count of expected_diffs.json entries per class W, P, O, I and in total, and the generator's refusal: a difference no class explains is not classified.
// The pins below are the numbers the generator wrote at P3.1; a change to a class detector, the corpus or the build that moves a count fails here and the generator is re-run on purpose.
import { pathToFileURL } from 'node:url';
import { classify, CLASSES } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const PIN = { W: 0, P: 16, O: 0, I: 0, total: 799 };

export default async function run(ctx) {
  const bad = [], entries = JSON.parse(Buffer.from(ctx.file('expected_diffs.json')).toString('utf8'));
  const got = { W: 0, P: 0, O: 0, I: 0 };
  for (const e of entries) if (e.part === 'P3.1') { if (!(e.class in got)) bad.push(`${e.unit} ${e.field}: class "${e.class}"`); else got[e.class]++; }
  for (const c of ['W', 'P', 'O', 'I']) if (got[c] !== PIN[c]) bad.push(`class ${c}: ${got[c]} entries, pinned ${PIN[c]}`);
  if (entries.length !== PIN.total) bad.push(`${entries.length} entries in total, pinned ${PIN.total}`);
  if (entries.some((e) => e.part === 'P3.1' && /\*/.test(e.unit))) bad.push('a wildcard unit in a P3.1 entry');
  // refusal: an unexplained difference is not classified (the generator stops on null); an explained one gives its class
  const k = (lines) => ({ lines }), base = { rows: ['hello', ...Array(22).fill('')], attrs: '38'.repeat(768) };
  if (classify(k(['PRINT 1']), base, { field: 'pixels', want: 'a', got: 'b' }) !== null) bad.push('a plain PRINT with a pixel difference was explained: the generator would not refuse');
  if (classify(k(['PRINT 1']), base, { field: 'ce', want: 0, got: 1 }) !== null) bad.push('a ce difference was classified');
  if (classify(k(['PLOT 1,1', 'PRINT "A"']), base, { field: 'rows[0]', want: 'a', got: '' }) !== 'W') bad.push('PLOT + text rows[0] is not class W');
  if (classify(k(['PRINT POINT(1,1)']), base, { field: 'rows[0]', want: 'a', got: '' }) !== 'P') bad.push('POINT( after text is not class P');
  const gen = Buffer.from(ctx.file('tools/gen-expected-diffs.mjs')).toString('utf8');
  if (!/no class explains it/.test(gen)) bad.push('the generator has no refusal for an unexplained difference');
  // code review finding 4 (a unit may not spawn a process, so the generator's own planted run is `node tools/gen-expected-diffs.mjs --selftest`): it reads no previous output and carries the pinned screens from tools/p31-carried.json
  if (/oldEntries|existsSync\(join\(LN, outFile\)\)/.test(gen)) bad.push('the generator reads its own previous output');
  if (!/p31-carried\.json/.test(gen)) bad.push('the generator does not read tools/p31-carried.json');
  if (!/--selftest/.test(gen) || !/no class explains it/.test(gen)) bad.push('the generator has no --selftest (planted baseline refused, unplanted accepted); run it with node tools/gen-expected-diffs.mjs --selftest');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `the generator reads no previous output and carries tools/p31-carried.json (its refusal of a planted baseline difference is run by node tools/gen-expected-diffs.mjs --selftest); classes ${CLASSES.map((c) => c.id + ' ' + got[c.id]).join(', ')}, ${entries.length} entries in total; unexplained differences are refused, explained ones classified` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-excused-count');
