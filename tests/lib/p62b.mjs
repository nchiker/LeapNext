// P6.2b stage A: the narrow-identity list (docs/parts/P6.2b.md 3.1, review L1). One SHA-256 per case over `ce`, `stop` and the code chain's bytes (T3c's `bytecode` field, a one-bank program) of
// every baseline case that compiles in LeapNext, plus the 23 tests/t5/programs. The list in tests/lib/p62b-narrow-sha.json was recorded from the stage-0 build (408694378ed8) by tools/p62b-record-sha.mjs.
import { createHash } from 'node:crypto';
import { ctxEnv, runCase } from './t3.mjs';

export const SHA_FILE = 'tests/lib/p62b-narrow-sha.json';
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ctx -> { id: sha } for every case that compiles in one code bank; `skipped` counts the cases that give no bytecode field (an error, or more than one bank)
export function narrowShas(ctx, only = null) {
  const env = ctxEnv(ctx), out = {};
  let skipped = 0;
  const cases = JSON.parse(Buffer.from(ctx.file('out/baseline/cases.json')).toString('utf8'));
  for (const k of cases) {
    const id = `${k.set}:${k.id}`;
    if (only && !only.includes(id)) continue;
    const r = runCase(env, { ...k, packages: [] }, 'compile').t3c;
    if (r.ce !== 0 || r.stop !== 'compiled' || !r.bytecode) { skipped++; continue; }
    out[id] = sha(`${r.ce}|${r.stop}|${r.bytecode}`);
  }
  return { shas: out, skipped };
}
export function programShas(ctx, names) {
  const env = ctxEnv(ctx), out = {};
  for (const n of names) {
    const p = JSON.parse(Buffer.from(ctx.file(`tests/t5/programs/${n}.json`)).toString('utf8'));
    const r = runCase(env, { id: `t5:${n}`, set: 't5', lines: p.lines, packages: [] }, 'compile').t3c;
    out[`t5:${n}`] = r.bytecode ? sha(`${r.ce}|${r.stop}|${r.bytecode}`) : `nobytecode:${r.ce}:${r.stop}:${r.codeBanks}`;
  }
  return out;
}

// ---- stage B (docs/parts/P6.2b.md 6.1): what the wide-id units share ----
import { session } from './p53.mjs';
export const fill = (n, pre = 'v') => Array.from({ length: n }, (_, i) => `${pre}${i} = ${i}`);
export const sfill = (n, pre = 'a') => Array.from({ length: n }, (_, i) => `${pre}${i}$ = "s${i}"`);
export const dimfill = (n, size = 5, pre = 'q') => Array.from({ length: n }, (_, i) => `DIM ${pre}${i}(${size})`);
// one program on a fresh session: the screen rows, the compile and run-time error codes, then the optional immediate statements (each: its rows)
export function wide(ctx, lines, imm = []) {
  const s = session(ctx);
  s.F.setProgram(lines);
  const rows = s.run(), ce = s.byte('COMPILE_ERROR_CODE'), ve = s.byte('VM_ERROR_CODE'), out = imm.map((l) => s.out(l));
  return { s, rows, ce, ve, out };
}
// the last rows of a screen, trimmed, as one string
export const tail = (rows, n = 1) => rows.slice(-n).map((r) => r.trim()).join('|');
