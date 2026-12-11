// P2.3 (plan review L7): two corpus programs stop compiling at P2.3 because a name of theirs is now a reserved word (`show` in corpus:proc.fn_arg2, `frame` in manual:prog.ball.1; OD17, Q5).
// They lose their T3 comparison (their expected_diffs excuse a NOT YET). This unit keeps the coverage without touching a baseline case: it runs each program with that one name renamed (`show` to `shw`,
// `frame` to `frm`, whole words, any case) and compares the result with the BASELINE record of the ORIGINAL case, in the compile tier and the run tier, with no excused field.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, compare, describe, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const RENAMES = [['corpus:proc.fn_arg2', 'show', 'shw'], ['manual:prog.ball.1', 'frame', 'frm']];

export default async function run(ctx) {
  const txt = (p) => Buffer.from(ctx.file(p)).toString('utf8');
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map(txt)).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* removed */ } }
  msgNames.set(sym('V2_MSG_NOTYET'), 'NOTYET');
  const glyphFile = glyphPath(JSON.parse(txt('out/baseline/meta.json')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', { images: 'build' }), glyphFile, symbols: { sym, msgNames } });
  const problems = [], seen = [];
  for (const [id, from, to] of RENAMES) {
    const [set, ...r] = id.split(':'), kase = ctx.case(set, r.join(':')), rx = new RegExp(`(?<![A-Za-z0-9_])${from}(?![A-Za-z0-9_])`, 'gi');
    const lines = kase.lines.map((l) => l.replace(/"[^"]*"|[^"]+/g, (seg) => (seg[0] === '"' ? seg : seg.replace(rx, to))));
    const changed = lines.filter((l, i) => l !== kase.lines[i]).length;
    if (!changed) { problems.push(`${id}: no line mentions ${from}`); continue; }
    const res = runCase(env, { ...kase, lines, packages: [] }, 'run');
    for (const tier of ['t3c', 't3r']) {
      const c = compare(tier, kase, ctx.baseline(tier, id), res[tier], `${tier}:${id}`, []);
      if (!c.pass) problems.push(`${id} (${from} -> ${to}) ${tier}: ${describe(c.diffs)}`);
    }
    seen.push(`${id} (${changed} line(s), ${from} -> ${to})`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `renamed copies equal the baseline records of the originals, both tiers: ${seen.join(', ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-renamed-cases');
