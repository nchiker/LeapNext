// P0.4: T3c compile parity. One unit per exported Leap case: compile it on the plain machine and compare ce, stop, line and the
// bytecode with the baseline in out/baseline/t3c.json (tests/lib/t3.mjs holds the procedure and the comparison).
import { unitRun } from '../lib/t3.mjs';

export function cases(ctx) { return ctx.caseIds(); }
export async function run(ctx, id) { return unitRun(ctx, 't3c', id); }
