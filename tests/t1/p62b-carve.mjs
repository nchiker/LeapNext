// P6.2b t1:p62b-carve (docs/parts/P6.2b.md 6.2, D-W3, review M1): the run-table carve against a byte-exact model. For programs of n numbers / m strings / a arrays / sa string arrays (counts 0, 251, 252, 253,
// 504, 505, 1,003 and the arrays 255, 256, 300), after the RUN the table pointers and RT_BOT are read from the machine and compared with the model: from RUN_TOP down STRARR (3 B x count), ARR (3 B x count),
// STR (3 B x slots), FLOAT (5 B x (slots + 8 temporaries when h = 0; 4 until P12.5)), SYM (3 B x slots); slots = h x 256 + lo when h >= 1 (the four slots 252..255 of each page are holes), else the count. RT_NUM_COUNT and
// RT_STR_COUNT = min(count, 252) as a count of one page. The refusals: 3,000 numbers do not fit above RT_LIMIT (the RT_LIMIT refusal; the H_MIN edge itself is t2:p62b-depth's) and give error 64 at RUN with the program kept and the machine still usable.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { peek, w16 } from '../../tools/machine.mjs';
import { fill, sfill, dimfill } from '../lib/p62b.mjs';

const slots = (c) => (c >= 252 ? (Math.floor(c / 252) << 8) | (c % 252) : c);
export const model = (top, n, s, a, sa) => {
  const t = {}; let p = top;
  t.strarr = p -= 3 * sa; t.arr = p -= 3 * a; t.str = p -= 3 * slots(s); t.float = p -= 5 * (slots(n) + (n >= 252 ? 0 : 8)); t.sym = p -= 3 * slots(n);
  return t;
};

export default async function run(ctx) {
  const bad = [], notes = [];
  const cases = [[0, 0, 0, 0], [1, 0, 0, 0], [251, 0, 0, 0], [252, 0, 0, 0], [253, 0, 0, 0], [504, 0, 0, 0], [505, 0, 0, 0], [1003, 0, 0, 0], [0, 251, 0, 0], [0, 252, 0, 0], [0, 253, 0, 0], [0, 505, 0, 0], [0, 0, 255, 0], [0, 0, 256, 0], [0, 0, 300, 0], [253, 253, 256, 0], [10, 10, 2, 0]];
  for (const [n, m, a] of cases) {
    const s = session(ctx), S = s.S;
    s.F.setProgram([...fill(n), ...sfill(m), ...dimfill(a, 1), 'PRINT 1', 'END']);
    s.run();
    const top = S('RUN_TOP'), want = model(top, n, m, a, 0), W = (nm) => w16(s.m, S(nm));
    const got = { strarr: W('WC_STRARRPTR'), arr: W('WC_ARRPTR'), str: W('WC_STRTAB'), float: W('WC_FLOATTAB'), sym: W('WC_SYMTAB') };
    const tag = `n${n} s${m} a${a}`;
    for (const k of Object.keys(want)) if (got[k] !== want[k]) bad.push(`${tag}: ${k} $${got[k].toString(16)} want $${want[k].toString(16)}`);
    if (W('RT_BOT') !== want.sym) bad.push(`${tag}: RT_BOT $${W('RT_BOT').toString(16)} want $${want.sym.toString(16)}`);
    const nc = peek(s.m, S('RT_NUM_COUNT'))[0], sc = peek(s.m, S('RT_STR_COUNT'))[0];
    if (nc !== Math.min(n, 252) && !(n >= 252 && nc === 252)) bad.push(`${tag}: RT_NUM_COUNT ${nc}`);
    if (sc !== Math.min(m, 252)) bad.push(`${tag}: RT_STR_COUNT ${sc}`);
  }
  // the refusal at H_MIN: error 64, the editor works and a smaller program runs next
  { const s = session(ctx); s.F.setProgram([...fill(3000), 'END']); const r = s.run().join('|');
    if (s.byte('VM_ERROR_CODE') !== 64 || !/OUT OF MEMORY/.test(r)) bad.push(`3,000 numbers: ve ${s.byte('VM_ERROR_CODE')} "${r.slice(0, 40)}"`);
    s.F.setProgram(['PRINT 6 * 7', 'END']); const r2 = s.run().join('|'); if (!/42/.test(r2)) bad.push(`after the refusal: "${r2}"`); }
  notes.push(`${cases.length} count mixes equal the byte-exact model (bases, RT_BOT, RT_NUM_COUNT / RT_STR_COUNT); H_MIN refusal gives 64 and the next run works`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-carve');
