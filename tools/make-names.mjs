// P2.3: writes the two generated files of the name registry from tools/names.json (never edit them by hand):
//   src/include/ln_names.inc      the registry EQUs: bank/entry/NOT-YET constants, TOK_KW_* of the new words, FNI_* fn_index, OPC_* opcodes
//   src/banks/ln_names_rows.inc   NAME_INDEX and the rows (included by src/banks/bank2-names.asm)
//   node tools/make-names.mjs            write both files
//   node tools/make-names.mjs --check    write nothing; exit 1 when a file differs from what the data generates
// It refuses (exit 1) when: a built row disagrees with Leap's own table in vendor/leap/rom/exrom_v2_compiler.asm (or a built keyword's TOK_KW_ EQU in
// src/rom/exrom_v2_compiler.asm); a value is outside its class range or used twice; a row is longer than 15 characters; a group is empty-named.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const txt = (p) => readFileSync(join(LN, p), 'utf8');
const num = (x) => (x.startsWith('$') ? parseInt(x.slice(1), 16) : parseInt(x, 10));
export const RANGES = { tok: [68, 103], fn: [32, 48], op: [78, 255] };   // tokens 68-103 (100-103 spare), fn_index 32-48 used, opcodes from 78
export const CONST = { BANK_NAMES: 2, NAME_KW_ADDR: 0x2010, NAME_FN_ADDR: 0x2013, NOT_YET_CODE: 72, TOK_NEW_FIRST: 68, BANKS_NEEDED: 7 };

export function generate() {
  const d = JSON.parse(txt('tools/names.json')), problems = [];
  const leap = txt('vendor/leap/rom/exrom_v2_compiler.asm'), mine = txt('src/rom/exrom_v2_compiler.asm') + txt('src/include/ln_cmpcells.inc');   // P4.4-2: TOK_KW_REM is defined in the include HOME shares
  // Leap's own tables (the built rows must equal them)
  const lk = leap.slice(leap.indexOf('\nKEYWORD_TABLE:'), leap.indexOf('COMPILE-TIME SYMBOL TABLE'));
  const lf = leap.slice(leap.indexOf('\nBUILTIN_FN_TABLE:'), leap.indexOf('\nCOMPILE_NUMBER_LITERAL:'));
  const leapTok = new Map([...leap.matchAll(/^(TOK_KW_\w+):\s+equ (\d+)/gm)].map((m) => [m[1], +m[2]]));
  const mineTok = new Map([...mine.matchAll(/^(TOK_KW_\w+):\s+equ (\d+)/gm)].map((m) => [m[1], +m[2]]));
  const lkw = [...lk.matchAll(/^\s+db (\d+), "([A-Z]+)", (TOK_\w+)/gm)].map((m) => ({ name: m[2], sym: m[3], tok: leapTok.get(m[3]) }));
  const lfn = [...lf.matchAll(/^\s+db (\d+), "([A-Z]+)", (\d+), (\d+), (\$?[0-9A-Fa-f]+)/gm)].map((m) => ({ name: m[2], argc: num(m[3]), idx: num(m[4]), argtype: num(m[5]) }));
  const builtKw = d.rows.filter((r) => r.cls === 'KW' && !r.ny), builtFn = d.rows.filter((r) => r.cls === 'FN' && !r.ny);
  // a built row is Leap's row (the part that builds a NY word adds it to Leap's list by hand-checked review, so this check is for P2.3's 76 only)
  const own = d.rows.filter((r) => r.part === 'built');
  const ownKw = own.filter((r) => r.cls === 'KW'), ownFn = own.filter((r) => r.cls === 'FN');
  if (ownKw.length !== lkw.length || ownFn.length !== lfn.length) problems.push(`built rows ${ownKw.length}+${ownFn.length}, Leap's tables ${lkw.length}+${lfn.length}`);
  ownKw.forEach((r, i) => { const l = lkw[i]; if (!l || l.name !== r.name || l.tok !== r.tok || l.sym !== r.sym || mineTok.get(r.sym) !== r.tok) problems.push(`built keyword ${r.name}: Leap ${JSON.stringify(l)}, row ${r.tok}/${r.sym}, source EQU ${mineTok.get(r.sym)}`); });
  ownFn.forEach((r, i) => { const l = lfn[i]; if (!l || l.name !== r.name || l.argc !== r.argc || l.idx !== r.idx || l.argtype !== r.argtype) problems.push(`built function ${r.name}: Leap ${JSON.stringify(l)}`); });
  void builtKw; void builtFn;
  // ranges and duplicates, per class
  const seen = { tok: new Map(), fn: new Map(), op: new Map() };
  const put = (cls, v, what) => { if (seen[cls].has(v)) problems.push(`${cls} ${v} used by ${seen[cls].get(v)} and ${what}`); seen[cls].set(v, what); };
  for (const r of d.rows) {
    if (!/^[A-Z]{1,15}$/.test(r.name)) problems.push(`row name ${r.name}`);
    if (r.cls === 'KW') { put('tok', r.tok, 'KW ' + r.name); if (r.ny && (r.tok < RANGES.tok[0] || r.tok > RANGES.tok[1])) problems.push(`NY token ${r.name} ${r.tok} outside ${RANGES.tok}`); }
    else { put('fn', r.idx, 'FN ' + r.name); if (r.ny && (r.idx < RANGES.fn[0] || r.idx > RANGES.fn[1])) problems.push(`NY fn ${r.name} ${r.idx} outside ${RANGES.fn}`); }
  }
  for (const r of d.internal_fns ?? []) put('fn', r.idx, 'internal FN ' + r.name);   // P12.1 (OD21-c): a function reached by an operator, no name row: its index is checked against the rows'
  for (const o of d.opcodes) { put('op', o.op, 'OP ' + o.name); if (o.op < RANGES.op[0] || o.op >= d.opcode_pool_first) problems.push(`opcode ${o.name} ${o.op} outside ${RANGES.op[0]}-${d.opcode_pool_first - 1}`); }
  const dupName = new Set(); for (const r of d.rows) { const k = r.cls + r.name; if (dupName.has(k) && !(r.part === 'built' && r.name === 'FREE')) problems.push(`row ${k} twice`); dupName.add(k); }
  // ln_names.inc
  const inc = ['; GENERATED by tools/make-names.mjs from tools/names.json (P2.3): do not edit. The registry: every token, fn_index and opcode that parts P3-P12 use.',
    '; The old TOK_KW_* EQUs (13-65) stay in src/rom/exrom_v2_compiler.asm with the other TOK_* values; make-names checks them against the built rows.'];
  for (const [k, v] of Object.entries(CONST)) inc.push(`${k} EQU ${v > 255 ? '$' + v.toString(16).toUpperCase() : v}`);
  inc.push(`OPC_POOL_FIRST EQU ${d.opcode_pool_first}   ; helper opcodes of P4-P6 and the opcodes of P12 come from here in build order (allocation rule b/c/g)`);
  inc.push('; new keyword tokens (reserved; NY until the part named builds the word)');
  for (const r of d.rows) if (r.cls === 'KW' && r.ny) inc.push(`${r.sym} EQU ${r.tok}${r.name === 'SPEED' ? '   ; dual: also function FNI_SPEED' : ''}   ; ${r.part}`);
  inc.push('; new built-in function indices (NY until the part builds the word; the jump table is the part\'s)');
  for (const r of d.rows) if (r.cls === 'FN' && r.ny) inc.push(`FNI_${r.name} EQU ${r.idx}   ; ${r.part}`);
  inc.push('; opcodes of the new statements (VM_OP_TABLE slots; the table stays contiguous, rule b)');
  for (const o of d.opcodes) inc.push(`OPC_${o.name} EQU ${o.op}   ; ${o.part}`);
  // rows
  const groups = new Map(); for (let i = 0; i < 26; i++) groups.set(String.fromCharCode(65 + i), []);
  for (const r of d.rows) groups.get(r.name[0]).push(r);
  const rows = ['; GENERATED by tools/make-names.mjs from tools/names.json (P2.3): do not edit.',
    '; byte0 = length (bits 0-3) | NY $10 | FN $20 | DUAL $40; then the upper-case text; then the payload (keyword: token; function: argc, fn_index, argtype).',
    'NAME_INDEX:', '    DW ' + [...groups.keys()].map((k) => 'G_' + k).join(', ')];
  for (const [k, rs] of groups) {
    rows.push(`G_${k}:`);
    for (const r of rs) {
      const fl = (r.ny ? 0x10 : 0) | (r.cls === 'FN' ? 0x20 : 0) | ((r.name === 'SPEED' || r.name === 'PLAY') && r.cls === 'KW' ? 0x40 : 0);
      const b0 = `${r.name.length}|$${fl.toString(16).toUpperCase().padStart(2, '0')}`;
      rows.push(r.cls === 'KW' ? `    DB ${b0}, "${r.name}", ${r.tok}   ; ${r.part}` : `    DB ${b0}, "${r.name}", ${r.argc}, ${r.idx}, $${r.argtype.toString(16).toUpperCase().padStart(2, '0')}   ; ${r.part}`);
    }
    rows.push('    DB 0');
  }
  return { inc: inc.join('\n') + '\n', rows: rows.join('\n') + '\n', problems, data: d };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const g = generate(), check = process.argv.includes('--check');
  if (g.problems.length) { console.error('REFUSED:\n  ' + g.problems.join('\n  ')); process.exit(1); }
  const files = [['src/include/ln_names.inc', g.inc], ['src/banks/ln_names_rows.inc', g.rows]];
  if (check) { let bad = 0; for (const [f, t] of files) { let cur = ''; try { cur = txt(f); } catch { /* missing */ } if (cur !== t) { bad++; console.error(`${f}: differs from what tools/names.json generates`); } } process.exit(bad ? 1 : 0); }
  for (const [f, t] of files) writeFileSync(join(LN, f), t);
  console.log(`wrote ${files.map((f) => f[0]).join(', ')}: ${g.data.rows.length} rows, ${g.data.opcodes.length} opcodes`);
}
