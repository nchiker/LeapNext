// P9.1 t4:p91-sel-isr: the method of t4:p82-sel-isr over bank 6's network module (banks/ln_net.inc, FN_NAME to FN_END): the real frame ISR is injected at instruction boundaries of the module (the first run of
// each instruction, and a few passes of each loop: the select of $D1-$D7 and its access, the name copy to $D7, the INIR read, the CLOSE) in a sequence of the file words on a w: page: OPEN (op 9), three FLINE$ (op 12), FEOF (op 13),
// CLOSE (op 10); what the three lines hold, FEOF, FS_USER, FS_NETU and the part's handle state must equal the run without interrupts. The control: the mutant ISR that does not restore $27 must change some of them.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke } from '../../tools/machine.mjs';
import { createPretendWeb } from '../lib/p91.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom');
  const B6 = ctx.syms('file:out/build/banks/6/bank.sym'), LO = B6.get('FN_NAME'), HI = B6.get('FN_END');
  const NKS = S('NK_SAMPLE'), mutant = ctx.derived(home); let at0 = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at0 = i;
  if (at0 < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at0] = mutant[at0 + 1] = mutant[at0 + 2] = 0;
  const NAME = S('DETOK_BUF') + 128, CHUNK = S('CHUNK_BUF');
  const page = 'first line\nsecond\nthird one here\n';
  const fresh = (leave) => {
    const web = createPretendWeb({ 'h.test/t': page }, { openDelay: 2, readDelay: 1 });
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, disk: diskHost().host, net: web, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register' } }) : ctx.machine('full', { images: 'build', disk: diskHost().host, net: web });
    const K = storageKit(m, S); K.boot(); poke(m, NAME, [...Buffer.from('"w:h.test/t"'), 0]);
    return { m, K, web };
  };
  const sig = (m, K, out) => JSON.stringify([out, K.cell('FS_USER')[0], K.cell('FS_NETU')[0], m.added.net.handles.map((h) => h.state)]);
  const op = (K, m) => {
    const o = { iff: 1, each: K.each, maxInstr: 400_000_000 }, out = [];
    const r = K.call(0x2034, { a: 9, b: 1 }, o); if (r.carry) { out.push('open ' + r.a); return out; }
    const h = r.bc & 255;
    for (let i = 0; i < 3; i++) { const l = K.call(0x2034, { a: 12, c: h }, o); out.push(l.carry ? 'err ' + l.a : Buffer.from(peek(m, CHUNK, l.bc >> 8)).toString('latin1')); }
    const e = K.call(0x2034, { a: 13, c: h }, o); out.push(e.carry ? 'err ' + e.a : 'eof ' + (e.bc & 255));
    const c = K.call(0x2034, { a: 10, c: h }, o); out.push(c.carry ? 'err ' + c.a : 'closed');
    return out;
  };
  const pass = (at, leave) => {
    const { m, K } = fresh(leave); let j = 0, injected = false; const st = m.cpu.state;
    K.each = (n, pc) => {
      if (pc < LO || pc >= HI) return;
      if (j++ !== at || injected) return;
      injected = true; const sp0 = st.sp;
      if (!m.cpu.irq()) { injected = false; return; }
      let guard = 0;
      do { m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
    };
    const out = op(K, m), s = sig(m, K, out); ctx.release(m);
    return { s, injected, out };
  };
  const base = pass(-1, false);
  if (base.out.join('|') !== 'first line|second|third one here|eof 1|closed') bad.push(`the run without interrupts: ${base.out.join('|')}`);
  const total = (() => { const { m, K } = fresh(false); let c = 0; K.each = (n, pc) => { if (pc >= LO && pc < HI) c++; }; op(K, m); ctx.release(m); return c; })();
  const stride = Math.max(1, Math.floor(total / 150)), todo = []; for (let i = 0; i < total; i += stride) todo.push(i); for (let i = 0; i < 40; i++) todo.push(i);
  let diff = 0, hit = 0, first = null;
  for (const at of [...new Set(todo)]) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= at; } }
  if (diff) bad.push(`${diff} boundaries changed the end state with the real ISR; first ${first}`);
  if (hit < 60) bad.push(`only ${hit} boundaries were reached`);
  let tried = 0, differs = 0;
  for (const at of [...new Set(todo)].slice(0, 120)) { if (tried >= 60) break; tried++; let s; try { s = pass(at, true).s; } catch { s = 'hang'; } if (s !== base.s) differs++; }
  if (differs === 0) bad.push(`control: the mutant ISR made no difference at ${tried} boundaries (the method proves nothing)`);
  notes.push(`OPEN, 3 x FLINE$, FEOF, CLOSE: ${total} network-module instructions, ${hit} boundaries injected (every ${stride}th and the first 40), all equal the run without interrupts; control: the mutant ISR breaks ${differs} of ${tried}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p91-sel-isr');
