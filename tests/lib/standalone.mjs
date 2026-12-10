// P0.3: `standalone` for a unit run alone (`node <unit file>`): same ctx, no state. Prints PASS or FAIL.
// It is its own file (final fix pass N1): a unit may import this and nothing else from ctx.mjs's side of the harness.
import { makeCtx, ctxProblems } from './ctx.mjs';

export async function standalone(run, id) {
  const { ctx, rec } = makeCtx(id);
  let r;
  try { r = await run(ctx); } catch (e) { r = { pass: false, detail: String(e && e.stack || e) }; }
  const problems = ctxProblems(rec);
  const pass = r.pass && problems.length === 0;
  console.log(pass ? `PASS ${r.detail}` : `FAIL ${r.detail}${problems.length ? ' | ' + problems.join('; ') : ''}`);
  process.exit(pass ? 0 : 1);
}
