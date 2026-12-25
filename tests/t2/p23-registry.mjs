// P2.3 t2:p23-registry: the registry of names and numbers, from the files and the built bank (no machine).
//  (1) tools/names.json: 130 rows (128 words, WINDOW added by P12.7 with token 102, FONT with 103, SPEED twice and, from P12.4, PLAY twice: keyword and function); the 76 built rows equal Leap's own two tables (vendor/leap source); tokens 68-103, fn_index 32-48
//      and opcodes 78-105 are present, each inside its range, with no duplicate value per class (rows of class KW: tokens; FN: indices, FREE's two built rows excepted; opcodes);
//      the P12 words and every other new word are NY at P2.3 (the "built" list is the 76 rows of Leap).
//  (2) src/include/ln_names.inc agrees (the NY rows only; a built word's TOK_KW_ EQU is in the compiler source): every EQU TOK_KW_*/FNI_*/OPC_* of a new word has the value of its row or opcode; the fixed constants are as the note says; OPC_POOL_FIRST is above every opcode.
//  (3) the built bank 2 (out/build/banks/2): its rows, decoded through NAME_INDEX, are exactly the 130 rows of names.json (byte0 flags, text, payload).
//  (4) VM_OP_TABLE has 78 slots (Leap's, pinned) and VM_OP_TABLE2 (P3.3) the opcodes from 78 up to the highest built one (P5.2: a number not built below it is the illegal-opcode stub; a part that builds one puts its handler there, or adds its `dw` and raises VM_OP_EXT_COUNT).
//  (5) no instruction of bank 2 starts at, or has a prefix byte fetched at, a watched fetch address in $2000-$3FFF (tools/watched-addresses.json).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

// A reserved word that its part has built (ny false in tools/names.json). Each part adds its own words here, in its own note. P3.3: MODE and PALETTE.
const BUILT_LATER = new Set(['FONT:FONT', 'WINDOW:P12.7', 'MODE:P3.3', 'PALETTE:P3.3', 'PIXEL:P3.4', 'INSTR:P5.4', ...['EXP', 'LN', 'ASN', 'ACS', 'ATN', 'BANKS'].map((w) => `${w}:P5.5`), ...['CIRCLE', 'FILL', 'BLOCK', 'FRAME', 'INVERT', 'CPLOT', 'COPY'].map((w) => `${w}:P3.5`), 'ELSEIF:P6.5', ...['FILES', 'DELETE', 'RAMDISK'].map((w) => `${w}:P8.1`), ...['SAVE', 'LOAD'].map((w) => `${w}:P8.2`), ...['CLOSE', 'FPRINT', 'OPEN', 'FLINE', 'FEOF'].map((w) => `${w}:P8.3`), 'NETID:P9.2', ...['SPEED', 'CBEEP', 'MAXSPEED'].map((w) => `${w}:P10.2`), ...['REG', 'MEMCOPY', 'KEY'].map((w) => `${w}:P10.3`), 'REPEAT:P12.1', 'SELECT:P12.2', 'WHEN:P12.3', 'PLAY:P12.4', ...['PICTURE', 'FLIP', 'CAMERA', 'FRAMES'].map((w) => `${w}:P7.1`), ...['SPRITE', 'MOVE', 'SHOW', 'HIDE', 'GRAB', 'TOUCH', 'HIT'].map((w) => `${w}:P7.2`)]);   // P6.5: ELSEIF   // P3.4: PIXEL (fn_index 32, its jump-table entry and its decompiler row)

export default async function run(ctx) {
  const txt = (p) => Buffer.from(ctx.file(p)).toString('utf8'), problems = [];
  const bad = (m) => { if (problems.length < 20) problems.push(m); };
  const d = JSON.parse(txt('tools/names.json')), rows = d.rows, inc = txt('src/include/ln_names.inc');
  const num = (x) => (x.startsWith('$') ? parseInt(x.slice(1), 16) : parseInt(x, 10));
  // (1)
  if (rows.length !== 130) bad(`(1) ${rows.length} rows, not 130`);   // P12.7: WINDOW; FONT
  if (rows.filter((r) => r.name === 'SPEED').length !== 2) bad('(1) SPEED is not in two rows');
  // the 76 built rows are Leap's own two tables: tools/make-names.mjs checks them against vendor/leap (a unit may not read vendor/) and refuses otherwise; here only their number and shape
  const bk = rows.filter((r) => r.part === 'built' && r.cls === 'KW'), bf = rows.filter((r) => r.part === 'built' && r.cls === 'FN');
  if (bk.length !== 44 || bf.length !== 32) bad(`(1) built rows ${bk.length}+${bf.length} (want 44+32)`);
  const seen = { tok: new Set(), fn: new Set(), op: new Set() };
  for (const r of rows) {
    const v = r.cls === 'KW' ? r.tok : r.idx, set = r.cls === 'KW' ? seen.tok : seen.fn;
    if (set.has(v)) bad(`(1) ${r.cls} value ${v} is used twice`); set.add(v);
    if (r.part !== 'built') {
      if (!r.ny && !BUILT_LATER.has(`${r.name}:${r.part}`)) bad(`(1) ${r.name} (${r.part}) is not NY and no part has recorded building it`);   // P3.3: MODE and PALETTE
      if (r.cls === 'KW' && (v < 68 || v > 103)) bad(`(1) ${r.name} token ${v} outside 68-103`);
      if (r.cls === 'FN' && (v < 32 || v > 50 || v === 49)) bad(`(1) ${r.name} fn_index ${v} outside 32-48 and 50`);
    } else if (r.ny) bad(`(1) built row ${r.name} is NY`);
  }
  for (let t = 68; t <= 103; t++) if (!seen.tok.has(t)) bad(`(1) token ${t} unused`);
  for (let i = 32; i <= 48; i++) if (!seen.fn.has(i)) bad(`(1) fn_index ${i} unused`);
  for (const o of d.opcodes) { if (seen.op.has(o.op)) bad(`(1) opcode ${o.op} twice`); seen.op.add(o.op); if (o.op < 78 || o.op >= d.opcode_pool_first) bad(`(1) opcode ${o.name} ${o.op} outside 78-${d.opcode_pool_first - 1}`); }
  for (let o = 78; o < d.opcode_pool_first; o++) if (!seen.op.has(o)) bad(`(1) opcode ${o} unused`);
  // (2)
  const eq = new Map([...inc.matchAll(/^(\w+) EQU (\$?[0-9A-Fa-f]+)/gm)].map((m) => [m[1], num(m[2])]));
  for (const [k, v] of Object.entries({ BANK_NAMES: 2, NAME_KW_ADDR: 0x2010, NAME_FN_ADDR: 0x2013, NOT_YET_CODE: 72, TOK_NEW_FIRST: 68, OPC_POOL_FIRST: d.opcode_pool_first })) if (eq.get(k) !== v) bad(`(2) ${k} is ${eq.get(k)}, want ${v}`);
  for (const r of rows) if (r.ny) { const n = r.cls === 'KW' ? r.sym : `FNI_${r.name}`, v = r.cls === 'KW' ? r.tok : r.idx; if (eq.get(n) !== v) bad(`(2) ${n} is ${eq.get(n)}, want ${v}`); }
  for (const o of d.opcodes) if (eq.get(`OPC_${o.name}`) !== o.op) bad(`(2) OPC_${o.name} is ${eq.get(`OPC_${o.name}`)}, want ${o.op}`);
  const nEq = [...eq.keys()].filter((k) => /^(TOK_KW_|FNI_|OPC_)/.test(k) && k !== 'OPC_POOL_FIRST').length;
  if (nEq !== rows.filter((r) => r.ny).length + d.opcodes.length) bad(`(2) ${nEq} registry EQUs, want ${rows.filter((r) => r.ny).length + d.opcodes.length}`);
  // (3)
  const bank = ctx.file('out/build/banks/2/bank.bin'), sym = (n) => ctx.sym('file:out/build/banks/2/bank.sym', n);
  const ni = sym('NAME_INDEX') - 0x2000, dec = [];
  for (let g = 0; g < 26; g++) {
    let p = (bank[ni + 2 * g] | (bank[ni + 2 * g + 1] << 8)) - 0x2000;
    for (let guard = 0; bank[p] !== 0 && guard < 200; guard++) {
      const b0 = bank[p], len = b0 & 15, name = String.fromCharCode(...bank.subarray(p + 1, p + 1 + len)), fn = !!(b0 & 0x20), q = p + 1 + len;
      dec.push(fn ? { name, cls: 'FN', ny: !!(b0 & 0x10), argc: bank[q], idx: bank[q + 1], argtype: bank[q + 2], dual: !!(b0 & 0x40) } : { name, cls: 'KW', ny: !!(b0 & 0x10), tok: bank[q], dual: !!(b0 & 0x40) });
      p = q + (fn ? 3 : 1);
      if (name[0] !== String.fromCharCode(65 + g)) bad(`(3) ${name} is in group ${String.fromCharCode(65 + g)}`);
    }
  }
  const key = (r) => JSON.stringify(r.cls === 'KW' ? [r.name, 'KW', r.tok, !!r.ny, r.name === 'SPEED' || r.name === 'PLAY'] : [r.name, 'FN', r.argc, r.idx, r.argtype, !!r.ny, false]);
  const want = new Map(); for (const r of rows) want.set(key(r), (want.get(key(r)) ?? 0) + 1);
  for (const r of dec) { const kk = r.cls === 'KW' ? JSON.stringify([r.name, 'KW', r.tok, r.ny, r.dual]) : JSON.stringify([r.name, 'FN', r.argc, r.idx, r.argtype, r.ny, r.dual]); if (!want.has(kk)) bad(`(3) the bank has a row that names.json does not: ${kk}`); else want.set(kk, want.get(kk) - 1); }
  if (dec.length !== rows.length) bad(`(3) the bank decodes to ${dec.length} rows, names.json has ${rows.length}`);
  // (4)
  // P2.3 code review L1: the table length is counted from the source (one word per `dw` operand from the label to the first line that is not a `dw`), not assumed.
  // P3.3 (plan review H2): the opcode table is VM_OP_TABLE (78 slots, the pinned Leap table in exrom_v2_vm_core.asm) followed by VM_OP_TABLE2 (rom/ln_modes.asm, reached from VM_RUN's illegal-opcode jump).
  // The rule: the two tables together are contiguous, and their length is the highest built opcode + 1; the lowest opcode not built yet is that length.
  const homeSym = txt('out/build/home.sym');
  const count = (file, label) => {   // the table's entries, one per `dw` operand
    const out = []; let inTable = false;
    for (const line of txt(file).split('\n')) {
      const t = line.replace(/;.*$/, '').trim();
      if (!inTable) { if (t === `${label}:`) inTable = true; continue; }
      if (t === '') continue;
      const m = /^dw\s+(.+)$/i.exec(t);
      if (!m) break;
      out.push(...m[1].split(',').map((x) => x.trim()));
    }
    return out;
  };
  const slots1 = count('src/rom/exrom_v2_vm_core.asm', 'VM_OP_TABLE').length, table2 = count('src/rom/ln_modes.asm', 'VM_OP_TABLE2'), slots2 = table2.length;
  if (slots1 !== 78) bad(`(4) VM_OP_TABLE counted ${slots1} slots from the source (Leap's table has 78 and is pinned)`);
  // P5.2: the helper opcodes 106-108 are built above reserved numbers: VM_OP_TABLE2 reaches the highest built opcode, and every number below it that no part has built is the illegal opcode.
  const builtOps = d.opcodes.filter((o) => rows.some((r) => r.name === (o.row ?? o.name) && !r.ny)).map((o) => o.op).sort((a, b) => a - b);
  if (slots2 !== builtOps[builtOps.length - 1] - 77) bad(`(4) VM_OP_TABLE2 has ${slots2} slots, the highest built opcode is ${builtOps[builtOps.length - 1]}`);
  table2.forEach((target, i) => { const built = builtOps.includes(78 + i); if (built === (target === 'VM_ERR_ILLEGAL_OPCODE')) bad(`(4) opcode ${78 + i} is ${built ? 'built but points at the illegal opcode' : `not built but points at ${target}`}`); });
  const ext = /^VM_OP_EXT_COUNT EQU (\d+)/m.exec(txt('src/rom/ln_modes.asm'));
  if (!ext || Number(ext[1]) !== slots2) bad(`(4) VM_OP_EXT_COUNT is ${ext?.[1]}, VM_OP_TABLE2 has ${slots2} slots`);
  if (!/^VM_OP_TABLE: EQU /m.test(homeSym) || !/^VM_OP_TABLE2: EQU /m.test(homeSym)) bad('(4) VM_OP_TABLE or VM_OP_TABLE2 not in home.sym');
  // (5)
  const watched = JSON.parse(txt('tools/watched-addresses.json')).entries.filter((e) => e.kind === 'fetch' && e.addr >= 0x2000 && e.addr < 0x4000).map((e) => e.addr);
  const DATA = new Set(['DB', 'DEFB', 'DW', 'DEFW', 'DS', 'DEFS', 'DM', 'DEFM', 'DZ', 'DC', 'BLOCK', 'ALIGN', 'INCBIN', 'SAVEBIN', 'EQU', 'ORG', 'DEVICE', 'ASSERT', 'INCLUDE']);
  let instr = 0; const hits = [];
  for (const raw of txt('out/build/banks/2/bank.lst').split('\n')) {
    const m = /^( *\d+\+* *)([0-9A-F]{4})(?= |$)/.exec(raw);
    if (!m) continue;
    const field = raw.slice(m[1].length + 5, m[1].length + 17), src = raw.slice(m[1].length + 18);   // the listing's own columns (as tools/t0.mjs parseListing)
    if (field[0] === '~' || !/^[0-9A-F]{2}( |$)/.test(field)) continue;
    const code = src.replace(/;.*$/, ''), toks = code.trim().split(/\s+/).filter(Boolean);
    const mn = ((code.length && !/\s/.test(code[0]) ? toks.slice(1) : toks)[0] ?? '').toUpperCase().replace(/^\./, '');
    if (mn === '' || DATA.has(mn)) continue;
    instr++; const a = parseInt(m[2], 16), first = parseInt(field.slice(0, 2), 16);
    for (const f of [a, ...([0xCB, 0xED, 0xDD, 0xFD, 0x76].includes(first) ? [a + 1] : [])]) if (watched.includes(f)) hits.push(f.toString(16));
  }
  if (hits.length) bad(`(5) a bank-2 instruction fetches a watched address: $${hits.join(', $')}`);
  if (instr < 20) bad(`(5) only ${instr} instructions found in the bank-2 listing`);
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `${slots1}+${slots2} opcode slots (VM_OP_TABLE + VM_OP_TABLE2), ${slots2 - builtOps.length} of them illegal-opcode stubs; ${rows.length} rows (76 built = 44 keywords + 32 functions, ${rows.filter((r) => r.ny).length} reserved NY: tokens 68-99, fn_index 32-48), ${d.opcodes.length} opcodes 78-${d.opcode_pool_first - 1} (pool from ${d.opcode_pool_first}), ${nEq} registry EQUs agree; the built bank 2 decodes to the same ${dec.length} rows; ${instr} bank-2 instructions, none at a watched fetch address` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-registry');
