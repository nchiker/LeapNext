// P2.1: what the removed words do now, from fresh programs (no corpus, no baseline, no expected_diffs): the 14 package words, LPRINT, LLIST, a function name, a
// typed tape word. Expected values are in this file. [M] equal to Leap on the plain machine with no package loaded (the oracle's own env, 18 programs, scratch probe).
// Lifetime: P2.3 (LPRINT/LLIST reserved), P3.3 (MODE), P3.5 (CIRCLE/FILL), P7.2 (sprites) each take their words out of this table in their own note.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const E2 = [2, 'SYNTAX ERROR 2'], E32 = [32, 'SYNTAX ERROR 32'], E64 = [64, 'UNEXPECTED'];
const WORDS = [['CIRCLE 10,10,5', E2], ['FILL 10,10', E2], ['BLOCK 1,1,2,2', E2], ['FRAME 1,1,2,2', E2], ['INVERT 1,1,2,2', E2], ['CPLOT 1,1', E2], ['GRAB 0,0,0,1,1', E2],
  ['SHOW 0,1,1', E2], ['HIDE 0', E2], ['MOVE 0,1,1', E2], ['CBEEP 100,0,1', E2], ['PALETTE 0,1', E2], ['ULAPLUS 1', E2], ['MODE 1', E2], ['LPRINT 1', E32], ['LLIST', E64],
  ['a = FOO(1)', E64], ['SAVE "A"', E2], ['LOAD "A"', E2], ['VERIFY "A"', E2], ['SAVE', E64]];   // each as line 1 after `INK 1`: compile error at line 1
const OK = ['a = POINT(1,2)', 'PRINT DIV(7,2)', 'PRINT MOD(7,2)', 'SAVE = 1'];                    // compile cleanly (core words, or a plain variable named SAVE)

export default async function run(ctx) {
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => Buffer.from(ctx.file(f)).toString('utf8'))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* left in P2.1 */ } }
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', { images: 'build' }), glyphFile, symbols: { sym, msgNames } });
  const problems = [], one = (lines) => runCase(env, { set: 'p21', id: 'x', lines, keys: [], maxi: 60_000_000, packages: [], tags: [] }, 'run');
  for (const [text, [ce, msg]] of WORDS) {
    const r = one(['INK 1', text]), c = r.t3c, t = r.t3r;
    const bad = [c.ce !== ce && `t3c ce ${c.ce}`, c.stop !== 'message' && `stop ${c.stop}`, c.line !== 1 && `t3c line ${c.line}`, t.status !== 'OK' && `status ${t.status}`, t.ce !== ce && `t3r ce ${t.ce}`, t.ve !== 0 && `ve ${t.ve}`, t.msg !== msg && `msg ${t.msg}`, t.line !== 1 && `t3r line ${t.line}`].filter(Boolean);
    if (bad.length) problems.push(`${text}: ${bad.join(', ')}`);
  }
  for (const text of OK) {
    const r = one([text]);
    if (r.t3c.ce !== 0 || r.t3c.stop !== 'compiled' || r.t3r.status !== 'OK' || r.t3r.ce !== 0 || r.t3r.ve !== 0) problems.push(`${text}: expected a clean compile and run, got ce ${r.t3c.ce} stop ${r.t3c.stop} ve ${r.t3r.ve}`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `${WORDS.length} words stop at the expected compile error on line 1, ${OK.length} programs compile and run` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-removed-words');
