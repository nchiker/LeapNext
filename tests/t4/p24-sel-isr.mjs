// P2.4 T4 t4:p24-sel-isr (R1, PLAN 1.8; docs/parts/P2.4.md "Switch and interrupt rules"): an interrupt at each driver instruction boundary (an index of the pass, not a PC: the passes are not replays, so the 5 one-shot PCs $224E $22A6 $22A9 $22AF $22F0 of the first build had none; harmless, no port access follows them for a restoring handler, review L2) of an open-write-close-open-read-close sequence, whose handler
// changes register select $27 and restores it (what an R1-keeping ISR does, selDisturb 'restore'): the end state (statuses, data, file, FS_ cells, the part's handles) equals the run without
// interrupts (FRAMES excepted). Control (selDisturb 'leave': the handler leaves $27 changed): at the boundaries between a select and its access the driver reads or writes the wrong register,
// and the end state must DIFFER at some of them (else the method proves nothing). Method [G]: m.cpu.irq() runs the real ISR, which never touches $27; the helper changes it at the ISR's RETI.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, peek, poke, doorCounts, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], data = Uint8Array.from({ length: 300 }, (_, i) => (i * 5 + 3) & 255);
  const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S), st = K.st;
  K.boot();
  const FSA = 0x2040, FSB = ctx.sym('file:out/build/banks/6/bank.sym', 'FS_END'), bankImg = ctx.file('out/build/banks/6/bank.bin');
  const sig = (log) => JSON.stringify({ log, file: d.get('T4.BIN') ? [...d.get('T4.BIN')] : null, got: Array.from(peek(m, K.BUF2, 300)), cells: [K.own(), K.wr(), ...K.cell('FS_H'), ...K.cell('FS_G')],
    handles: [0, 1, 2, 3].map((h) => partHandle(m, h).state + partHandle(m, h).err) });
  // One pass of the sequence. `at` = the index of the driver instruction before which an interrupt is injected (-1: none); mode = restore | leave. `sites` collects the PC of every driver instruction.
  function pass(at, mode, sites) {
    let k = 0, injected = false;
    poke(m, K.BUF, data); poke(m, K.BUF2, new Uint8Array(300).fill(0xEE));
    const each = (n, pc) => {
      if (pc < FSA || pc >= FSB || doorCounts(m).command !== 6) return;
      if (sites) sites.push(pc);
      if (k++ !== at || injected) return;
      injected = true;
      const sp0 = st.sp;
      if (!m.cpu.irq()) throw new Error(`the interrupt was refused at $${pc.toString(16)}`);
      let guard = 0;
      do { m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
      selDisturb(m, mode);
    };
    const log = [], L = (r, de = false) => log.push(r.carry ? `E${r.a}` : de ? `ok${r.de}` : 'ok');   // DE is only an output of FS_READ / FS_WRITE
    L(K.open(2, 'T4.BIN', { owned: false, h: 0 }, { each })); L(K.rdwr('write', 0, K.BUF, 300, { each }), true); L(K.close(0, { each }));
    L(K.open(1, 'T4.BIN', { owned: false, h: 0 }, { each })); L(K.rdwr('read', 0, K.BUF2, 300, { each }), true); L(K.close(0, { each }));
    return { log, k, injected };
  }
  const sites = [], base = pass(-1, 'restore', sites), baseSig = sig(base.log), N = base.k;
  if (base.log.some((x) => x[0] === 'E')) bad.push(`the baseline sequence failed: ${base.log.join(',')}`);
  notes.push(`${N} driver instruction boundaries in the sequence`);
  // A run with an interrupt is a few wait-loop passes shorter than the baseline (the ISR's own time moves the part's busy end), so the last few indices are not reached: counted, not failed.
  let diff = 0, first = null, hit = 0;
  for (let at = 0; at < N; at++) {
    const r = pass(at, 'restore'), s = sig(r.log);
    if (r.injected) hit++;
    if (s !== baseSig) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)}): ${r.log.join(',')}${r.injected ? '' : ' (not injected)'}`; }
  }
  if (diff) bad.push(`${diff} of ${N} boundaries changed the end state (restoring handler); first ${first}`);
  if (hit < N - 30) bad.push(`only ${hit} of ${N} boundaries were reached`);
  notes.push(`restoring handler: ${hit} of ${N} boundaries reached, the end state equals the run without interrupts at all of them`);
  // control: leave $27 changed at the boundaries that fall between a select and its access (the next instruction is in a,($2F) / out ($2F),a / inir / otir)
  let differs = 0, tried = 0;
  for (let at = 0; at < N && tried < 60; at++) {
    const o = sites[at] - 0x2000, op = bankImg[o], op2 = bankImg[o + 1];
    if (!((op === 0xDB && op2 === 0x2F) || (op === 0xD3 && op2 === 0x2F) || (op === 0xED && (op2 === 0xB2 || op2 === 0xB3)))) continue;
    tried++;
    let s; try { s = sig(pass(at, 'leave').log); } catch { s = 'hang'; }
    if (s !== baseSig) differs++;
  }
  if (tried === 0 || differs === 0) bad.push(`control: a handler that leaves $27 changed made no difference at ${tried} select/access boundaries (the method proves nothing)`);
  notes.push(`control: leaving $27 changed breaks ${differs} of ${tried} select/access boundaries`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p24-sel-isr');
