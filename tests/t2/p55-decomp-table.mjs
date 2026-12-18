// P5.5 t2:p55-decomp-table (plan review L2): DECOMP_BUILTIN_FN_TABLE (the decompiler is in the test images, not the production ROM) is kept in step with the function jump table and the registry:
// one 5-byte row per fn_index 0-39, in the same order, each with the registry's name, argument count and argument-type bits (tools/names.json, built rows and the built P5.x rows).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const txt = (p) => Buffer.from(ctx.file(p)).toString('utf8'), bad = [];
  const dec = txt('src/rom/exrom_v2_decompiler.asm'), vm = txt('src/rom/exrom_v2_vm_core.asm'), reg = JSON.parse(txt('tools/names.json'));
  const strs = new Map([...dec.matchAll(/^(STR_\w+):\s+db\s+"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
  const tab = dec.slice(dec.indexOf('\nDECOMP_BUILTIN_FN_TABLE:'), dec.indexOf('\nSTR_GOTO:'));
  const rows = [...tab.matchAll(/^\s+dw (STR_\w+)[^\n]*\n\s+db (STR_\w+_LEN), (\d+), (\d+)/gm)].map((m) => ({ sym: m[1], len: m[2], argc: +m[3], argtype: +m[4], text: strs.get(m[1]) }));
  const jt = vm.slice(vm.indexOf('\nBUILTIN_FN_JUMP_TABLE:'), vm.indexOf('\n; BUILTIN_FN_ABS'));
  const jump = [...jt.matchAll(/^\s+dw (BUILTIN_FN_\w+)/gm)].map((m) => m[1]);
  if (rows.length !== jump.length) bad.push(`${rows.length} decompiler rows, ${jump.length} jump-table entries`);
  const fns = [...reg.rows.filter((r) => r.cls === 'FN' && !r.ny), ...(reg.internal_fns ?? [])], byIdx = new Map(fns.map((r) => [r.idx, r]));
  rows.forEach((r, i) => {
    const f = byIdx.get(i);
    if (!f) { bad.push(`fn_index ${i}: a decompiler row (${r.text}) and no built registry row`); return; }
    if (r.text.replace('$', '') !== f.name) bad.push(`fn_index ${i}: decompiler "${r.text}", registry "${f.name}"`);
    if (r.argc !== f.argc) bad.push(`fn_index ${i} ${f.name}: decompiler argcount ${r.argc}, registry ${f.argc}`);
    if ((f.argtype & 3) !== r.argtype) bad.push(`fn_index ${i} ${f.name}: decompiler argtype ${r.argtype}, registry ${f.argtype & 3}`);
  });
  for (const f of fns) if (f.idx >= rows.length) bad.push(`registry ${f.name} (${f.idx}) has no decompiler row`);
  for (const w of ['EXP', 'LN', 'ASN', 'ACS', 'ATN', 'BANKS']) if (!rows.some((r) => r.text === w)) bad.push(`${w} is not in the decompiler table`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${rows.length} decompiler rows = ${jump.length} jump-table entries = the registry's built functions (EXP LN ASN ACS ATN BANKS are rows 34-39)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-decomp-table');
