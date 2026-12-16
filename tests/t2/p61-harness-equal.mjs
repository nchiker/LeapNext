// P6.1 t2:p61-harness-equal (plan review M6, D13): the harness writes the program through tools/srcstore.mjs putSource; the ROM writes it when LOAD reads a .BAS file. For three programs (a speed-program-sized one, one with 255-character
// lines, one over 8,184 B so that it needs three blocks) the two chains are equal byte for byte: bank numbers, headers, records, the cells SRC_NBLK / SRC_HEAD / SRC_TAIL / SRC_LINES, the floor, the free count and the bitmap.
// Controls: a changed record byte, a changed header and a changed bank number are each found.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';

const PROGS = {
  speed: ['FOR i = 1 TO 200', 'x = x + i * 2', 'NEXT i', 'PRINT x'],
  long255: ['REM ' + 'a'.repeat(251), 'PRINT 1', 'REM ' + 'b'.repeat(251), 'x = 5', 'REM ' + 'c'.repeat(251)],
  three: Array.from({ length: 70 }, (_, i) => `REM ${String(i).padStart(2, '0')} ${'z'.repeat(248)}`),   // 70 x 255 characters: 3 blocks
};

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const cells = (m) => ['SRC_NBLK', 'SRC_HEAD', 'SRC_TAIL', 'MGR_FLOOR', 'MGR_FREE_CNT'].map((n) => peek(m, S(n))[0]).concat(Array.from(peek(m, S('SRC_LINES'), 2)), Array.from(peek(m, S('MGR_BITMAP'), S('MGR_BITMAP_SIZE')))).join();
  const imgs = (m) => ss.blockImages(m, S).map((b) => `${b.bank}:${b.bytes.toString('hex')}`).join('|');
  for (const [name, lines] of Object.entries(PROGS)) {
    const files = { 'P.BAS': Uint8Array.from(Buffer.from(lines.map((l) => l + '\r').join(''), 'latin1')) };
    const rom = ctx.machine('full', { images: 'build', disk: diskHost({ files }).host }), F = fileKit(rom, SY); F.boot();
    const t = F.cmd('LOAD "c:P"'); if (t !== 'LOADED') { bad.push(`${name}: LOAD -> "${t}"`); continue; }
    const host = ctx.machine('full', { images: 'build' }), H = fileKit(host, SY); H.boot();
    H.setProgram(lines, { stay: true });
    const a = imgs(rom), b = imgs(host), ca = cells(rom), cb = cells(host);
    if (a !== b) bad.push(`${name}: the block bytes differ (${a.length} vs ${b.length} hex chars)`);
    if (ca !== cb) bad.push(`${name}: the cells differ: ROM ${ca.slice(0, 40)} / harness ${cb.slice(0, 40)}`);
    const n = ss.chain(rom, S).n;
    if (name === 'three' && n !== 3) bad.push(`three: ${n} blocks, want 3`);
    if (name === 'long255' && ss.readLines(host, S)[0].length !== 255) bad.push('long255: the first line is not 255 characters');
    notes.push(`${name}: ${n} block(s), ${lines.length} lines, equal`);
    // controls on the harness's chain
    const ch = ss.chain(host, S), bk = ch.banks[0], r = new Proxy({}, { get: (_, k) => ss.bankByte(host, bk, Number(k)), set: (_, k, v) => { ss.setBankByte(host, bk, Number(k), v); return true; } }), base = 0;
    const save = [r[base + 8 + 3], r[base + 2], r[base + 1]];
    r[base + 8 + 3] ^= 1; if (imgs(host) === a) bad.push(`${name}: control (a record byte) not found`); r[base + 8 + 3] = save[0];
    r[base + 2] ^= 1; if (imgs(host) === a) bad.push(`${name}: control (a header) not found`); r[base + 2] = save[1];
    if (ch.n > 1) { const nxt = r[base]; r[base] ^= 1; if (imgs(host) === a) bad.push(`${name}: control (a bank number) not found`); r[base] = nxt; }
    if (imgs(host) !== a) bad.push(`${name}: the controls did not restore the chain`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-harness-equal');
