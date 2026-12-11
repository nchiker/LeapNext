// P2.1 (plan review finding 1): the pin of the 57 cases that expected_diffs.json excuses. Each case is run on LeapNext without its packages; the compile error and its line
// must be the ones in tools/p21-package-cases.json (hand-written from the program text by the rule in that file; NOT generated from a run, NOT from expected_diffs.json).
// The unit also checks each pin against the case's program text (the rule), so a pin cannot be changed to match a regression without the program agreeing.
// Lifetime: a part that gives a word back removes its cases from tools/p21-package-cases.json (and its expected_diffs entries) in its own note.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const MSG = { 2: 'SYNTAX ERROR 2', 32: 'SYNTAX ERROR 32', 64: 'UNEXPECTED' };
const W14 = new Set('CIRCLE FILL BLOCK FRAME INVERT CPLOT GRAB SHOW HIDE MOVE CBEEP PALETTE ULAPLUS MODE'.split(' '));
const rule = (lines) => { for (let n = 0; n < lines.length; n++) { const w = lines[n].trim().split(' ')[0].split('(')[0]; if (W14.has(w)) return { ce: 2, line: n }; if (w === 'LPRINT') return { ce: 32, line: n }; if (w === 'LLIST') return { ce: 64, line: n }; } return null; };

export default async function run(ctx) {
  const listed = JSON.parse(Buffer.from(ctx.file('tools/p21-package-cases.json')).toString('utf8'));
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => Buffer.from(ctx.file(f)).toString('utf8'))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* left in P2.1 */ } }
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', { images: 'build' }), glyphFile, symbols: { sym, msgNames } });
  const problems = [];
  for (const id of listed.ids) {
    const [set, ...r] = id.split(':'), kase = ctx.case(set, r.join(':')), pin = listed.pins[id], ru = rule(kase.lines);
    if (!pin || !ru || pin.ce !== ru.ce || pin.line !== ru.line) { problems.push(`${id}: the pin ${JSON.stringify(pin)} does not agree with the program text (rule: ${JSON.stringify(ru)})`); continue; }
    const res = runCase(env, { ...kase, packages: [] }, 'run'), c = res.t3c, t = res.t3r;
    const bad = [c.stop !== 'message' && `stop ${c.stop}`, c.ce !== pin.ce && `t3c ce ${c.ce}`, c.line !== pin.line && `t3c line ${c.line}`, t.status !== 'OK' && `status ${t.status}`, t.ce !== pin.ce && `t3r ce ${t.ce}`,
      t.ve !== 0 && `ve ${t.ve}`, t.msg !== MSG[pin.ce] && `msg ${t.msg}`, t.line !== pin.line && `t3r line ${t.line}`].filter(Boolean);
    if (bad.length) problems.push(`${id}: ${bad.join(', ')}`);
  }
  const n = (ce) => Object.values(listed.pins).filter((p) => p.ce === ce).length;
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `${listed.ids.length} excused cases: each stops at the pinned compile error and line (ce 2 x${n(2)}, 32 x${n(32)}, 64 x${n(64)})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-excused-pins');
