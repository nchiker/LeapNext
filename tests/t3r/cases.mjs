// P0.4: T3r run parity. One unit per exported Leap case: compile and run it on the plain machine and compare status, ce, ve, msg,
// line and the screen (rows 0..22, attributes, pixels) with the baseline in out/baseline/t3r.json (tests/lib/t3.mjs).
import { unitRun } from '../lib/t3.mjs';

export function cases(ctx) { return ctx.caseIds(); }
export async function run(ctx, id) { return unitRun(ctx, 't3r', id); }
