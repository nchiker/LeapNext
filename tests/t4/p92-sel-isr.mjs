// P9.2 t4:p92-sel-isr: the method of t4:p91-sel-isr over the whole network module (banks/ln_net.inc, FN_NAME to FN_END) with the link routines: the real frame ISR is injected at instruction boundaries of the module (the first run of each
// instruction, and a few passes of each loop: the selects of $D1-$D8 and their accesses, the byte writes of FPRINT, the INIR read, the RECEIVE and the sends) in a sequence of the file words on a synchronous pretend link host:
// NETID 7 (op 15), OPEN "n:2" (op 9), FPRINT "hi" (op 11: the CR sends, the wait), three FLINE$ (op 12: two lines and an end mark), FEOF (op 13) before and after the end mark, CLOSE (op 10). The lines, FEOF, FS_USER, FS_NETU, FS_NETL, the
// part's handle states and what the host was given (the bytes pushed, the sends, the finish, the claim) must equal the run without interrupts. The control: the mutant ISR that does not restore $27 must change some of them.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke } from '../../tools/machine.mjs';
import { createPretendLink } from '../lib/p92.mjs';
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
  const fresh = (leave) => {
    const host = createPretendLink({ number: 1, inbox: [Uint8Array.from([111, 110, 101, 13]), Uint8Array.from([116, 119, 111, 13]), null] });
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, disk: diskHost().host, net: host, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register' } }) : ctx.machine('full', { images: 'build', disk: diskHost().host, net: host });
    const K = storageKit(m, S); K.boot(); poke(m, NAME, [...Buffer.from('"n:2"'), 0]);
    return { m, K, host };
  };
  const sig = (m, K, host, out) => JSON.stringify([out, K.cell('FS_USER')[0], K.cell('FS_NETU')[0], K.cell('FS_NETL')[0], m.added.net.handles.map((h) => h.state), host.log.opened, host.log.pushed, host.log.sent, host.log.finished, host.log.claimed, host.log.received]);
  const op = (K, m) => {
    const o = { iff: 1, each: K.each, maxInstr: 400_000_000 }, out = [];
    const nid = K.call(0x2034, { a: 15, c: 7 }, o); out.push(nid.carry ? 'netid err ' + nid.a : 'netid ok');
    const r = K.call(0x2034, { a: 9, b: 2 }, o); if (r.carry) { out.push('open ' + r.a); return out; }
    const h = r.bc & 255;
    poke(m, CHUNK, [104, 105]);
    const f = K.call(0x2034, { a: 11, c: h, d: 0, e: 2 }, o); out.push(f.carry ? 'fprint err ' + f.a : 'fprint ok');
    for (let i = 0; i < 2; i++) { const l = K.call(0x2034, { a: 12, c: h }, o); out.push(l.carry ? 'err ' + l.a : Buffer.from(peek(m, CHUNK, l.bc >> 8)).toString('latin1')); }
    let e = K.call(0x2034, { a: 13, c: h }, o); out.push(e.carry ? 'err ' + e.a : 'eof ' + (e.bc & 255));
    const l3 = K.call(0x2034, { a: 12, c: h }, o); out.push(l3.carry ? 'err ' + l3.a : 'line[' + (l3.bc >> 8) + ']');
    e = K.call(0x2034, { a: 13, c: h }, o); out.push(e.carry ? 'err ' + e.a : 'eof ' + (e.bc & 255));
    const c = K.call(0x2034, { a: 10, c: h }, o); out.push(c.carry ? 'err ' + c.a : 'closed');
    return out;
  };
  const pass = (at, leave) => {
    const { m, K, host } = fresh(leave); let j = 0, injected = false; const st = m.cpu.state;
    K.each = (n, pc) => {
      if (pc < LO || pc >= HI) return;
      if (j++ !== at || injected) return;
      injected = true; const sp0 = st.sp;
      if (!m.cpu.irq()) { injected = false; return; }
      let guard = 0;
      do { m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
    };
    const out = op(K, m), s = sig(m, K, host, out); ctx.release(m);
    return { s, injected, out };
  };
  const base = pass(-1, false);
  if (base.out.join('|') !== 'netid ok|fprint ok|one|two|eof 0|line[0]|eof 1|closed') bad.push(`the run without interrupts: ${base.out.join('|')}`);
  const total = (() => { const { m, K } = fresh(false); let c = 0; K.each = (n, pc) => { if (pc >= LO && pc < HI) c++; }; op(K, m); ctx.release(m); return c; })();
  const stride = Math.max(1, Math.floor(total / 150)), todo = []; for (let i = 0; i < total; i += stride) todo.push(i); for (let i = 0; i < 40; i++) todo.push(i);
  let diff = 0, hit = 0, first = null;
  for (const at of [...new Set(todo)]) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= at; } }
  if (diff) bad.push(`${diff} boundaries changed the end state with the real ISR; first ${first}`);
  if (hit < 60) bad.push(`only ${hit} boundaries were reached`);
  let tried = 0, differs = 0;
  for (const at of [...new Set(todo)].slice(0, 100)) { if (tried >= 90) break; tried++; let s; try { s = pass(at, true).s; } catch { s = 'hang'; } if (s !== base.s) differs++; }
  if (differs === 0) bad.push(`control: the mutant ISR made no difference at ${tried} boundaries (the method proves nothing)`);
  notes.push(`NETID, OPEN n:, FPRINT, 3 x FLINE$, 2 x FEOF, CLOSE: ${total} network-module instructions, ${hit} boundaries injected (every ${stride}th and the first 40), all equal the run without interrupts; control: the mutant ISR breaks ${differs} of ${tried}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p92-sel-isr');
