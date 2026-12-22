// P4.4b T1 t1:p44b-stack-paths (docs/parts/P4.4b.md 1.3, 7): the paged operand stack, routine by routine. VM_PUSH and VM_POP are called by symbol with interrupts off: the whole 340 entries (values, tags, the
// address of every entry, the registers and flags of the contract), overflow on 341, underflow on empty, the page-edge oscillation, and the T states of the four paths. VM_TEMP_PICK: empty stack, one entry,
// an entry behind a page edge, every slot live (error 2). The errors return through VM_ERR_COMMON, which unwinds to VM_RUN_SP: the unit points that at its own return address.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, callRoutine, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], S = (n) => { try { return ctx.sym('build-home', n); } catch { return ctx.sym('build-exrom', n); } };
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, RET = 0xFE00, RUNSP = 0xFD00;
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no IO_READ_KEY');
  const SP = S('VM_SP'), ERR = S('VM_ERROR_CODE');
  const sp = () => { const b = peek(m, SP, 2); return b[0] | (b[1] << 8); };
  const hex = (v) => '$' + v.toString(16).toUpperCase();
  // the address of the i-th pushed entry (0 based): pages $DF down to $DC, 85 entries a page, $FC down to $00
  const at = (i) => 0xDF00 - 256 * Math.floor(i / 85) + 0xFC - 3 * (i % 85);
  const call = (name, regs = {}) => {
    callRoutine(m, S(name), { retTo: RET });
    poke(m, RUNSP, [RET & 255, RET >> 8]); poke(m, S('VM_RUN_SP'), [RUNSP & 255, RUNSP >> 8]); poke(m, ERR, [0]);
    st.iff1 = 0; st.iff2 = 0;
    Object.assign(st, regs);
    const t0 = ticks(m);
    if (runUntil(m, [RET], { maxInstr: 100_000 }).status !== 'HIT') throw new Error(`${name} did not return`);
    return { t: (ticks(m) - t0) / 8, err: peek(m, ERR, 1)[0] };
  };
  const start = () => poke(m, SP, [S('VM_STACK_TOP') & 255, S('VM_STACK_TOP') >> 8]);
  const val = (i) => (i * 181 + 7) & 0xFFFF, tag = (i) => i % 3;
  const push = (v, a, f = 0) => call('VM_PUSH', { h: v >> 8, l: v & 255, a, f });
  const T = {};
  // ---- fill
  start();
  for (let i = 0; i < 340; i++) {
    const v = val(i), f = (i * 37) & 0xFF, r = push(v, tag(i), f), a = at(i);
    T[i && i % 85 === 0 ? 'pushSlow' : 'pushFast'] ??= r.t;
    if (r.err) { bad.push(`push ${i}: error ${r.err}`); break; }
    if (sp() !== a || ((st.d << 8) | st.e) !== v || ((st.h << 8) | st.l) !== a + 2 || st.a !== tag(i) || st.f !== f) { bad.push(`push ${i}: SP ${hex(sp())} (want ${hex(a)}), DE ${st.d << 8 | st.e}, HL ${hex(st.h << 8 | st.l)}, A ${st.a}, F ${st.f} (${f})`); break; }
    const b = peek(m, a, 3); if (b[0] !== (v & 255) || b[1] !== v >> 8 || b[2] !== tag(i)) { bad.push(`push ${i}: entry ${[...b]}`); break; }
  }
  const full = sp(), over = push(1, 0);
  if (over.err !== 2 || sp() !== full || full !== 0xDC00) bad.push(`push 341: error ${over.err} (want 2), SP ${hex(sp())}`);
  // ---- drain
  poke(m, SP, [0x00, 0xDC]);
  for (let i = 339; i >= 0; i--) {
    const r = call('VM_POP');
    // the page above is read when the page below is empty: entry i with i % 85 = 84 is popped from an empty page
    T[i < 339 && i % 85 === 84 ? 'popSlow' : 'popFast'] ??= r.t;
    const want = at(i) + 3, de = (st.d << 8) | st.e;
    if (r.err || ((st.h << 8) | st.l) !== val(i) || st.a !== tag(i) || de !== want || sp() !== want || (st.f & 0x41) !== 0x01) { bad.push(`pop ${i}: err ${r.err}, HL ${st.h << 8 | st.l} (${val(i)}), A ${st.a}, DE ${hex(de)} (want ${hex(want)}), F ${st.f}`); break; }
  }
  const under = call('VM_POP');
  if (under.err !== 3 || sp() !== 0xDFFF) bad.push(`pop of an empty stack: error ${under.err} (want 3), SP ${hex(sp())}`);
  // ---- the page edge: 86 entries, then pop and push across it
  start(); for (let i = 0; i < 86; i++) push(val(i), 0);
  if (sp() !== 0xDEFC) bad.push(`86 entries: SP ${hex(sp())}`);
  call('VM_POP'); if (sp() !== 0xDEFF) bad.push(`after one pop: SP ${hex(sp())}, want the empty page $DEFF`);
  push(1234, 1); if (sp() !== 0xDEFC) bad.push(`push back into the empty page: SP ${hex(sp())}`);
  call('VM_POP'); call('VM_POP'); if (((st.h << 8) | st.l) !== val(84) || sp() !== 0xDF03) bad.push(`pop across the edge: HL ${st.h << 8 | st.l}, SP ${hex(sp())}`);
  // ---- the T states (fast: today's 116 / 105 became 118 / 104)
  if (T.pushFast !== 118 || T.popFast !== 104 || !(T.pushSlow > T.pushFast) || !(T.popSlow > T.popFast)) bad.push(`T states ${JSON.stringify(T)}: want push 118, pop 104, the slow paths dearer`);
  // ---- VM_TEMP_PICK (A = first index, B = slots, E = tag)
  const pick = (first, n, e) => { const r = call('VM_TEMP_PICK', { a: first, b: n, e }); return r.err ? 'e' + r.err : st.a; };
  const fill = (entries) => { start(); for (const [v, t] of entries) push(v, t); };
  const want = (tagName, got, w) => { if (got !== w) bad.push(`TEMP_PICK ${tagName}: ${got}, want ${w}`); };
  fill([]); want('empty stack', pick(5, 4, 1), 5);
  fill([[5, 1]]); want('one entry that refers', pick(5, 4, 1), 6);
  fill([[5, 2]]); want('one entry of another tag', pick(5, 4, 1), 5);
  fill([[0x105, 1]]); want('a value with a high byte', pick(5, 4, 1), 5);
  const ints = (n) => Array.from({ length: n }, () => [5, 0]);
  fill([[5, 1], ...ints(84), [6, 1]]); want('references on both sides of the page edge', pick(5, 4, 1), 7);
  if (sp() !== 0xDEFC) bad.push(`the edge set-up: SP ${hex(sp())}`);
  fill([[5, 1], ...ints(85)]); call('VM_POP'); want('an empty top page', pick(5, 4, 1), 6);
  if (sp() !== 0xDEFF) bad.push(`the empty-page set-up: SP ${hex(sp())}`);
  fill([[5, 1], ...ints(254), [6, 1]]); want('a reference four pages down', pick(5, 4, 1), 7);
  fill([[5, 1], [6, 1], [7, 1], [8, 1]]); want('every slot live', pick(5, 4, 1), 'e2');
  // P12.5: no index past 255 (249-251 numeric names leave fewer than 8 slots); without the wrap test the next candidate would be 0, a variable's own slot
  fill([[252, 1], [253, 1], [254, 1]]); want('the last index', pick(252, 8, 1), 255);
  fill([[252, 1], [253, 1], [254, 1], [255, 1]]); want('no wrap past 255', pick(252, 8, 1), 'e2');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `340 entries at their addresses, 341 = error 2, empty pop = error 3, page edge both ways; T push ${T.pushFast} (page change ${T.pushSlow}), pop ${T.popFast} (page change ${T.popSlow}); TEMP_PICK across pages` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p44b-stack-paths');
