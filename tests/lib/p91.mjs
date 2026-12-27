// P9.1 (docs/parts/P9.1.md 5): the shared kit of the p91 units: a full machine with a storage disk host and a NETWORK host (a pretend web from HW's tests/net-lib.mjs, copied in hw-net/, or HW's own web host with a pretend fetch),
// typed programs, the program's screen after a RUN, the network part's handles and a BREAK. net: null is the machine without the part ($D0 reads 0).
import { typeKeys, runUntil, runFrames, peek, poke, screenRows, diskHost, part, partHandle } from '../../tools/machine.mjs';
import { createPretendWeb, bytesOf } from './hw-net/tests/net-lib.mjs';
import { createWebHost, MOST_BYTES, webUrl } from './hw-net/app/web-host.js';
import { NET, NET_ERROR, NET_COMMAND, NET_STATUS, PENDING } from './hw-net/core/net-part.js';

export { diskHost, part, partHandle, createPretendWeb, bytesOf, createWebHost, MOST_BYTES, webUrl, NET, NET_ERROR, NET_COMMAND, NET_STATUS, PENDING };
export const latin = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
export const str = (b) => Buffer.from(b ?? []).toString('latin1');
// What the network part holds for handle n (copied).
export function netHandle(m, n) { const h = m.added.net.handles[n]; return { state: h.state, err: h.err, text: h.text, ended: h.ended }; }
export const netStatus = (m) => m.added.net.read(0xD1, m.bus.ticks);
export function kit(ctx, { disk = diskHost(), net = createPretendWeb({}), maxInstr = 400_000_000, extra = {}, prep = null } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build', disk: disk.host, net, ...extra });
  prep?.(m);                                    // before the cold start (board-1227: t2:p91-new logs the part's writes)
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  const iok = S('IO_READ_KEY');
  const wait = () => { if (runUntil(m, [iok], { maxInstr }).status !== 'HIT') throw new Error('no key wait'); };
  const key = (codes) => typeKeys(m, SY, codes, { maxInstr });
  const type = (s) => { key([...Buffer.from(s, 'latin1'), 13]); wait(); };
  // files-now: ENTER on the append line runs a FILES line at once. A program line FILES therefore ends with Up (stores it), then Down (back to the append line). Up does nothing in an empty program,
  // so a first line FILES goes in above a placeholder: CAPS SHIFT+ENTER inserts a line, ENTER stores it, and the placeholder is deleted.
  const press = (...names) => { for (const n of names) { key([S(n)]); wait(); } };
  const line = (s) => {
    if (!/^ *files($|[ "])/i.test(s)) { type(s); return; }
    if (peek(m, S('SRC_LINES'), 2).join() === '0,0') { type('REM'); press('KEY_CURSOR_UP', 'KEY_INSERT_LINE'); type(s); press('KEY_DELETE_LINE'); return; }
    key([...Buffer.from(s, 'latin1'), S('KEY_CURSOR_UP')]); wait(); press('KEY_CURSOR_DOWN');
  };
  const k = {
    m, S, SY, disk, net, type, key, wait,
    // a space dismisses the finished run's screen (or the error message); an error leaves the cursor on the failing line, so PAGE DOWN walks it to the append line before NEW
    // dismisses the run's screen or the message and walks the cursor to the append line (a typed line then goes at the end, not into the failing line)
    clear: () => {
      key([32]); wait(); k.ran = false;
      const idx = S('CUR_EDIT_INDEX'), cnt = S('SRC_LINES'), pgdn = S('KEY_PAGE_DOWN');
      for (let i = 0; i < 400 && peek(m, idx, 2).join() !== peek(m, cnt, 2).join(); i++) { key([pgdn]); wait(); }
    },
    program: (lines) => {
      if (k.ran) k.clear();
      type('NEW'); lines.forEach(line);
    },
    run: () => { key([...Buffer.from('RUN', 'latin1'), 13]); wait(); runFrames(m, 2); k.ran = true; },
    go: () => key([...Buffer.from('RUN', 'latin1'), 13]),
    // the same, but the event loop turns between slices of a frame (a host that answers by a promise: HW's web host)
    arun: async (slice = 20000) => {
      key([...Buffer.from('RUN', 'latin1'), 13]);
      for (let i = 0; i < 200000; i++) { if (runUntil(m, [iok], { maxInstr: slice }).status === 'HIT') break; await new Promise((r) => setImmediate(r)); }
      runFrames(m, 2); k.ran = true;
    },
    aidle: async (slice = 20000) => { for (let i = 0; i < 200000; i++) { if (runUntil(m, [iok], { maxInstr: slice }).status === 'HIT') return; await new Promise((r) => setImmediate(r)); } throw new Error('no key wait'); },
    atype: async (s, slice) => { key([...Buffer.from(s, 'latin1'), 13]); await k.aidle(slice); },
    cell: (name, n = 1) => peek(m, S(name), n),
    err: () => peek(m, S('VM_ERROR_CODE'), 1)[0],
    text: () => screenRows(m).map((r) => r.trimEnd()),
    own: () => peek(m, S('FS_OWN'), 1)[0],
    user: () => peek(m, S('FS_USER'), 1)[0],
    netu: () => peek(m, S('FS_NETU'), 1)[0],
    frames: () => { const [lo, hi] = peek(m, S('FRAMES'), 2); return lo | (hi << 8); },
    brk: () => poke(m, S('VM_HALTED'), [1]),
  };
  return k;
}
export const rowsOf = (k) => k.text().filter((r) => r.trim() !== '');
