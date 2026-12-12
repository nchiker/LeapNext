// P2.4 T1 t1:p24-loops: every loop of the bank-6 driver, every exit (docs/parts/P2.4.md "The loops", PLAN focus "every loop exit"). Run cases: (L1a) a busy part then idle; (L1b) BREAK;
// (L1c) a hung host: A = 11 in 178-182 frames, then ABORT sent ($C2 = 9); (L1d) interrupts off + hung host: A = 11, 0 frames; (L3) the DISCARD pass and the ABORT pass; (L4) a 20-character name
// -> status 3; (L5/L6) counts 0, 1, 255, 256, 257, 1,000 and 65,535; end of file; (L7) four owned handles; (L8) FS_RESET with 4 open and a CLOSE that times out (ABORT follows).
// The no-progress guard (L5/L6) cannot be driven through the simulator's part (BUSY covers that state): it has no forcing case, only the listing scan. THE LISTING SCAN of out/build/banks/6/bank.lst:
// 13 backward jr/djnz, each in a named routine; FS_G is reset after a piece in both FS_READ and FS_WRITE; every `out ($27),a` is directly preceded by `ld a,n` with n in $C0-$CD
// (plants: `ld a,$32` before one, a 14th backward jump, FS_WRITE without the reset: each must fail the scan).
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle, peek, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// ---- the listing scan ----
export function scanListing(text, FS_G) {
  const lines = [], problems = [];
  let parent = '';
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16)), src = raw.slice(24);
    const lab = /^([A-Za-z_.][\w.]*):?(\s|$)/.exec(src);
    if (lab && !/\b(EQU|MACRO|ENDM|DEFINE)\b/.test(src) && !lab[1].startsWith('.')) parent = lab[1];
    const local = lab && lab[1].startsWith('.') ? lab[1] : null;
    lines.push({ addr: parseInt(raw.slice(6, 10), 16), bytes, src, parent, local });
  }
  const code = lines.filter((l) => l.bytes.length);
  const back = code.filter((l) => l.bytes.length === 2 && [0x18, 0x20, 0x28, 0x30, 0x38, 0x10].includes(l.bytes[0]) && l.bytes[1] >= 0x80);
  const per = {};
  for (const l of back) per[l.parent] = (per[l.parent] ?? 0) + 1;
  const want = { FS_WAIT: 3, FS_WAITQ: 1, FS_UNWIND_ONE: 1, FS_NAME: 1, FS_READ: 2, FS_WRITE: 2, FS_UNWIND: 1, FS_RESET: 1, FS_BITOF: 1 };
  if (back.length !== 13 || JSON.stringify(Object.entries(per).sort()) !== JSON.stringify(Object.entries(want).sort())) problems.push(`backward jr/djnz: ${back.length} (${JSON.stringify(per)}), wanted 13 in ${JSON.stringify(want)}`);
  // FS_READ and FS_WRITE: a backward jr to .next0, whose first two instructions are `ld a,n` / `ld (FS_G),a`
  for (const r of ['FS_READ', 'FS_WRITE']) {
    const next0 = lines.find((l) => l.parent === r && l.local === '.next0');
    const j = back.find((l) => l.parent === r && l.src.includes('.next0'));
    const i = next0 ? code.indexOf(code.find((l) => l.addr === next0.addr)) : -1;
    const okReset = i >= 0 && code[i].bytes[0] === 0x3E && code[i + 1].bytes[0] === 0x32 && (code[i + 1].bytes[1] | (code[i + 1].bytes[2] << 8)) === FS_G;
    if (!j || !okReset) problems.push(`${r}: the guard counter FS_G is not reset after a piece (jr .next0 / ld a,n / ld (FS_G),a)`);
  }
  // every out ($27),a directly preceded by ld a,n with n in $C0-$CD
  let nOut = 0;
  code.forEach((l, i) => {
    if (l.bytes.length === 2 && l.bytes[0] === 0xD3 && l.bytes[1] === 0x27) {
      nOut++; const p = code[i - 1];
      if (!p || p.bytes.length !== 2 || p.bytes[0] !== 0x3E || p.bytes[1] < 0xC0 || p.bytes[1] > 0xCD) problems.push(`out ($27),a at $${l.addr.toString(16)} is not preceded by ld a,n with n in $C0-$CD`);
    }
  });
  if (nOut !== 15) problems.push(`${nOut} out ($27),a sites, wanted 15`);
  return { problems, backward: back.length, nOut };
}

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], f1000 = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7 + 1) & 255);
  const mk = (opt = {}) => { const d = diskHost(opt), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  const closed = (m, h) => partHandle(m, h).state === 'closed';
  // ---- the scan ----
  const lstAll = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1'), FS_G = S('FS_G');
  // P2.5 adds its own code after FS_END (scanned by t1:p25-bank6-watched and its own units): the driver's scan stops at the FS_END label
  const endAt = lstAll.split('\n').findIndex((l) => /^\d+\+*\s+[0-9A-F]{4}\s+FS_END:/.test(l)), lst = endAt < 0 ? lstAll : lstAll.split('\n').slice(0, endAt).join('\n');
  if (endAt < 0) bad.push('scan: no FS_END line in the bank-6 listing');
  const scan = scanListing(lst, FS_G);
  for (const p of scan.problems) bad.push(`scan: ${p}`);
  notes.push(`scan: ${scan.backward} backward jr/djnz in 9 routines, FS_G reset in FS_READ and FS_WRITE, ${scan.nOut} out ($27),a each after ld a,n in $C0-$CD`);
  const plant = (label, f) => { const r = scanListing(f(lst), FS_G); if (r.problems.length === 0) bad.push(`plant not caught: ${label}`); };
  const lines = lst.split('\n');
  const idx = lines.findIndex((l) => l.includes('out (FS_SEL),a') && /^D3 27/.test(l.slice(11, 23)));
  plant('ld a,$32 before an out ($27),a', (t) => { const L = t.split('\n'); L[idx - 1] = L[idx - 1].replace('3E C1', '3E 32'); return L.join('\n'); });
  plant('a 14th backward jump', (t) => `${t}\n9999  3FFE ${'18 F0'.padEnd(12)} jr $3FF0\n`);
  plant('FS_WRITE: the FS_G reset stores to another cell', (t) => { const L = t.split('\n'); const w = L.findIndex((l) => /FS_WRITE: ld a,\(FS_G\)|FS_WRITE: call FS_SELH/.test(l)); const k = L.findIndex((l, i) => i > w && l.includes('.next0:')); L[k + 1] = L[k + 1].replace(`32 ${(S('FS_G') & 255).toString(16).toUpperCase().padStart(2, '0')} ${(S('FS_G') >> 8).toString(16).toUpperCase()}`, `32 ${((S('FS_G') + 1) & 255).toString(16).toUpperCase().padStart(2, '0')} ${((S('FS_G') + 1) >> 8).toString(16).toUpperCase()}`); return L.join('\n'); });
  notes.push('3 plants caught');
  // ---- L1 ----
  {
    const { m, K } = mk({ files: { 'A.BIN': f1000 }, slow: 1500 * 100 * 8 });
    const r = K.open(1, 'A.BIN', { owned: false }); if (r.carry || r.frames < 1) bad.push(`L1a: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    notes.push(`L1a busy then idle: NC after ${r.frames} frames`); K.close(0);
    const k2 = mk({ files: { 'A.BIN': f1000 }, slow: 1e12 });
    const b = k2.K.open(1, 'A.BIN', { owned: false }, { breakAfterFrames: 2 });
    if (!b.carry || b.a !== 66 || b.frames > 4) bad.push(`L1b BREAK: ${JSON.stringify({ carry: b.carry, a: b.a, frames: b.frames })}`);
    notes.push(`L1b BREAK: 66 after ${b.frames} frames`);
    const k3 = mk({ files: { 'A.BIN': f1000 }, slow: 1e12 });
    const c = k3.K.open(1, 'A.BIN', { owned: false });
    if (!c.carry || c.a !== 11 || c.frames < 178 || c.frames > 182 || part(k3.m, 0xC2) !== 9) bad.push(`L1c hung: ${JSON.stringify({ carry: c.carry, a: c.a, frames: c.frames, cmd: part(k3.m, 0xC2) })}`);
    notes.push(`L1c hung host: 11 after ${c.frames} frames, ABORT sent`);
    const k4 = mk({ files: { 'A.BIN': f1000 }, slow: 1e12 });
    const e = k4.K.open(1, 'A.BIN', { owned: false }, { iff: 0 });
    if (!e.carry || e.a !== 11 || e.frames !== 0) bad.push(`L1d interrupts off: ${JSON.stringify({ carry: e.carry, a: e.a, frames: e.frames })}`);
    notes.push(`L1d interrupts off + hung: 11, ${e.frames} frames, ${e.instr} instructions`);
    void m;
  }
  // ---- L3, L7, L8 ----
  {
    const { d, m, K } = mk({ files: { 'OLD.BIN': new Uint8Array(50).fill(9) } });
    poke(m, K.BUF, K.bytes(100));
    K.open(2, 'OLD.BIN', { h: 0 }); K.rdwr('write', 0, K.BUF, 100);
    let r = K.call(FS_ENTRY.discard, { c: 0 });
    if (r.carry || K.own() !== 0 || !closed(m, 0) || d.get('OLD.BIN')?.length !== 50) bad.push(`L3 DISCARD pass: ${JSON.stringify({ carry: r.carry, own: K.own(), old: d.get('OLD.BIN')?.length })}`);
    notes.push('L3 DISCARD pass: handle closed, OLD.BIN back to 50 B');
    for (let h = 0; h < 4; h++) { r = K.open(1, 'OLD.BIN', { h, owned: true }); if (r.carry) bad.push(`L7 open ${h}: ${r.a}`); }
    if (K.own() !== 15) bad.push(`L7: FS_OWN ${K.own()} after four owned opens`);
    r = K.call(FS_ENTRY.unwind);
    if (r.carry || K.own() !== 0 || [0, 1, 2, 3].some((h) => !closed(m, h))) bad.push(`L7 unwind: ${JSON.stringify({ carry: r.carry, own: K.own() })}`);
    notes.push(`L7 four owned handles unwound in ${r.frames} frame(s)`);
    for (let h = 0; h < 4; h++) K.open(1, 'OLD.BIN', { h, owned: h < 2 });
    r = K.call(FS_ENTRY.reset);
    if (r.carry || K.own() !== 0 || K.wr() !== 0 || [0, 1, 2, 3].some((h) => !closed(m, h))) bad.push(`L8 reset: ${JSON.stringify({ carry: r.carry, own: K.own() })}`);
    notes.push(`L8 FS_RESET with 4 open: all closed, ${r.frames} frame(s)`);
  }
  {   // the ABORT pass of L3 and the CLOSE time-out of L8: everything hung after the open
    const { d, m, K } = mk({ files: { 'OLD.BIN': new Uint8Array(50).fill(9) } });
    K.open(1, 'OLD.BIN', { h: 0 }); d.setHung(true);
    let r = K.call(FS_ENTRY.discard, { c: 0 });
    if (r.carry || K.own() !== 0 || r.frames > 212) bad.push(`L3 ABORT pass: ${JSON.stringify({ carry: r.carry, own: K.own(), frames: r.frames })} (wanted NC, bits clear, at most 212 frames)`);
    notes.push(`L3 hung host: DISCARD gives up after ${r.frames} frames, bits cleared`);
    d.setHung(false); K.call(FS_ENTRY.reset); K.open(1, 'OLD.BIN', { h: 1, owned: false }); d.setHung(true);
    r = K.call(FS_ENTRY.reset);
    if (r.carry || r.frames > 105 || part(m, 0xC2) !== 9) bad.push(`L8 CLOSE time-out: ${JSON.stringify({ carry: r.carry, frames: r.frames, cmd: part(m, 0xC2) })} (wanted ABORT last, at most 105 frames)`);
    notes.push(`L8 a CLOSE that times out is ABORTed ($C2 = 9), ${r.frames} frames`);
  }
  // ---- L4 ----
  {
    const { m, K } = mk({ files: { 'A.BIN': f1000 } });
    const r = K.open(1, 'ABCDEFGHIJKLMNOPQRST.BIN', { h: 0 });
    if (!r.carry || r.a !== 3 || K.own() !== 0 || !closed(m, 0)) bad.push(`L4 a 20-character name: ${JSON.stringify({ carry: r.carry, a: r.a, own: K.own() })}`);
    notes.push('L4 a 20-character name: status 3, nothing owned');
  }
  // ---- L5 / L6 ----
  {
    const { d, m, K } = mk({ files: { 'F1000': f1000, 'F300': f1000.subarray(0, 300) } });
    for (const n of [0, 1, 255, 256, 257, 1000]) {
      let r = K.open(1, 'F1000', { owned: false, h: 0 }); poke(m, K.BUF, new Uint8Array(1100).fill(0xEE));
      r = K.rdwr('read', 0, K.BUF, n);
      if (r.carry || r.de !== 0 || r.hl !== K.BUF + n || !peek(m, K.BUF, n).every((v, i) => v === f1000[i]) || (n < 1000 && peek(m, K.BUF + n, 1)[0] !== 0xEE)) bad.push(`L5 read ${n}: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de, hl: r.hl })}`);
      K.close(0);
    }
    let r = K.open(1, 'F300', { owned: false, h: 0 }); r = K.rdwr('read', 0, K.BUF, 65535);
    if (r.carry || r.de !== 65535 - 300) bad.push(`L5 read 65,535 of a 300-byte file: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de })}`);
    K.close(0);
    notes.push('L5 reads of 0, 1, 255, 256, 257, 1,000 and 65,535 (end of file: DE = 65,235)');
    for (const n of [0, 1, 255, 256, 257, 1000]) {
      poke(m, K.BUF, f1000.subarray(0, Math.max(n, 1)));
      K.open(2, `W${n}`, { owned: false, h: 1 }); const r2 = K.rdwr('write', 1, K.BUF, n); const c = K.close(1);
      const h = d.get(`W${n}`);
      if (r2.carry || r2.de !== 0 || c.carry || !h || h.length !== n || !h.every((v, i) => v === f1000[i])) bad.push(`L6 write ${n}: ${JSON.stringify({ carry: r2.carry, a: r2.a, close: c.a, len: h?.length })}`);
    }
    K.open(2, 'W65535', { owned: false, h: 1 }); const r3 = K.rdwr('write', 1, 0x4000, 65535); const c3 = K.close(1);
    if (r3.carry || c3.carry || d.get('W65535')?.length !== 65535) bad.push(`L6 write 65,535: ${JSON.stringify({ carry: r3.carry, a: r3.a, close: c3.a, len: d.get('W65535')?.length })}`);
    notes.push(`L6 writes of 0, 1, 255, 256, 257, 1,000 and 65,535 (${r3.frames} frames, ${r3.instr} instructions)`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p24-loops');
