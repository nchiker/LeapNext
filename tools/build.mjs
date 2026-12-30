// P0.5: LeapNext's build. src/ (Leap's source, unchanged at P0) -> out/build/, then the T0 checks.
//   node tools/build.mjs             build, then T0 (exit 1 on any failure)
//   node tools/build.mjs --verify    recompute T0 over the existing out/build (per-bank CRC included)
//   node tools/build.mjs --selftest  T0 against planted faults, assembled from tiny sources by the pinned sjasmplus: each must fail its own check only
// sjasmplus runs from src/ with -I ../out, so INCLUDE "build/v2_crossbank.inc" is found in out/build/ (the include choice of
// the P0.5 note) and --outprefix puts every SAVEBIN file in out/build/. Nothing is written to src/.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appIdentity } from './app-file.mjs';
import { runT0, bankCrcs, parseListing, R3_ALLOW, BANK_SIZE, MAX_BANKS, ACTIVE } from './t0.mjs';

const LN = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(LN, 'src'), OUT = join(LN, 'out', 'build'), WORK = join(LN, 'out', 'build-selftest');
// The defines of LP Makefile:12 (EXTRA_DEFS, the v2.1.2 release set).
const DEFS = ['-DV2_MAINT_SOUND0', '-DV2_MAINT_AY_BEEP', '-DV2_MAINT_CHIME_C', '-DV2_MAINT_AYB_PERIOD_HOME', '-DV2_MAINT_SHARED_WAIT', '-DV2_MAINT_AYB_PLAY_HOME'];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const BANK_COMPILE = 3;
// P4.4: the HOME names the compile bank calls or reads, as EQUs (from home.sym). Code names here must be in slot 0 (< $2000): T0 'compile bank' checks.
export const BANK3_NAMES = ['COMPILE_CLEAR', 'COMPILE_CLS', 'COMPILE_PAUSE', 'FARCALL', 'FLOATTAB_TEMP_COUNT', 'STRTAB_TEMP_COUNT',
  'LEX_ACCUM_DIGIT', 'MATH_NEGATE16', 'VM_CODE_BASE', 'NUM_PARSE_GUARD', 'MAP_S3', 'MAP_P3', 'CHIP_IDLE', 'MAP_S2', 'MAP_P2', 'MAP_S4', 'MAP_P4'];
function bank3Include(sym) {
  const lines = ['; Generated from HOME\'s symbols by tools/build.mjs for the compile bank. Do not edit.'];
  for (const n of BANK3_NAMES) {
    const m = sym.match(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm'));
    if (!m) fail(`v2_bank3.inc: HOME does not define ${n}`);
    lines.push(`${n} EQU $${m[1].slice(-4)}`);
  }
  return lines.join('\n') + '\n';
}
const fail = (msg) => { console.error('build: STOP: ' + msg); process.exit(1); };

// The listing parser depends on the exact layout of sjasmplus's listing, so the version must be the pinned one [P0.5 code review F7].
export const versionProblem = (actual, pinned) => (pinned ? (actual === pinned ? null : `sjasmplus is "${actual}" but vendor/PINS.json pins "${pinned}"`) : 'vendor/PINS.json has no sjasmplus version: run node tools/pin.mjs');
function checkSjasmplus() {
  const pins = join(LN, 'vendor', 'PINS.json');
  if (!existsSync(pins)) fail('vendor/PINS.json is missing: run node tools/pin.mjs (it pins the sjasmplus version)');
  const r = spawnSync('sjasmplus', ['--version'], { encoding: 'utf8' });
  const actual = ((r.stdout ?? '') + (r.stderr ?? '')).split('\n')[0].trim();   // the banner is printed on stderr
  const problem = versionProblem(actual, JSON.parse(readFileSync(pins, 'utf8')).versions?.sjasmplus);
  if (problem) fail(problem);
}

// The rule of LP tools/sjasmplus_strict.sh: a non-zero exit, or a truncated or overflowed image, fails.
function sjasmplus(args) {
  const r = spawnSync('sjasmplus', args, { cwd: SRC, encoding: 'utf8', maxBuffer: 1 << 28 });
  const text = (r.stdout ?? '') + (r.stderr ?? '');
  if (r.status !== 0) fail(`sjasmplus ${args.slice(-1)[0]} exited ${r.status}: ${text.trim().split('\n').slice(-6).join(' | ')}`);
  if (/warning: Negative BLOCK|warning\[shortblock\]/.test(text)) fail(`sjasmplus ${args.slice(-1)[0]}: refusing a truncated or overflowed image`);
  return text;
}

// The bank sources are src/banks/bankN-name.asm; N is the bank number and must equal the index, so adding or removing a file cannot
// renumber the banks silently (the bank constants in HOME's far calls would be wrong without an error) [F8].
export function bankSources(names) {
  const bad = names.filter((n) => !/^bank\d+-.+\.asm$/.test(n));
  if (bad.length) return { error: `src/banks/${bad[0]}: a bank source is named bankN-name.asm (N = bank number)` };
  const sorted = names.slice().sort((a, b) => Number(/^bank(\d+)/.exec(a)[1]) - Number(/^bank(\d+)/.exec(b)[1]));
  for (let i = 0; i < sorted.length; i++) {
    const n = Number(/^bank(\d+)/.exec(sorted[i])[1]);
    if (n !== i) return { error: `src/banks/${sorted[i]} is bank ${n} but is number ${i} in order: numbers must run 0..${sorted.length - 1} with no gap or repeat` };
  }
  return { files: sorted };
}
// The date in build.json stays the old one while the images are unchanged, so a rebuild on a new day does not change the file (and rerun the
// units that read it) [F10]. BUILD_DATE overrides.
export const stableDate = (old, images, today) => (process.env.BUILD_DATE || (old && old.date && JSON.stringify(old.images) === JSON.stringify(images) ? old.date : today));

// ---- the app build (docs/parts/APP.md): a second set, with -DLN_APP, its own include root (<root>/build/...) and bank 7 ----
// The HOME names bank 7 calls or reads, as EQUs (from the app HOME's symbols). Code names called directly must be in slot 0 (< $2000).
export const APP_NAMES = ['FARCALL', 'WIN_RESHOW', 'MAP_S2', 'MAP_P2', 'CHIP_IDLE', 'IO_READ_KEY', 'GFX_PRINT_STRING_ATTR', 'GFX_STATUS_BAR', 'V2_STATUS_APPEND', 'V2_STATUS_BUF', 'V2_RUNTIME_MSG',
  'V2_MSG_LINE', 'CUR_EDIT_INDEX', 'KBD_KEYHIT', 'KBD_REPEAT', 'KBD_LASTK', 'VM_HALTED', 'VM_ERROR_CODE', 'WIN_FIT', 'CODE_HEAD', 'CODE_NB', 'LN_CHUNK_BUF', 'IO_SCAN_TABLE', 'FS_OWN', 'FS_NETL',
  'RND_STATE', 'FRAMES', 'GATE_SHOWN', 'NK_NOW', 'APP_E_INIT', 'APP_E_LOAD', 'APP_E_END'];
const APP_ALIAS = { LN_CHUNK_BUF: 'CHUNK_BUF' };
function appInclude(sym) {
  const lines = ['; generated by tools/build.mjs from <app>/build/home.sym: the HOME names bank 7 uses (docs/parts/APP.md)'];
  for (const n of APP_NAMES) {
    if (n.startsWith('APP_E_')) continue;   // the bank's own entries: HOME's side of them is in app-home.asm's EQUs
    const m = sym.match(new RegExp(`^${APP_ALIAS[n] ?? n}: EQU 0x([0-9A-Fa-f]+)`, 'm'));
    if (!m) fail(`v2_app.inc: HOME does not define ${n}`);
    lines.push(`${n} EQU $${m[1].slice(-4)}`);
  }
  return lines.join('\n') + '\n' + 'APP_E_INIT EQU $2010\nAPP_E_LOAD EQU $2013\nAPP_E_END EQU $2016\n';
}

// root: the set's own root under the project ('out' ordinary, 'out/app' the app set): sjasmplus gets -I ../<root>, everything lands in <root>/build.
function build(root = 'out', app = false) {
  const OUT = join(LN, ...root.split('/'), 'build'), I = `../${root}`, B = `../${root}/build`, R = `${root}/build`;
  const defs = app ? [...DEFS, '-DLN_APP=1'] : DEFS;
  if (!existsSync(join(SRC, 'rom/v2_home.asm'))) fail('src/rom is missing');
  checkSjasmplus();
  const bs = bankSources(readdirSync(join(SRC, 'banks')).filter((n) => n.endsWith('.asm')));
  if (bs.error) fail(bs.error);
  const sources = bs.files.map((f) => ({ src: `banks/${f}` }));
  if (app) sources.push({ src: 'app/bank7-app.asm' });
  if (app && sources.length !== 8) fail(`the app set is bank 7 on top of seven banks; src/banks has ${bs.files.length}`);
  if (sources.length > MAX_BANKS) fail(`${sources.length} banks > ${MAX_BANKS} (more would need H3, which is not approved)`);
  let old = null;
  try { old = JSON.parse(readFileSync(join(OUT, 'build.json'), 'utf8')); } catch { /* first build */ }
  rmSync(OUT, { recursive: true, force: true });   // OUT is always under <LeapNext>/out
  mkdirSync(OUT, { recursive: true });
  const prefix = (dir) => `--outprefix=${dir}/`;
  // 1 HOME
  sjasmplus([...defs, '-I', I, prefix(B), `--sym=${B}/home.sym`, `--lst=${B}/home.lst`, 'rom/v2_home.asm']);
  const home = readFileSync(join(OUT, 'v2_home.bin'));
  const buildId = sha(home).slice(0, 12);
  // 2 the HOME names the compile bank needs (P4.4), then that bank: the EXROM needs the compiler's cell names from its symbol file
  writeFileSync(join(OUT, 'v2_bank3.inc'), bank3Include(readFileSync(join(OUT, 'home.sym'), 'utf8')));
  if (app) writeFileSync(join(OUT, 'v2_app.inc'), appInclude(readFileSync(join(OUT, 'home.sym'), 'utf8')));
  const parts = new Array(sources.length);
  const bankBuild = (i) => {
    const f = sources[i].src, dir = join(OUT, 'banks', String(i));
    mkdirSync(dir, { recursive: true });
    sjasmplus([...defs, `-DBANK_NUMBER=${i}`, `-DBUILD_ID_HI=0x${buildId.slice(0, 2)}`, `-DBUILD_ID_LO=0x${buildId.slice(2, 4)}`, '-I', I, prefix(`${B}/banks/${i}`),
      `--sym=${B}/banks/${i}/bank.sym`, `--lst=${B}/banks/${i}/bank.lst`, f]);
    const bin = readFileSync(join(dir, 'bank.bin'));
    if (bin.length !== BANK_SIZE) fail(`bank ${i} (${f}): bank.bin is ${bin.length} B, not ${BANK_SIZE}`);
    parts[i] = bin;
  };
  bankBuild(BANK_COMPILE);
  // 3 the cross-bank include, from HOME's symbols (and the compile bank's cell names), then EXROM
  const py = spawnSync('python3', ['-I', '-B', 'tools/leap/write_v2_crossbank.py', `${R}/home.sym`, `${R}/v2_crossbank.inc`, `${R}/banks/${BANK_COMPILE}/bank.sym`], { cwd: LN, encoding: 'utf8' });
  if (py.status !== 0) fail('write_v2_crossbank.py failed: ' + (py.stderr || py.stdout).trim());
  sjasmplus([...defs, `-DBUILD_ID_HI=0x${buildId.slice(0, 2)}`, `-DBUILD_ID_LO=0x${buildId.slice(2, 4)}`, '-I', I, prefix(B), `--sym=${B}/exrom.sym`, `--lst=${B}/exrom.lst`, 'rom/v2_exrom.asm']);
  const ex = readFileSync(join(OUT, 'v2_exrom.bin'));
  // 4 the other 8K banks: one per src/banks/bankN-*.asm, numbered by N (= index)
  sources.forEach((_, i) => { if (i !== BANK_COMPILE) bankBuild(i); });
  const banks = Buffer.concat(parts);
  // the build identity of the app set: hashed with its own field zero, then written into bank 7 (the per-bank CRC below is taken after)
  let appInfo = null;
  if (app) {
    const sym7 = readFileSync(join(OUT, 'banks', '7', 'bank.sym'), 'utf8'), home_ = readFileSync(join(OUT, 'home.sym'), 'utf8');
    const val = (text, n) => { const m = text.match(new RegExp(`^${n.replace('.', '\\.')}: EQU 0x([0-9A-Fa-f]+)`, 'm')); if (!m) fail(`app.json: no symbol ${n}`); return parseInt(m[1], 16); };
    const at = 7 * BANK_SIZE + val(sym7, 'APP_ID') - 0x2000;
    const identity = appIdentity(home, ex, banks, at);
    identity.copy(banks, at);
    identity.copy(parts[7], at - 7 * BANK_SIZE);
    writeFileSync(join(OUT, 'banks', '7', 'bank.bin'), parts[7]);
    appInfo = { APP_GO: val(home_, 'APP_GO'), V2_COMMAND_LOOP: val(home_, 'V2_COMMAND_LOOP'), BASE: val(home_, 'V2_COMPILE_RUN.base'), identity: identity.toString('hex'), identity_at: at };
  }
  // 5 the outputs
  writeFileSync(join(OUT, 'leapnext-0.rom'), home);
  writeFileSync(join(OUT, 'leapnext-1.rom'), ex);
  writeFileSync(join(OUT, 'leapnext-banks.bin'), banks);
  // P2.3 code review L6: test fixtures for t2:p23-shim-bank-count, one file per bank count 1-9 (the build's banks cut, or padded with $FF banks), so the unit reads files and keeps a footprint.
  if (!app) mkdirSync(join(OUT, 'test-banks'), { recursive: true });
  for (let n = 1; !app && n <= 9; n++) { const img = Buffer.alloc(n * BANK_SIZE, 0xFF); banks.copy(img, 0, 0, Math.min(banks.length, img.length)); writeFileSync(join(OUT, 'test-banks', `${n}.bin`), img); }
  // 6 build.json
  const images = { home: { size: home.length, sha256: sha(home) }, ex: { size: ex.length, sha256: sha(ex) }, banks: { size: banks.length, sha256: sha(banks) } };
  const json = {
    build_id: buildId,
    date: stableDate(old, images, new Date().toISOString().slice(0, 10)),
    images,
    banks: bankCrcs(banks).map((crc32, index) => ({ index, crc32, source: `src/${sources[index].src}` })),
    defs,
  };
  writeFileSync(join(OUT, 'build.json'), JSON.stringify(json, null, 2) + '\n');
  if (appInfo) writeFileSync(join(OUT, 'app.json'), JSON.stringify(appInfo, null, 2) + '\n');
}

export function loadBuild(root = 'out') {
  const OUT = join(LN, ...root.split('/'), 'build');
  const rd = (n) => readFileSync(join(OUT, n));
  const json = JSON.parse(rd('build.json').toString());
  const sym = readFileSync(join(OUT, 'home.sym'), 'utf8');
  const val = (name) => { const m = sym.match(new RegExp(`^${name}: EQU 0x([0-9A-Fa-f]+)`, 'm')); return m ? parseInt(m[1], 16) : null; };
  const start = val('SHIM_START'), end = val('SHIM_END'), copyStart = val('SHIM_COPY_START'), copyEnd = val('SHIM_COPY_END');
  const reg = spawnSync(process.execPath, [join(LN, 'tools', 'make-names.mjs'), '--check'], { encoding: 'utf8' });
  return {
    registry: { code: reg.status ?? 1, text: (reg.stderr ?? '') + (reg.stdout ?? '') },
    home: rd('leapnext-0.rom'), ex: rd('leapnext-1.rom'), banks: rd('leapnext-banks.bin'), json,
    homeLst: rd('home.lst').toString(), exromLst: rd('exrom.lst').toString(), homeSym: sym, exromSym: rd('exrom.sym').toString(),
    removed: JSON.parse(readFileSync(join(LN, 'tools', 'removed-symbols.json'), 'utf8')),
    leapNames: [...new Set(['exrom.sym', 'test_basic.sym'].flatMap((f) => [...readFileSync(join(LN, 'vendor/leap/build', f), 'utf8').matchAll(/^(\S+?):* EQU /gm)].map((m) => m[1])))],
    bankLsts: json.banks.map((b) => readFileSync(join(OUT, 'banks', String(b.index), 'bank.lst'), 'utf8')),
    bankSyms: json.banks.map((b) => readFileSync(join(OUT, 'banks', String(b.index), 'bank.sym'), 'utf8')),
    bank3Inc: rd('v2_bank3.inc').toString(),
    shim: start !== null && end !== null ? { start, end, ...(copyStart !== null && copyEnd !== null ? { copyStart, copyEnd } : {}) } : null,
    coldStart: val('V2_COLD_START'),
    watched: JSON.parse(readFileSync(join(LN, 'tools', 'watched-addresses.json'), 'utf8')),
  };
}

function report(results) {
  let failed = 0;
  for (const r of results) { console.log(`T0 ${r.status.padEnd(4)} ${r.name}: ${r.detail}`); if (r.status === 'FAIL') failed++; }
  return failed;
}

// ---- --selftest: every planted fault must fail its own check, and no other ----
// The listings of the planted faults come from the pinned sjasmplus, assembled from tiny sources in out/build-selftest/ [F3]: the parser is
// tested against what the assembler really writes, not against a layout this file invents.
function assemble(name, text, extra = {}) {
  mkdirSync(WORK, { recursive: true });
  writeFileSync(join(WORK, `${name}.asm`), text);
  for (const [f, t] of Object.entries(extra)) writeFileSync(join(WORK, f), t);
  const r = spawnSync('sjasmplus', [`--lst=${name}.lst`, `${name}.asm`], { cwd: WORK, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`planted source ${name} did not assemble: ${((r.stdout ?? '') + (r.stderr ?? '')).trim().split('\n').slice(-4).join(' | ')}`);
  return readFileSync(join(WORK, `${name}.lst`), 'utf8');
}
const HDR = '    DEVICE NOSLOT64K\n';
const at = (org, ...lines) => `${HDR}    ORG $${org.toString(16)}\n${lines.join('\n')}\n`;
const comments = (n) => '; filler\n'.repeat(n);

function selftest() {
  checkSjasmplus();
  const base = loadBuild();
  for (const k of Object.keys(ACTIVE)) ACTIVE[k] = false;   // the gates of the real build are off here: a plant forces the one check it is about
  const clone = () => ({ ...base, home: Buffer.from(base.home), banks: Buffer.from(base.banks), json: JSON.parse(JSON.stringify(base.json)), bankLsts: [...base.bankLsts], shim: base.shim ? { ...base.shim } : null });
  const N = { wiring: 'shim wiring', sizes: 'sizes', headers: 'bank headers', crc: 'per-bank CRC', listings: 'listings parse', f55: 'no instruction at $0055', f1a45: 'no instruction at $1A45', watched: 'watched address before the shim', shim: 'shim containment', cross: 'no cross-bank CALL/JP', r3: 'R3 register pair', bank3: 'compile bank', fence: 'compile fence', removed: 'removed names', registry: 'registry', noexrom: 'no EXROM', edfence: 'editor fence' };
  let bad = 0;
  const tally = (ok, line) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`); if (!ok) bad++; };
  const failing = (b, force) => runT0(b, { force }).filter((r) => r.status === 'FAIL').map((r) => r.name);
  const plant = (label, want, make, force = []) => {
    const f = failing(make(clone()), force), ok = f.length === 1 && f[0] === want;
    tally(ok, `planted: ${label} -> fails [${f.join(', ') || 'nothing'}]${ok ? '' : ` (wanted only "${want}")`}`);
  };
  const clean = (label, make, force = []) => {
    const f = failing(make(clone()), force);
    tally(f.length === 0, `control: ${label} -> fails [${f.join(', ') || 'nothing'}]`);
  };
  // a planted listing from a tiny source, into the HOME listing or into the bank listings
  const home = (src) => (b) => { b.homeLst = src; return b; };
  const bank = (src) => (b) => { b.bankLsts = [...base.bankLsts, src]; return b; };   // P5.1: an EXTRA listing: HOME far-calls bank 0, so a planted listing may not stand in for a real bank (its sites would fail for that, not for the plant)
  const homeAt = (name, org, ...lines) => assemble(name, at(org, ...lines));

  clean('the real build, gates off', (b) => b);
  // P4.4: the compile bank: one plant each
  clean('the real build with the compile bank and fence checks forced on', (b) => b, ['compilebank', 'compilefence', 'editorfence', 'noexrom']);
  plant('a bank-3 entry slot that jumps one byte past its label', N.bank3, (b) => { b.banks[3 * BANK_SIZE + 0x13] += 1; b.json.banks = b.json.banks.map((x, i) => ({ ...x, crc32: bankCrcs(b.banks)[i] })); return b; }, ['compilebank']);
  // the operand scan: one plant for each place a 16-bit word can sit ($3F80 has no bank-3 byte; $D000 is in the EXROM range)
  const b3 = (name, line) => (b) => { b.bankLsts[3] += assemble(name, at(0x3F00, line)); return b; };
  [['a DW word into HOME chunk 1', '    dw $3F80'], ['ld de,(nn) (ED 5B) from HOME chunk 1', '    ld de,($3F80)'], ['ld (nn),bc (ED 43) into HOME chunk 1', '    ld ($3F80),bc'],
    ['ld ix,nn (DD 21) into HOME chunk 1', '    ld ix,$3F80'], ['ld (nn),iy (FD 22) into HOME chunk 1', '    ld ($3F80),iy'], ['a ld hl,nn in the EXROM range', '    ld hl,$D000'],
    ['a DW word in the EXROM range', '    dw $D000'], ['a CALL into the EXROM range', '    call $D000']].forEach(([label, line], i) => plant(`bank 3: ${label}`, N.fence, b3(`p44_op${i}`, line), ['compilefence']));
  for (const v of [8, 0x20]) plant(`bank 3: one RST $${v.toString(16).padStart(2, '0')} above the allowed count`, N.bank3, b3(`p44_rst${v}`, `    rst $${v.toString(16).padStart(2, '0')}`), ['compilebank']);
  plant('a bank-3 CALL into HOME chunk 1', N.fence, (b) => { b.bankLsts[3] += assemble('p44_fence', at(0x3F00, '    call $3F80')); return b; }, ['compilefence']);   // an address with no bank-3 instruction (a HOME name can only get in through v2_bank3.inc, which is checked)
  // P4.4-2: the RST $30 site form in HOME, and the vector
  plant('a HOME rst $30 with no DB/DW record after it', N.cross, (b) => { b.homeLst += assemble('p442_rst0', at(0x3F80, '    rst $30\n    nop')); return b; }, ['crossbank']);
  plant('the $0030 vector does not jump to FARCALL', N.cross, (b) => { b.home[0x31] += 1; return b; }, ['crossbank']);
  // P4.4-2: no EXROM, and the editor's bank
  const addHome = (name, line) => (b) => { b.homeLst += assemble(name, at(0x3F80, line)); return b; };
  plant('a HOME instruction that names the old EXROM range', N.noexrom, addHome('p442_nx0', '    ld hl,$D000'), ['noexrom']);
  plant('one more HOME instruction that names the top of the run tables', N.noexrom, addHome('p44b_nx3', 'RUN_TOP EQU $DC00\n    ld hl,RUN_TOP\n    ld hl,RUN_TOP\n    ld hl,RUN_TOP\n    ld hl,RUN_TOP'), ['noexrom']);
  plant('a write of $F4 that can select chunk 6', N.noexrom, addHome('p442_nx1', '    ld a,$40\n    out ($F4),a'), ['noexrom']);
  plant('a paging name defined again', N.noexrom, (b) => { b.exromSym += 'BANK_PAGE_EXROM_IN: EQU 0x00000EAF\n'; return b; }, ['noexrom']);
  const b4 = (name, line) => (b) => { b.bankLsts[4] += assemble(name, at(0x3F80, line)); return b; };
  plant('a bank-4 CALL into HOME chunk 1', N.edfence, b4('p442_ed0', '    call $3F00'), ['editorfence']);
  plant('a bank-4 DW word into HOME chunk 1', N.edfence, b4('p442_ed2', '    dw $3F00'), ['editorfence']);
  plant('a bank-4 RST $28 (the calculator is chunk 1)', N.edfence, b4('p442_ed3', '    rst $28'), ['editorfence']);
  plant('a bank-4 gate call into HOME other than the listed ones', N.edfence, b4('p442_ed1', 'FARCALL EQU $0056\n    call FARCALL\n    db $FF\n    dw $0100'), ['editorfence']);
  clean('the real shim with the P1.1 gates (watched, shim containment, shim wiring) forced on', (b) => b, ['watched', 'shim', 'wiring']);
  plant('a 16,383-byte HOME', N.sizes, (b) => { b.home = b.home.subarray(0, 16383); return b; });
  plant('a bank header with the wrong bank number', N.headers, (b) => { b.banks[3] = 1; b.json.banks = b.json.banks.map((x, i) => ({ ...x, crc32: bankCrcs(b.banks)[i] })); return b; });
  plant('BANKS_NEEDED (the shim\'s floor) is not the number of bank sources: 8 in home.sym, 7 banks', N.headers, (b) => { b.homeSym = b.homeSym.replace(/^(BANKS_NEEDED: EQU 0x)0*7$/m, '$1' + '00000008'); return b; });
  plant('BANKS_NEEDED missing from home.sym', N.headers, (b) => { b.homeSym = b.homeSym.replace(/^BANKS_NEEDED: EQU .*$/m, ''); return b; });
  plant('make-names --check fails (a registry file differs from names.json)', N.registry, (b) => { b.registry = { code: 1, text: 'src/include/ln_names.inc: differs from what tools/names.json generates' }; return b; });
  plant('a CRC mismatch (a data byte changed, build.json not)', N.crc, (b) => { b.banks[100] ^= 0xFF; return b; });
  plant('a listing line with an address and bytes in a layout the parser does not know', N.listings, (b) => { b.homeLst += '12*   0055 AA           nop\n'; return b; });

  // $0055: every way an instruction can fetch it (the real Leap listing has `xor d` there too)
  clean('the real build with the no0055 check forced on (P2.1: nothing is at $0055; Leap\'s `xor d` is gone)', (b) => b, ['no0055']);
  const f55 = [
    ['a 4-space nop at $0055', 0x55, '    nop'], ['a tab-indented ret at $0055', 0x55, '\tret'], ['a tab-indented nop at $0055', 0x55, '\tnop'], ['a 1-space nop at $0055', 0x55, ' nop'],
    ['READBYTE xor d: a label, then the instruction', 0x55, 'READBYTE xor d'], ['a labelled `lbl: nop`', 0x55, 'lbl: nop'],
    ['a prefixed `ld ix,0` at $0054 (the byte at $0055 is fetched as an opcode)', 0x54, '    ld ix,0'], ['`rlc b` at $0054 (CB prefix)', 0x54, '    rlc b'],
    ['`im 1` at $0054 (ED prefix)', 0x54, '    im 1'], ['`halt` at $0054 (a halted CPU fetches the next address)', 0x54, '    halt'],
  ];
  f55.forEach(([label, org, line], i) => plant(label + ' (check forced on)', N.f55, home(homeAt(`f55_${i}`, org, line)), ['no0055']));
  plant('a macro whose body line is a tab-indented ret, expanded at $0055 (check forced on)', N.f55, home(assemble('f55_macro', `${HDR}M0 MACRO\n\tret\n    ENDM\n    ORG $55\n    M0\n`)), ['no0055']);
  plant('ret at $0055 on line 10,002 of the file (5-digit line numbers; check forced on)', N.f55, home(assemble('f55_long', `${HDR}${comments(9998)}    ORG $55\n\tret\n`)), ['no0055']);
  plant('ret at $0055 in an included file after 10,000 lines (the `+` mark; check forced on)', N.f55, home(assemble('f55_inc', `${HDR}    ORG $55\n    include "f55_inc.i"\n`, { 'f55_inc.i': `${comments(10001)}\tret\n` })), ['no0055']);
  [['a DB byte at $0055', 0x55, '    DB $AA'], ['`ld a,$AA` at $0054 (the byte at $0055 is an operand, read not fetched)', 0x54, '    ld a,$AA'], ['a nop at $0056', 0x56, '    nop'],
    ['`NAME:DEFS 2` at $0055 (label with a colon, then data)', 0x55, 'NAME:DEFS 2'], ['`lbl: DB $AA` at $0055', 0x55, 'lbl: DB $AA'], ['a DW at $0055', 0x55, '    DW $1234'],
  ].forEach(([label, org, line], i) => clean(`${label} (check forced on)`, home(homeAt(`f55c_${i}`, org, line)), ['no0055']));

  // $1A45 (RUNBOOK 12.3): the watched address that stays live after the shim; every way an instruction can fetch it
  clean('the real build with the no1a45 check (nothing fetches $1A45)', (b) => b);
  [['a nop at $1A45', 0x1A45, '    nop'], ['a labelled `lbl: inc hl` at $1A45', 0x1A45, 'lbl: inc hl'], ['`ld ix,0` at $1A44 (the byte at $1A45 is fetched as an opcode)', 0x1A44, '    ld ix,0'], ['`halt` at $1A44', 0x1A44, '    halt'],
  ].forEach(([label, org, line], i) => plant(label, N.f1a45, home(homeAt(`f1a45_${i}`, org, line))));
  [['a DB byte at $1A45', 0x1A45, '    DB $AA'], ['`ld a,$AA` at $1A44 (operand, not fetched)', 0x1A44, '    ld a,$AA'], ['a nop at $1A46', 0x1A46, '    nop']].forEach(([label, org, line], i) => clean(label, home(homeAt(`f1a45c_${i}`, org, line))));

  // P2.1: the removed names (plan review finding 3). The listings come from the pinned assembler; the name lists are those of tools/removed-symbols.json.
  const R = ['removed'], rm = (f) => (b) => { b.removed = JSON.parse(JSON.stringify(b.removed)); f(b.removed); return b; };
  clean('the real build with the removed-names gate forced on', (b) => b, R);
  plant('a listed name defined in home.sym (OP_CALL_EXT)', N.removed, (b) => { b.homeSym += 'OP_CALL_EXT: EQU 0x0000200A\n'; return b; }, R);
  plant('a listed name defined in exrom.sym (STORAGE_SAVE)', N.removed, (b) => { b.exromSym += 'STORAGE_SAVE: EQU 0x0000C523\n'; return b; }, R);
  plant('a local of a listed name defined (SA_GAP.big)', N.removed, (b) => { b.homeSym += 'SA_GAP.big: EQU 0x00003CD0\n'; return b; }, R);
  plant('a Leap symbol lost and on no list (V2_NUM taken off also_lost)', N.removed, rm((r) => { for (const g of r.also_lost) g.names = g.names.filter((n) => n !== 'V2_NUM'); }), R);
  plant('a byte-bearing line that names a listed name through a DEFINE alias (the listing shows the substituted text)', N.removed,
    (b) => { b.homeLst = assemble('rm_alias', at(0x1000, 'SA_W EQU $2000', '    DEFINE ALIAS SA_W', '    call ALIAS')); return b; }, R);
  plant('a byte-bearing line `call EXT2_LOOKUP` in the EXROM listing', N.removed, (b) => { b.exromLst = assemble('rm_call', at(0x1000, 'EXT2_LOOKUP EQU $2000', '    call EXT2_LOOKUP')); return b; }, R);
  clean('a listed name inside a string literal on a byte-bearing line (DB "SA_W")', (b) => { b.homeLst = assemble('rm_str', at(0x1000, '    DB "SA_W"')); return b; }, R);
  clean('a listed name in a skipped IF 0 body', (b) => { b.homeLst = assemble('rm_if', at(0x1000, 'SA_W EQU $2000', '    IF 0', '    call SA_W', '    ENDIF', '    nop')); return b; }, R);
  clean('a listed name in a macro definition body that is never expanded', (b) => { b.homeLst = assemble('rm_mac', at(0x1000, 'SA_W EQU $2000', 'M1 MACRO', '    call SA_W', '    ENDM', '    nop')); return b; }, R);
  clean('a listed name in a comment, and a longer name that contains it (MY_SA_GAP_X)', (b) => { b.homeLst = assemble('rm_word', at(0x1000, 'MY_SA_GAP_X EQU $2000', '    call MY_SA_GAP_X ; SA_GAP', '    nop')); return b; }, R);

  // the watched list against the shim range
  plant('a shim range containing $0D31 (check forced on)', N.watched, (b) => { b.shim = { start: 0x0D00, end: 0x0D40 }; return b; }, ['watched']);
  clean('a shim range at $3EF2-$3FFF (check forced on)', (b) => { b.shim = { start: 0x3EF2, end: 0x3FFF }; return b; }, ['watched']);

  // the shim must not leave its range (P1.1 gate), except by its final JP
  const shimOf = (lst) => (b) => { const ls = lst.split('\n').map((l) => /^ *\d+\+* *([0-9A-F]{4})/.exec(l)).filter(Boolean).map((m) => parseInt(m[1], 16)); b.homeLst = lst; b.shim = { start: 0x3EF2, end: Math.max(...ls) }; return b; };
  plant('a shim that CALLs outside its range', N.shim, shimOf(assemble('shim_call', at(0x3EF2, '    call $0100', '    nop', '    jp $0100'))), ['shim']);
  plant('a shim that RSTs $08 (the TRAP address)', N.shim, shimOf(assemble('shim_rst', at(0x3EF2, '    rst $08', '    nop', '    jp $0100'))), ['shim']);
  plant('a shim with a JR leaving its range', N.shim, shimOf(assemble('shim_jr', at(0x3EF2, '    jr $3F40', '    nop', '    jp $0100'))), ['shim']);
  plant('a shim that ends in a CALL outside its range', N.shim, shimOf(assemble('shim_end', at(0x3EF2, '    nop', '    call $0100'))), ['shim']);
  // transfers whose target the listing cannot give, and a conditional final JP [N8]
  plant('a shim with a RET', N.shim, shimOf(assemble('shim_ret', at(0x3EF2, '    nop', '    ret', '    jp $0100'))), ['shim']);
  plant('a shim with a conditional RET (RET NZ)', N.shim, shimOf(assemble('shim_retcc', at(0x3EF2, '    nop', '    ret nz', '    jp $0100'))), ['shim']);
  plant('a shim with a RETI', N.shim, shimOf(assemble('shim_reti', at(0x3EF2, '    nop', '    reti', '    jp $0100'))), ['shim']);
  plant('a shim with a RETN', N.shim, shimOf(assemble('shim_retn', at(0x3EF2, '    nop', '    retn', '    jp $0100'))), ['shim']);
  plant('a shim with JP (HL)', N.shim, shimOf(assemble('shim_jphl', at(0x3EF2, '    nop', '    jp (hl)', '    jp $0100'))), ['shim']);
  plant('a shim with JP (IX)', N.shim, shimOf(assemble('shim_jpix', at(0x3EF2, '    nop', '    jp (ix)', '    jp $0100'))), ['shim']);
  plant('a shim with JP (IY)', N.shim, shimOf(assemble('shim_jpiy', at(0x3EF2, '    nop', '    jp (iy)', '    jp $0100'))), ['shim']);
  plant('a shim whose final JP is conditional (JP NZ,nn)', N.shim, shimOf(assemble('shim_jpcc', at(0x3EF2, '    nop', '    jp nz,$0100'))), ['shim']);
  clean('a shim with inner JR/JP and one final continuation JP', shimOf(assemble('shim_ok', at(0x3EF2, '    jr skip', '    nop', 'skip:', '    jp inner', 'inner: nop', '    jp $0000', '    jp $0100'))), ['shim']);

  // the shim wiring (P1.1): bytes of the real image or of the real listing changed, then the check forced on
  plant('shim wiring: HOME $0002 changed (the JP at $0001 no longer goes to SHIM_START)', N.wiring, (b) => { b.home[2] ^= 0x01; return b; }, ['wiring']);
  plant('shim wiring: the copy loop is LDDR (ED B8), not LDIR', N.wiring, (b) => { b.home[b.shim.copyStart + 1] = 0xB8; return b; }, ['wiring']);
  plant('shim wiring: SHIM_COPY_END is not SHIM_COPY_START + 2', N.wiring, (b) => { b.shim.copyEnd += 1; return b; }, ['wiring']);
  plant('shim wiring: SHIM_END above $3FFF', N.wiring, (b) => { b.shim.end = 0x4000; return b; }, ['wiring']);
  plant('shim wiring: the final JP goes to $0200, not V2_COLD_START', N.wiring, (b) => {
    const re = /(C3 00 01 +jp V2_COLD_START)/;
    if (!re.test(b.homeLst)) throw new Error('the listing has no `jp V2_COLD_START` line to plant in');
    b.homeLst = b.homeLst.replace(re, (x) => x.replace('C3 00 01', 'C3 00 02')); return b;
  }, ['wiring']);
  plant('shim wiring: the symbols are missing (SHIM_COPY_START)', N.wiring, (b) => { delete b.shim.copyStart; return b; }, ['wiring']);

  // cross-bank transfers: each variant the review found, then the same-bank transfers that must pass
  const bankHdr = `${HDR}    ORG $2000\nFOREIGN EQU $2013\n`;
  const cb = [
    ['JP $2030 with 4 spaces', '    JP $2030'], ['JP $2030 with a tab', '\tJP $2030'], ['JP $2030 with 8 spaces', '        JP $2030'], ['CALL nz,$2030', '    CALL nz,$2030'],
    ['JP FOREIGN, an EQU of $2013 (a line of this bank sits at $2013)', '    JP FOREIGN\n    ORG $2013\nhere13: nop'], ['JP $2010 (the JP table address)', '    JP $2010'],
  ];
  cb.forEach(([label, lines], i) => plant(`${label} in a bank listing (check forced on)`, N.cross, bank(assemble(`cb_${i}`, `${bankHdr}start: nop\n${lines}\n`)), ['crossbank']));
  // listing lines marked `~` assemble nothing: a macro definition and a skipped IF body must not define labels [N7]
  plant('JP FOREIGN where FOREIGN is only a label inside a skipped IF 0 body at $2013 (check forced on)', N.cross,
    bank(assemble('cb_skipif', `${bankHdr}start: nop\n    ORG $2013\n    IF 0\nFOREIGN: nop\n    ENDIF\n    JP FOREIGN\n`)), ['crossbank']);
  plant('JP FOREIGN where FOREIGN is only a label inside a macro definition at $2013 (check forced on)', N.cross,
    bank(assemble('cb_macrodef', `${bankHdr}start: nop\n    ORG $2013\nM0 MACRO\nFOREIGN: nop\n    ENDM\n    JP FOREIGN\n`)), ['crossbank']);
  tally(parseListing(assemble('n7_parse', `${bankHdr}start: nop\nM0 MACRO\nmlab: nop\n    ENDM\n    IF 0\nskip: nop\n    ENDIF\n    M0\n`)).every((l) => l.label !== 'skip' && !(l.label === 'mlab' && l.bytes.length === 0)) , 'listing parser: `~` lines (macro definition, skipped IF body) give no label; the expansion line keeps its label');
  clean('same-bank transfers: JP/CALL to labels (no colon, colon, .local, cc), JP (HL), JR, DJNZ, JP/CALL outside $2000-$3FFF (check forced on)', bank(assemble('cb_ok',
    `${bankHdr}start: nop\nentry2 nop\nlbl3:\n    JP start\n    CALL nz,entry2\n\tJP lbl3\n.loc nop\n    JP .loc\n    JP (HL)\n    JR start\n    DJNZ start\n    JP $0100\n    CALL $4000\n`)), ['crossbank']);

  // P2.2: the FARCALL site form and values, the RST ban (crossbank a, b, c), and R3 (the register pair only in slot 0 and the shim)
  const XB = ['crossbank'], R3 = ['r3'];
  const bankSrc = (name, ...lines) => assemble(name, `${HDR}FARCALL EQU $56\n    ORG $2010\n    JP lab0\n    ORG $2030\nlab0: ret\n${lines.join('\n')}\n`);
  const site = (bk, tg) => ['    CALL FARCALL', `    DB ${bk}`, `    DW ${tg}`];
  clean('a valid site in a bank listing: CALL FARCALL / DB 0 / DW $2010 (the entry-table address of bank 0)', bank(bankSrc('xb_ok', ...site(0, '$2010'))), XB);
  // P3.3: the address is read from the build's own symbol file (it moved by 6 B when chunk 1 changed; a literal broke the control)
  const refill = '$' + (/^HOME_RET: EQU 0x([0-9A-Fa-f]+)/m.exec(readFileSync(join(OUT, 'home.sym'), 'utf8'))?.[1] ?? '0').replace(/^0+(?=.)/, '');
  clean(`a valid $FF site: the target is a code label of HOME (HOME_RET ${refill})`, bank(bankSrc('xb_okff', ...site('$FF', refill))), XB);
  clean('RST $28 and RST $38 in a bank listing are not rejected (G2b: a review item)', bank(bankSrc('xb_rstok', '    RST $28', '    RST $38')), XB);
  plant('CALL FARCALL with bank 9 (no such bank listing)', N.cross, bank(bankSrc('xb_b9', ...site(9, '$2010'))), XB);
  plant('CALL FARCALL to $2011 (not an entry-table address)', N.cross, bank(bankSrc('xb_2011', ...site(0, '$2011'))), XB);
  plant('CALL Z,FARCALL (a not-taken call runs the record as code)', N.cross, bank(bankSrc('xb_z', '    CALL Z,FARCALL', '    DB 0', '    DW $2010')), XB);
  plant('JP FARCALL (the caller\'s return address would be read as the record)', N.cross, bank(bankSrc('xb_jp', '    JP FARCALL', '    DB 0', '    DW $2010')), XB);
  plant('a bad site (bank 9) in an EXROM listing', N.cross, (b) => { b.exromLst = assemble('xb_exrom', `${HDR}FARCALL EQU $56\n    ORG $C000\n${site(9, '$2010').join('\n')}\n`); return b; }, XB);
  plant('CALL FARCALL / DB $FF / DW $1241 ($1241 is not a HOME code label)', N.cross, bank(bankSrc('xb_ff', ...site('$FF', '$1241'))), XB);   // (P8.2: was $1234, which became ACACHE_GET when HOME grew; P13.D 2b: $1240 became OP_INPUT_NUM)
  // code review L2: an EQU alias of FARCALL, and $FF targets that are constants or RAM, not code labels
  plant('an EQU alias of FARCALL used as CALL Z,FCALIAS (the site is found by value)', N.cross, bank(bankSrc('xb_alias', 'FCALIAS EQU FARCALL', '    CALL Z,FCALIAS', '    DB 0', '    DW $2010')), XB);
  plant('an EQU alias of FARCALL used as JP FCALIAS', N.cross, bank(bankSrc('xb_aliasjp', 'FCALIAS EQU FARCALL', '    JP FCALIAS', '    DB 0', '    DW $2010')), XB);
  plant('DW FARCALL (its address stored as data)', N.cross, bank(bankSrc('xb_dw', '    DW FARCALL')), XB);
  plant('CALL FARCALL / DB $FF / DW $F500 (GATE_SHOWN: a RAM constant, not a code label)', N.cross, bank(bankSrc('xb_ffram', ...site('$FF', '$F500'))), XB);
  plant('CALL FARCALL / DB $FF / DW $0032 (GATE_REG: a constant, not a code label)', N.cross, bank(bankSrc('xb_ffconst', ...site('$FF', '$0032'))), XB);
  for (const v of ['00', '08', '10', '18', '20', '30']) plant(`RST $${v} in a bank listing`, N.cross, bank(bankSrc(`xb_rst${v}`, `    RST $${v}`)), XB);
  clean('ld a,$32 alone in a bank listing is not flagged by R3', bank(bankSrc('r3_ld32', '    ld a,$32')), R3);
  plant('ld a,$32 / out ($27),a in a bank listing', N.r3, bank(bankSrc('r3_a', '    ld a,$32', '    out ($27),a')), R3);
  plant('ld bc,$0027 in a bank listing', N.r3, bank(bankSrc('r3_bc', '    ld bc,$0027')), R3);
  plant('out (c),a in a bank listing', N.r3, bank(bankSrc('r3_outc', '    out (c),a')), R3);
  plant('otir in an EXROM listing', N.r3, (b) => { b.exromLst = assemble('r3_otir', at(0xC000, '    otir')); return b; }, R3);
  const allowAL = (n) => (b) => { b.exromLst = assemble(`r3_al${n}`, at(0xC000, 'AL:', `    ld a,${n}`, '    out ($27),a', '    out (c),a')); b.r3Allow = [...R3_ALLOW, { listing: 'exrom', label: 'AL', count: 1 }]; return b; };
  clean('an allowance whose out ($27),a has ld a,$10 directly before it', allowAL('$10'), R3);
  plant('an allowance whose out ($27),a has ld a,$32 directly before it', N.r3, allowAL('$32'), R3);

  // P2.4: the bank-6 allowance rows (one per enclosing label). The plants are appended to the real bank 6 listing, so only the planted lines differ from the real build.
  const plusBank6 = (name, ...lines) => (b) => { b.bankLsts[6] = base.bankLsts[6] + assemble(name, at(0x3000, ...lines)); return b; };
  clean('the real bank 6 against its 14 allowance rows', (b) => b, R3);
  plant('bank 6: out ($27),a under a label that has no allowance row', N.r3, plusBank6('r3_norow', 'FS_NOROW:', '    ld a,$C1', '    out ($27),a'), R3);
  plant('bank 6: ld bc,$002F under a label that has no allowance row', N.r3, plusBank6('r3_norowbc', 'FS_NOROW2:', '    ld bc,$002F'), R3);
  plant('bank 6: a second otir under FS_WRITE (count 2, the row says 1)', N.r3, plusBank6('r3_otir2', 'FS_WRITE:', '    otir'), R3);
  plant('bank 6: out (c),a under FS_READ (count 1, the row says 0)', N.r3, plusBank6('r3_outc6', 'FS_READ:', '    out (c),a'), R3);
  plant('bank 6: an out ($27),a with ld a,$32 directly before it, under a row label', N.r3, plusBank6('r3_32in6', 'FS_PRESENT:', '    ld a,$32', '    out ($27),a'), R3);

  // the version pin, bank numbering, and the build.json date
  const v = 'SjASMPlus Z80 Cross-Assembler v1.23.1 (https://github.com/z00m128/sjasmplus)';
  tally(versionProblem(v, v) === null && versionProblem(v.replace('1.23.1', '1.24.0'), v) !== null && versionProblem(v, undefined) !== null, 'sjasmplus version: the pinned one passes; another version and a missing pin are stopped');
  tally(bankSources(['bank0-a.asm', 'bank1-b.asm']).files?.length === 2 && bankSources(['bank1-b.asm', 'bank10-c.asm', 'bank2-d.asm', 'bank0-a.asm']).error !== undefined
    && bankSources(['bank0-a.asm', 'bank2-c.asm']).error !== undefined && bankSources(['dummy.asm']).error !== undefined && bankSources(['bank0-a.asm', 'bank0-b.asm']).error !== undefined
    && JSON.stringify(bankSources(['bank2-c.asm', 'bank10-d.asm', 'bank1-b.asm', 'bank0-a.asm']).error ?? 'ok').includes('bank10'),
  'bank sources: bankN-name.asm with N = index (numeric order); a gap, a repeat and a plain name are stopped');
  const oldJson = { date: '2020-01-01', images: { a: 1 } };
  tally(stableDate(oldJson, { a: 1 }, '2026-12-10') === '2020-01-01' && stableDate(oldJson, { a: 2 }, '2026-12-10') === '2026-12-10' && stableDate(null, { a: 1 }, '2026-12-10') === '2026-12-10',
    'build.json date: kept while the images are unchanged, today when they change or there is no old file');

  rmSync(WORK, { recursive: true, force: true });
  console.log(bad ? `selftest: ${bad} FAILED` : 'selftest: all planted faults fail their own check only');
  return bad === 0;
}

const arg = process.argv[2];
const t0Of = (root) => report(runT0(loadBuild(root)));
if (arg === '--selftest') process.exit(selftest() ? 0 : 1);
if (arg === '--verify') {
  if (!existsSync(join(OUT, 'build.json'))) fail('out/build/build.json is missing: run node tools/build.mjs');
  let bad = t0Of('out');
  if (existsSync(join(LN, 'out', 'app', 'build', 'build.json'))) bad += t0Of('out/app');
  process.exit(bad ? 1 : 0);
}
// --app-only DIR: the app set alone into out/DIR/build (t2:app-build: it must not need out/build).
if (arg === '--app-only') {
  const name = process.argv[3] ?? '';
  if (!/^[a-z0-9-]+$/.test(name)) fail('--app-only needs a directory name under out/');
  build(`out/${name}`, true);
  process.exit(t0Of(`out/${name}`) ? 1 : 0);
}
// --app-alone: the same with no out/build/ anywhere: src, tools, vendor and package.json copied to out/app-alone/ (never out/) and built there
// (t2:app-build). An include taken from the ordinary set would fail the assembly. Images in out/app-alone/out/app/build/.
if (arg === '--app-alone') {
  const alone = join(LN, 'out', 'app-alone');
  mkdirSync(alone, { recursive: true });
  for (const n of ['src', 'tools', 'vendor', 'package.json']) cpSync(join(LN, n), join(alone, n), { recursive: true });
  if (existsSync(join(alone, 'out', 'build'))) fail('out/app-alone/out/build exists: the copy is not alone');
  const r = spawnSync(process.execPath, ['tools/build.mjs', '--app-only', 'app'], { cwd: alone, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (arg) fail(`unknown argument ${arg}`);
let failed = 0;
for (const [root, app] of [['out', false], ['out/app', true]]) {
  build(root, app);
  failed += t0Of(root);
  const b = JSON.parse(readFileSync(join(LN, root, 'build', 'build.json'), 'utf8'));
  console.log(`build: ${failed ? 'FAILED' : 'ok'}: ${root}/build/leapnext-0.rom ${b.images.home.sha256.slice(0, 12)}, leapnext-1.rom ${b.images.ex.sha256.slice(0, 12)}, build id ${b.build_id}`);
}
process.exit(failed ? 1 : 0);
