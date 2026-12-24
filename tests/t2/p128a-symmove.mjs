// P12.5b size pick 6 (docs/parts/P12.8b_plan_review.md 4, condition 7), t2:p128a-symmove: the add path is bank 2's and copies the hidden name (SEL_NAME) from the bank header byte. SELECT, WHEN ERROR without names and
// INPUT a(i) as the FIRST use of the hidden name, with the name entering the table before, at and after the 48th record (where the hash index is built), then a typed statement (CS_REPAIR's far call).
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

// the number of names before the statement: the hidden name is record n + 1 (SELECT: x and n others)
const BEFORE = [3, 45, 46, 47, 48, 49, 70];
const FORMS = {
  SELECT: { lines: ['x = 2', 'SELECT ON x', '= 2', 'PRINT "two"', 'END SELECT', 'SELECT ON x + 1', '= 3', 'PRINT "three"', 'END SELECT'], want: 'two|three' },
  'WHEN ERROR': { lines: ['WHEN ERROR', 'PRINT 1 / 0', 'ELSE', 'PRINT "caught"', 'END WHEN', 'WHEN ERROR', 'PRINT 2 / 0', 'ELSE', 'PRINT "again"', 'END WHEN'], want: 'caught|again' },
  'INPUT a(i)': { lines: ['DIM a(3)', 'INPUT a(1)', 'INPUT a(2)', 'PRINT a(1) + a(2)'], keys: ['7', '8'], want: '15' },
};

export default async function run(ctx) {
  const bad = [];
  for (const [name, f] of Object.entries(FORMS)) for (const n of BEFORE) {
    const k = kit(ctx), vars = Array.from({ length: n }, (_, i) => `v${i} = ${i}`);
    k.prog([...vars, ...f.lines, `PRINT v${n - 1}`, 'PRINT v0']);
    let text;
    if (f.keys) { k.go(); for (const key of f.keys) k.key(key.charCodeAt(0), 13); text = k.rows().join('|'); k.end(); } else text = k.run();
    const want = [...f.want.split('|'), String(n - 1), '0'];
    const got = text.split('|');
    if (k.ce() || k.ve() || !want.every((w) => got.includes(w))) bad.push(`${name} after ${n} names: "${text.slice(-70)}" (ce ${k.ce()} ve ${k.ve()}), want ${want.join('|')}`);
    const typed = k.out(':zz = 5 : PRINT zz + v1').join('|').split('|');
    if (!typed.includes('6')) bad.push(`${name} after ${n} names, the typed statement: "${typed.join('|').slice(-60)}", want 6`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `SELECT, WHEN ERROR and INPUT a(i) with the hidden name added at records ${BEFORE.map((n) => n + 1).join(', ')} or so; a typed statement after each` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128a-symmove');
