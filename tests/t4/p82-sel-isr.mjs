// P8.2 t4:p82-sel-isr: the method of t4:p35-sel-isr over bank 6's picture module (banks/ln_pic.inc): the real frame ISR is injected at every instruction boundary of the picture helpers (the first run of each instruction and
// a few passes of each loop: the select of a video register / the part's XOR register and its access, the palette and cell-record INIR / OTIR) of a mode-4 SAVE and of the LOAD of that file; the file's bytes (SAVE) or the chip's
// picture, records and palette (LOAD) and $27 must equal the run without interrupts. The control: the mutant ISR that does not restore $27 must change some of them.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke, chipSettled } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom');
  const B6 = ctx.syms('file:out/build/banks/6/bank.sym'), LO = B6.get('FWP_PALIN'), HI = B6.get('FWP_NAME');
  const NKS = S('NK_SAMPLE'), mutant = ctx.derived(home); let at0 = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at0 = i;
  if (at0 < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at0] = mutant[at0 + 1] = mutant[at0 + 2] = 0;
  const NAME = S('DETOK_BUF') + 128;
  const hash = (b) => { let h = 0; for (const x of b) h = (h * 31 + x) >>> 0; return h; };
  const fresh = (leave, files) => {
    const d = diskHost({ files });
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, disk: d.host, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register' } }) : ctx.machine('full', { images: 'build', disk: d.host });
    const K = storageKit(m, S); K.boot(); poke(m, NAME, [...Buffer.from('"SEL"'), 0]);
    return { m, K, d };
  };
  const sigLoad = (m) => { const v = chipSettled(m); let h = hash(v.ram.subarray(0, 98304)); for (let i = 0; i < 1536; i++) { const r = v.record(i); h = (h * 31 + r.ink * 7 + r.paper * 3 + r.flags) >>> 0; } for (let n = 0; n < 256; n++) h = (h * 31 + v.colour(n).reduce((a, x) => a * 5 + x, 0)) >>> 0; return h; };
  // a first run makes the file the LOAD reads, and the pattern to load
  let file;
  { const { m, K, d } = fresh(false); poke(m, S('FRAMES'), [0, 0]);
    const v = m.added.video; for (let i = 0; i < 98304; i++) v.ram[i] = (i * 7 + (i >> 8)) & 255;
    const r = K.call(0x2034, { a: 6 }, { iff: 1, maxInstr: 400_000_000 }); if (r.carry) throw new Error('the base SAVE failed: ' + r.a);
    file = d.get('SEL.TAP'); ctx.release(m); }
  const OPS = [
    ['SAVE (mode 4)', (K, m) => K.call(0x2034, { a: 6 }, { iff: 1, each: K.each, maxInstr: 400_000_000 }), (m, d) => hash(d.get('SEL.TAP') ?? []), { files: {} }],
    ['LOAD (the same file)', (K, m) => { const r = K.call(0x2034, { a: 7 }, { iff: 1, each: K.each, maxInstr: 400_000_000 }); if (!r.carry) K.call(0x2034, { a: 8 }, { iff: 1, each: K.each, maxInstr: 400_000_000 }); }, (m) => sigLoad(m), { files: { 'SEL.TAP': file } }],
  ];
  for (const [name, op, sig, opt] of OPS) {
    const pass = (at, leave) => {
      const { m, K, d } = fresh(leave, opt.files); let j = 0, injected = false; const st = m.cpu.state;
      K.each = (n, pc) => {
        if (pc < LO || pc >= HI) return;
        if (j++ !== at || injected) return;
        injected = true; const sp0 = st.sp;
        if (!m.cpu.irq()) { injected = false; return; }
        let guard = 0;
        do { m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
      };
      op(K, m);
      const s = sig(m, d); ctx.release(m);
      return { s, injected };
    };
    const base = pass(-1, false);
    // the injection index counts every picture-helper instruction (all passes); a stride picks about 150 of them, plus the first ones
    const total = (() => { const { m, K } = fresh(false, opt.files); let c = 0; K.each = (n, pc) => { if (pc >= LO && pc < HI) c++; }; op(K, m); ctx.release(m); return c; })();
    const stride = Math.max(1, Math.floor(total / 150)), todo = []; for (let i = 0; i < total; i += stride) todo.push(i); for (let i = 0; i < 40; i++) todo.push(i);
    let diff = 0, hit = 0, first = null;
    for (const at of [...new Set(todo)]) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= at; } }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with the real ISR; first ${first}`);
    if (hit < 60) bad.push(`${name}: only ${hit} boundaries were reached`);
    let tried = 0, differs = 0;
    for (const at of [...new Set(todo)].slice(0, 120)) { if (tried >= 60) break; tried++; let s; try { s = pass(at, true).s; } catch { s = 'hang'; } if (s !== base.s) differs++; }
    if (differs === 0) bad.push(`${name} control: the mutant ISR made no difference at ${tried} boundaries (the method proves nothing)`);
    notes.push(`${name}: ${total} picture-helper instructions, ${hit} boundaries injected (every ${stride}th and the first 40), all equal the run without interrupts; control: the mutant ISR breaks ${differs} of ${tried}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p82-sel-isr');
