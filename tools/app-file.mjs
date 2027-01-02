// The app build's file (docs/parts/APP.md section 4) and the export steps (section 6). No file access and no machine import: the caller passes the
// harness (tools/machine.mjs) and a booted app-set machine, so tools/app-export.mjs, tools/build.mjs and the test units share it.
import { createHash } from 'node:crypto';

export const HDR_LEN = 20, CELLS_AT = 0xE000, CELLS_LEN = 0x1800, BANK = 0x2000;
export const MAGIC = 'LNAP', VERSION = 1, LANGUAGE = 1;

// The first 8 bytes of SHA-256 over HOME, EXROM and the banks of the app set, with the 8-byte field at banks[at] zeroed.
export function appIdentity(home, ex, banks, at) {
  const b = Buffer.from(banks); b.fill(0, at, at + 8);
  return createHash('sha256').update(home).update(ex).update(b).digest().subarray(0, 8);
}
// Two 8-bit running sums over bytes[0, end).
export function checksum(bytes, end = bytes.length) {
  let a = 0, b = 0;
  for (let i = 0; i < end; i++) { a = (a + bytes[i]) & 255; b = (b + a) & 255; }
  return [a, b];
}
export function reseal(file) { const [a, b] = checksum(file, file.length - 2); file[file.length - 2] = a; file[file.length - 1] = b; return file; }

export function buildFile({ fitted, identity, cells, banks }) {
  const length = HDR_LEN + CELLS_LEN + banks.length * (BANK + 1) + 2;
  const f = Buffer.alloc(length);
  f.write(MAGIC, 0, 'latin1'); f[4] = VERSION; f[5] = LANGUAGE; f[6] = fitted; f[7] = banks.length;
  Buffer.from(identity).copy(f, 8, 0, 8); f.writeUInt32LE(length, 16);
  Buffer.from(cells).copy(f, HDR_LEN);
  banks.forEach(({ bank, bytes }, i) => { const at = HDR_LEN + CELLS_LEN + i * (BANK + 1); f[at] = bank; Buffer.from(bytes).copy(f, at + 1); });
  return reseal(f);
}
export function parseFile(file) {
  const n = file[7];
  return { n, fitted: file[6], cells: file.subarray(HDR_LEN, HDR_LEN + CELLS_LEN),
    banks: Array.from({ length: n }, (_, i) => { const at = HDR_LEN + CELLS_LEN + i * (BANK + 1); return { bank: file[at], at, bytes: file.subarray(at + 1, at + 1 + BANK) }; }) };
}

export class ExportError extends Error {}

// Two programs (docs/parts/two-programs.md 5): a loading machine may hold another language's program in its lowest banks, out of the cells' sight while the code banks are written. The exporter therefore takes the lower half of
// its banks (0-111 of 224) before the program goes in, so that the code banks after CODE_HEAD are claimed above them; savedCells gives exactly these back. -> the banks taken.
function holdLowBanks(ram, S) {
  const held = [];
  for (let bank = 0; bank < ram[S('WIN_FIT')] >> 1; bank++) {
    const a = S('MGR_BITMAP') + (bank >> 3), bit = 1 << (bank & 7);
    if (!(ram[a] & bit)) continue;
    ram[a] &= ~bit; ram[S('MGR_FREE_CNT')]--; held.push(bank);
  }
  return held;
}

// Makes the saved cells describe what the loading machine holds (section 3 item 6). ram = the exporter's 64K, banks = its added memory.
function savedCells(ram, added, S, held) {
  const cells = Uint8Array.from(ram.subarray(CELLS_AT, CELLS_AT + CELLS_LEN));
  const get = (a) => cells[a - CELLS_AT], put = (a, v) => { cells[a - CELLS_AT] = v & 255; };
  const give = (bank) => {
    const a = S('MGR_BITMAP') + (bank >> 3), bit = 1 << (bank & 7);
    if (get(a) & bit) return;
    put(a, get(a) | bit); put(S('MGR_FREE_CNT'), get(S('MGR_FREE_CNT')) + 1);
  };
  held.forEach(give);
  const nsrc = get(S('SRC_NBLK'));
  for (let i = 0, bank = get(S('SRC_HEAD')); i < nsrc; i++) { give(bank); bank = added[bank * BANK]; }   // byte 0 of a source block: the next one
  if (nsrc) put(S('MGR_FLOOR'), get(S('MGR_FLOOR')) - 1);
  put(S('SRC_NBLK'), 0);
  put(S('SRC_LINES'), 0); put(S('SRC_LINES') + 1, 0);
  put(S('SRC_CUR_IDX'), 255); put(S('SRC_CUR_IDX') + 1, 255);
  for (let i = 0; i < get(S('MGR_CSP_N')); i++) {
    const at = S('RAM_MAP') + ((get(S('MGR_CSP_BASE')) - i) & 255);
    give(get(at)); put(at, 0xFF);
  }
  put(S('MGR_CSP_N'), 0);
  // source scraps: the string temporaries (an earlier run's literals), PRINT_BUF's line buffers, TOKEN_BUF, the compile zone, the key ring, the undo copy, the command history
  for (const [a, n] of [[S('RAM_STRTMP'), 1024], [S('RAM_BUFS'),0xF4D8 - S('RAM_BUFS')], [S('TOKEN_BUF'), S('TOKEN_BUF_LEN')], [S('V2_ZONE_BASE'), S('V2_ZONE_SIZE')], [S('RAM_KQ'), S('RAM_KQ_SIZE')], [0xF5C0, 0x180], [S('RAM_HIST'), 0xF800 - S('RAM_HIST')]]) {
    cells.fill(0, a - CELLS_AT, a - CELLS_AT + n);
  }
  return cells;
}

// H = tools/machine.mjs, m = a full machine just made with the app set's images, SY = the app set's symbols (Map), info = out/app/build/app.json,
// banksImage = the app set's banks image. lines = the program. atBase(m) (tests) runs at .base before the checks.
// Returns { file, cells, banks }. Throws ExportError with the screen's text when the program does not compile, or when it cannot be an app.
export function exportApp({ H, m, SY, info, banksImage, lines, atBoot = null, atBase = null }) {
  const S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`exportApp: no symbol ${n}`); return v; };
  const st = m.cpu.state, kit = H.fileKit(m, SY);
  if (H.runUntil(m, [info.APP_GO], { maxInstr: 80_000_000, home: true }).status !== 'HIT') throw new Error('exportApp: the app set did not reach APP_GO');
  st.pc = info.V2_COMMAND_LOOP; st.sp = S('V2_MACHINE_STACK_TOP');   // the editor, which no key on the board opens
  kit.boot();
  if (atBoot) atBoot(m, kit);   // (tests: what the machine did before this program)
  const held = holdLowBanks(m.memory.ram, S);
  kit.setProgram(lines);
  H.typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 });
  const r = H.runUntil(m, [info.BASE, S('IO_READ_KEY')], { maxInstr: 2_000_000_000, home: true });
  if (r.status !== 'HIT' || r.pc !== info.BASE) throw new ExportError(kit.rows().filter(Boolean).join(' | ') || 'the program did not start');
  if (atBase) atBase(m);
  const ram = m.memory.ram, added = m.added.memory.ram;
  if (ram[S('MGR_ST_N')] !== 0) throw new ExportError('stored arrays: an app cannot hold them');
  if (ram[S('MGR_DATA_N')] !== 0) throw new ExportError('a data bank is claimed before the run');
  const fitted = ram[S('WIN_FIT')], head = ram[S('CODE_HEAD')], nb = ram[S('CODE_NB')];
  const banks = [];
  for (let i = 0, bank = head; i <= nb; i++) {
    if (bank > head) throw new ExportError(`the program claims bank ${bank}, above the first code bank ${head}`);
    const bytes = added.slice(bank * BANK, (bank + 1) * BANK);
    banks.push({ bank, bytes });
    bank = bytes[S('CODE_TRAILER') - 0x8000];
  }
  // The gap between the code's end and the line map (in the last bank) is written by nothing: it holds whatever the bank held before, old source
  // included. (A closed bank's gap is filled by the compiler when it closes.)
  const last = banks.at(-1), word = (a) => ram[a] | (ram[a + 1] << 8), end = word(S('SESS_CODE_END')), map = word(S('LM_PTR'));
  if (ram[S('SESS_CODE_BANK')] !== last.bank || !(end >= 0x8000 && end <= map && map <= S('CODE_TRAILER'))) {
    throw new Error(`exportApp: the program's end (bank ${ram[S('SESS_CODE_BANK')]}, $${end.toString(16)}) and the line map ($${map.toString(16)}) are not in the last code bank ${last.bank}`);
  }
  last.bytes.fill(0, end - 0x8000, map - 0x8000);
  const cells = savedCells(ram, added, S, held);
  const identity = banksImage.subarray(info.identity_at, info.identity_at + 8);
  return { file: buildFile({ fitted, identity, cells, banks }), cells, banks };
}
