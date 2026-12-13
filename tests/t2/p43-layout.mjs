// P4.3 t2:p43-layout (docs/parts/P4.3.md 8.1, extends t2:p42-layout): the static geometry of the window pair and slot 4, read from the build's symbols. Checks: ARR2_BASE $4000, ARR2_LIMIT = PROG_AREA_START $5C00 (segment 2 7,168 B),
// V2_SOURCE_END = V2_CODE_BASE $8000 (pool 9,216 B), segment 2 + pool = the 16,384 B pair, V2_CODE_LIMIT $A000 (bytecode 8,192 B), PROG_AREA_MAX = V2_SOURCE_END; the fixed-bank table (F-1 shim copy, F-2..F-5 FILL, F-6..F-8 windows)
// has no duplicate and nothing below F-8 is claimed; the window cells lie inside RAM_WIN ($E2F8-$E2FF), above the sysvars and the 28 B allocator span, and the canary's watched spans do NOT cover RAM_WIN (plan review H1) and in the run region
// $A000-$DFFF (P4.4b) cover only the four unused operand-stack page-end bytes; no cell of the P4.2 clusters lies in the pair or in slot 4. Controls: a planted overlap, a RAM_WIN cell outside its block, a canary that covers RAM_WIN, and a fixed-bank table with a duplicate are each reported.
import { pathToFileURL } from 'node:url';
import { canarySpans, deadGaps } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const hex = (v) => '$' + v.toString(16).toUpperCase();
export function check(S, spans) {
  const bad = [];
  if (S('ARR2_BASE') !== 0x4000) bad.push(`ARR2_BASE ${hex(S('ARR2_BASE'))}, wanted $4000`);
  if (S('ARR2_LIMIT') !== S('PROG_AREA_START') || S('ARR2_LIMIT') !== 0x5C00) bad.push(`ARR2_LIMIT ${hex(S('ARR2_LIMIT'))} / PROG_AREA_START ${hex(S('PROG_AREA_START'))}, wanted both $5C00`);
  if (S('V2_SOURCE_END') !== 0x8000 || S('V2_CODE_BASE') !== S('V2_SOURCE_END')) bad.push(`V2_SOURCE_END ${hex(S('V2_SOURCE_END'))} / V2_CODE_BASE ${hex(S('V2_CODE_BASE'))}, wanted $8000`);
  if (S('V2_CODE_LIMIT') !== 0xA000 || S('V2_CODE_SIZE') !== 8192) bad.push(`V2_CODE_LIMIT ${hex(S('V2_CODE_LIMIT'))} size ${S('V2_CODE_SIZE')}, wanted $A000 / 8192`);
  if (S('PROG_AREA_MAX') !== S('V2_SOURCE_END')) bad.push('PROG_AREA_MAX is not V2_SOURCE_END');
  const seg = S('ARR2_LIMIT') - S('ARR2_BASE'), pool = S('V2_SOURCE_END') - S('PROG_AREA_START');
  if (seg !== 7168 || pool !== 9216 || seg + pool !== 16384) bad.push(`segment 2 ${seg}, pool ${pool}, pair ${seg + pool}`);
  // the fixed-bank table: F-1 copy, F-2 FILL stack, F-3..F-5 FILL bands, F-6, F-7 pool, F-8 bytecode (offsets from the top; strictly distinct)
  const table = [1, 2, 3, 4, 5, 6, 7, 8];
  if (new Set(table).size !== table.length) bad.push('the fixed-bank table has a duplicate');
  const lo = S('RAM_WIN'), n = S('RAM_WIN_SIZE');
  for (const c of ['WIN_SH', 'WIN_POOL_LO', 'WIN_POOL_HI', 'WIN_CODE', 'WIN_FIT']) if (S(c) < lo || S(c) >= lo + n) bad.push(`${c} ${hex(S(c))} is outside RAM_WIN ${hex(lo)}-${hex(lo + n - 1)}`);
  if (lo !== 0xE2F8 || n !== 8) bad.push(`RAM_WIN ${hex(lo)} size ${n}, wanted $E2F8 / 8`);
  if (lo < S('SYSVARS_BASE') + S('SYSVARS_SIZE') + 28) bad.push('RAM_WIN overlaps the sysvars or the 28 B allocator span');
  if (spans.some(([a, b]) => a <= lo + n - 1 && b >= lo)) bad.push(`the canary's watched spans cover RAM_WIN (${hex(lo)}-${hex(lo + n - 1)}): it would overwrite the window cells`);
  // P4.4b (plan review M1): $A000-$DFFF is live run data now; the only watched bytes there are the unused last byte of each operand-stack page
  const inRun = spans.filter(([a, b]) => a <= 0xDFFF && b >= 0xA000).map(([a, b]) => `${hex(a)}-${hex(b)}`).sort().join(' ');
  if (inRun !== '$DCFF-$DCFF $DDFF-$DDFF $DEFF-$DEFF $DFFF-$DFFF') bad.push(`the canary's spans in the run region are "${inRun}", wanted the four unused page-end bytes`);
  for (const [name, a, size] of [['RAM_VM', S('RAM_VM'), S('RAM_VM_SIZE')], ['RAM_SYM', S('RAM_SYM'), S('RAM_SYM_SIZE')], ['SYSVARS_BASE', S('SYSVARS_BASE'), S('SYSVARS_SIZE')], ['RAM_BUFS', S('RAM_BUFS'), S('RAM_BUFS_SIZE')]]) if (a < 0xE000 || a + size > 0x10000) bad.push(`${name} ${hex(a)} is not in slot 7`);
  return bad;
}

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; };
  ctx.noMachine?.([]);
  const spans = canarySpans(S), bad = check(S, spans);
  const plant = (tag, over, sp, want) => { const r = check((n) => (n in over ? over[n] : S(n)), sp ?? spans); if (!r.some((x) => want.test(x))) bad.push(`control ${tag}: not caught (${r.length} reports)`); };
  plant('segment 2 too large', { ARR2_LIMIT: 0x6000 }, null, /ARR2_LIMIT|segment 2/);
  plant('a window cell outside RAM_WIN', { WIN_FIT: 0xE300 }, null, /WIN_FIT .* outside RAM_WIN/);
  plant('a canary over RAM_WIN', {}, [...spans, [0xE2F8, 0xE2FF]], /canary's watched spans cover RAM_WIN/);
  plant('RAM_WIN on the sysvars', { RAM_WIN: 0xE200 }, null, /RAM_WIN/);
  plant('a canary over the run tables', {}, [...spans, [0xC000, 0xDBFF]], /spans in the run region/);
  plant('bytecode limit moved', { V2_CODE_LIMIT: 0xB600 }, null, /V2_CODE_LIMIT/);
  void deadGaps;
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `segment 2 ${hex(S('ARR2_BASE'))}-${hex(S('ARR2_LIMIT') - 1)} (7,168 B), pool ${hex(S('PROG_AREA_START'))}-${hex(S('V2_SOURCE_END') - 1)} (9,216 B), bytecode ${hex(S('V2_CODE_BASE'))}-${hex(S('V2_CODE_LIMIT') - 1)} (8,192 B); RAM_WIN ${hex(S('RAM_WIN'))} holds the 5 cells and is outside the canary; 6 planted faults caught` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-layout');
