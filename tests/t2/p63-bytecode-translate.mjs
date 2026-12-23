// P6.3 t2:p63-bytecode-translate (docs/parts/P6.3.md section 6, plan review D7): the compile-parity guard that replaces T3c's bytecode compare. For every baseline case that compiles on both sides
// (Leap: stop compiled, ce 0; LeapNext: stop compiled, ce 0, one code bank) it walks LeapNext's code and Leap's code in step and checks that they are the SAME program but for the address operands:
// (Leap's operand is the offset from the code base, LeapNext's is $8000 + the offset) each of the 12 opcode numbers with a code-address operand (6 12 13 14 15 47 52 53 72 73 74 77) has 2 bytes [lo][hi] in Leap and 3 bytes [lo][hi][bank] in LeapNext, and the address is $8000 + the
// position in LeapNext's stream where Leap's target offset lands (every earlier address operand has grown by one byte). The walk needs no table of all operand lengths: it advances both streams byte for
// byte, and at a byte that is one of the 12 opcode numbers it tries the address-operand reading first and the plain-data reading second, backtracking (an operand byte that happens to equal an opcode number is
// the only ambiguity; the program is accepted only when some reading consumes BOTH streams exactly and every address checks). Four conditions (review D7): (1) a frozen list of the cases that are
// excused, with its count; (2) the count of compared cases is pinned (a lower count is a stop: cases must not drop out silently); (3) the walker fails closed (a stream that cannot be walked is a difference,
// never a pass); (4) a planted control: a wrong target byte, a missing bank byte and a changed opcode are each reported.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const ADDR_PRE = { 6: 0, 12: 0, 15: 0, 47: 0, 52: 0, 53: 0, 72: 0, 73: 0, 13: 1, 14: 1, 74: 1, 77: 4 };   // operand bytes before the address
const BASE_LN = 0x8000;
// (1) The frozen excuse list: the 93 cases whose bytecode is not Leap's by design, recorded at P6.3 from the run and checked against the 137 `bytecode` entries of HEAD's expected_diffs.json (each of the 93 was
// excused there: 59 by class D (DIM emits its sizes as expressions, P5.2), 23 by class B (a package word that is built now, P3.3-P5.5), 11 by class K (array limits lifted, P5.2)). The list never grows
// without a recorded decision: a difference outside it is a stop, and so is a change of its count.
export const EXCUSED = [
  'corpus:fn.rnd.covers', 'corpus:fn.def_array_param_collision', 'corpus:arr.basic', 'corpus:arr.zero_init',
  'corpus:arr.nested_index', 'corpus:arr.expr_index', 'corpus:arr.oob_read', 'corpus:arr.oob_read_neg',
  'corpus:arr.oob_write', 'corpus:arr.oob_write_neg', 'corpus:arr.float_index', 'corpus:arr.float_value',
  'corpus:arr.promoted_value', 'corpus:arr.dim_huge', 'corpus:arr.dimn', 'corpus:arr.name_scalar_collision',
  'corpus:arr.many', 'corpus:arr.str_basic', 'corpus:arr.str_default_width', 'corpus:arr.str_width',
  'corpus:arr.str_width_big', 'corpus:arr.str_width_200', 'corpus:arr.str_oob', 'corpus:arr.str_oob_neg',
  'corpus:arr.str_empty_elem', 'corpus:arr.in_proc', 'corpus:arr.in_fn', 'corpus:arr.loop_fill',
  'corpus:mem.oob_write_end', 'corpus:mem.oob_write_end2', 'corpus:mem.oob_write_neg', 'corpus:mem.float_store',
  'corpus:mem.strarr_oob_end', 'corpus:mem.strarr_oob_neg', 'corpus:mem.oob_neg_big', 'corpus:dim.big.8000',
  'corpus:dim.big.16000', 'corpus:dim.big.16500', 'corpus:dim.big.20000', 'corpus:dim.big.32767',
  'corpus:dim.bigstr.1000x32', 'corpus:dim.bigstr.3000x32', 'corpus:dim.bigstr.2100x32', 'corpus:dim.bigstr.300x255',
  'corpus:pkg.shapes.circle', 'corpus:pkg.shapes.fill', 'corpus:pkg.mode.toggle', 'corpus:pkg.mode.colour_rows',
  'corpus:pkg.mode.bad', 'corpus:pkg.graphics.all', 'corpus:strrec.31_vs_array', 'corpus:strrec.31_vs_array_write',
  'corpus:strrec.31_concat', 'corpus:pkg.shapes.float_radius', 'manual:guide.arr.1', 'manual:guide.arr.2',
  'manual:guide.pkg.1', 'manual:kw.block.1', 'manual:kw.circle.1', 'manual:kw.cplot.1',
  'manual:kw.dim.1', 'manual:kw.dim.2', 'manual:kw.dim.3', 'manual:kw.dimn.1',
  'manual:kw.fill.1', 'manual:kw.frame.1', 'manual:kw.free.1', 'manual:kw.invert.1',
  'manual:kw.mode.1', 'manual:con.arrays.1', 'manual:mem.free.1', 'manual:con.sound.1',
  'manual:udg.face.1', 'manual:udg.rocket.1', 'manual:udg.walk.1', 'manual:udg.string.1',
  'manual:pkg.mode.1', 'manual:pkg.mode.5', 'manual:pkg.mode.2', 'manual:pkg.shapes.1',
  'manual:pkg.shapes.2', 'manual:pkg.graphics.1', 'manual:pkg.graphics.2', 'manual:prog.primes.1',
  'manual:prog.fib.2', 'manual:prog.sort.1', 'manual:prog.sort.2', 'manual:prog.binary.1',
  'manual:app.verr.ve10', 'manual:app.verr.ve11', 'manual:app.verr.ve64', 'manual:app.verr.ve12',
  'manual:app.chars.3',
  // P7.2 (OD17, class G): a lone HIDE n is the chip's sprite statement now (opcode 94), Leap's was its package call
  'corpus:pkg.sprite.badslot', 'manual:app.verr.ve19',
  // P10.2: CBEEP is the VM's opcode 103 (Leap: a package call), the four cases that use it
  'manual:kw.cbeep.1', 'manual:pkg.cbeep.1', 'manual:app.verr.ve15.h', 'manual:app.verr.ve15.i'];
export const EXCUSED_COUNT = 99;
export const PIN_COMPARED = 762;   // (2) the cases compared on both sides (Leap compiled, LeapNext compiled in one bank): 669 walk equal, 93 the excused ones when the floor was set (95 now)

// walk(L, N, baseLeap, bank): baseLeap is 0 (Leap's operand is the bytecode offset itself) -> { ok, why }
// P12.5 (note section 9 item 2): a DEF FN with a parameter copies its result before the unbind (PUSH_I8 0, ADD = 01 00 05 ahead of 57 id 54); Leap does not. The walker steps over exactly that sequence, and only there,
// and the cases that need it are pinned (so each differs from Leap by the copy and the address bytes alone). The two others with such a DEF FN, corpus:fn.def_array_param_collision and corpus:arr.in_fn, are excused above (arrays).
export const DEFFN_COPY = ['corpus:proc.fn_arg', 'corpus:proc.deffn_inside', 'corpus:fn.def_basic', 'corpus:fn.def_float', 'corpus:fn.def_nested_call', 'corpus:fn.def_recursive', 'corpus:fn.def_param_restore', 'corpus:fn.def_global', 'corpus:fn.def_in_expr', 'corpus:fn.def_arg_fn', 'corpus:fn.def_mod_param', 'manual:guide.proc.3', 'manual:kw.deffn.1', 'manual:kw.deffn.2'];

export function walk(L, N, baseLeap, bank) {
  const failed = new Set();
  let steps = 0;
  const go = (i, j, pairs) => {
    for (;;) {
      if (++steps > 4_000_000) return null;   // fail closed
      if (i === L.length && j === N.length) return pairs;
      if (i >= L.length || j >= N.length) return null;
      const a = L[i], b = N[j];
      if (a !== b) {
        if (a === 57 && L[i + 2] === 54 && b === 1 && N[j + 1] === 0 && N[j + 2] === 5 && N[j + 3] === 57 && N[j + 5] === 54) { pairs = [...pairs, [i, -1]]; j += 3; continue; }   // the DEF FN result copy (-1 marks it)
        return null;
      }
      const key = i * 65536 + j;
      if (failed.has(key)) return null;
      if (a in ADDR_PRE) {
        const pre = ADDR_PRE[a], span = 1 + pre;
        if (i + span + 2 <= L.length && j + span + 3 <= N.length) {
          let same = true;
          for (let k = 0; k < span; k++) if (L[i + k] !== N[j + k]) same = false;
          if (same) {
            const r = go(i + span + 2, j + span + 3, [...pairs, [i + span, j + span]]);
            if (r) return r;
          }
        }
        // the plain reading of this byte
        const r2 = go(i + 1, j + 1, pairs);
        if (!r2) failed.add(key);
        return r2;
      }
      i++; j++;
    }
  };
  const pairs = go(0, 0, []);
  if (!pairs) return { ok: false, why: 'the two streams do not walk to a common end' };
  const operands = pairs.filter(([, ja]) => ja >= 0), copies = pairs.filter(([, ja]) => ja < 0);
  const pos = (t) => t + operands.filter(([ia]) => ia + 2 <= t).length + 3 * copies.filter(([ia]) => ia < t).length;   // Leap offset t -> LeapNext offset
  for (const [ia, ja] of operands) {
    const t = (L[ia] | (L[ia + 1] << 8)) - baseLeap;
    if (t < 0 || t > L.length) return { ok: false, why: `Leap target ${t} out of the program at ${ia}` };
    const want = BASE_LN + pos(t), have = N[ja] | (N[ja + 1] << 8);
    if (want !== have) return { ok: false, why: `address operand at ${ia}: LeapNext has $${have.toString(16)}, the translated target is $${want.toString(16)}` };
    if (N[ja + 2] !== bank) return { ok: false, why: `bank byte at ${ia}: ${N[ja + 2]}, want ${bank}` };
  }
  return { ok: true, pairs: operands.length, copies: copies.length };
}

const hexBytes = (h) => Uint8Array.from(Buffer.from(h, 'hex'));

export default async function run(ctx) {
  const bad = [];
  // (4) the planted control, on a hand-made pair: GOTO-like JMP over a PUSH_I16 whose operand byte is 6 (an opcode number as data)
  {
    const L = Uint8Array.from([2, 6, 0, 6, 0x06, 0x00, 1, 7, 0]), base = 0;   // PUSH_I16 6; JMP to offset 6 (PUSH_I8 7); Leap's operand is the offset itself
    const N = Uint8Array.from([2, 6, 0, 6, 0x07, 0x80, 0x55, 1, 7, 0]);   // the target is offset 7 in LeapNext: $8007
    if (!walk(L, N, base, 0x55).ok) bad.push(`control: a correct pair (an opcode number as data) is rejected: ${walk(L, N, base, 0x55).why}`);
    const wrongTarget = Uint8Array.from(N); wrongTarget[4] = 0x06;
    if (walk(L, wrongTarget, base, 0x55).ok) bad.push('control: a wrong target byte was not reported');
    const noBank = Uint8Array.from([2, 6, 0, 6, 0x07, 0x80, 1, 7, 0]);
    if (walk(L, noBank, base, 0x55).ok) bad.push('control: a missing bank byte was not reported');
    const wrongBank = Uint8Array.from(N); wrongBank[6] = 0x54;
    if (walk(L, wrongBank, base, 0x55).ok) bad.push('control: a wrong bank byte was not reported');
    const wrongOp = Uint8Array.from(N); wrongOp[7] = 2;
    if (walk(L, wrongOp, base, 0x55).ok) bad.push('control: a changed opcode was not reported');
    if (walk(L, N.subarray(0, 9), base, 0x55).ok) bad.push('control: a truncated stream was not reported (the walker must fail closed)');
    // the DEF FN copy: a JMP past PARAM_UNBIND, RET_DEFFN
    const dl = Uint8Array.from([6, 6, 0, 57, 3, 54, 1, 7]), dn = Uint8Array.from([6, 0x0A, 0x80, 0x55, 1, 0, 5, 57, 3, 54, 1, 7]);
    const good = walk(dl, dn, 0, 0x55);
    if (!good.ok || good.copies !== 1) bad.push(`control: the DEF FN copy is not accepted: ${good.why}`);
    const notCopy = Uint8Array.from(dn); notCopy[5] = 1;
    if (walk(dl, notCopy, 0, 0x55).ok) bad.push('control: another sequence before PARAM_UNBIND was not reported');
  }
  const cases = JSON.parse(Buffer.from(ctx.file('out/baseline/cases.json')).toString('utf8'));
  const t3c = JSON.parse(Buffer.from(ctx.file('out/baseline/t3c.json')).toString('utf8'));
  const env = ctxEnv(ctx);
  let compared = 0, multi = 0, worst = 0;
  const differ = [], copied = [];
  for (const k of cases) {
    const id = `${k.set}:${k.id}`, b = t3c[id];
    if (!b || b.ce !== 0 || b.stop !== 'compiled' || !b.bytecode) continue;
    const r = runCase(env, { ...k, packages: [] }, 'compile').t3c;
    if (r.ce !== 0 || r.stop !== 'compiled') continue;   // another outcome: t3c compares ce and stop, and the class entries excuse them
    if (!r.bytecode) { multi++; continue; }
    compared++;
    {   // plan review M4 (data pass for t1:p63-expand): the program's code is within the sum of 4L + 8 over its lines
      const chars = k.lines.reduce((a, l) => a + l.length, 0), bound = 1 + k.lines.reduce((a, l) => a + 4 * l.length + 8, 0), n = r.bytecode.length / 2;
      if (n > bound) bad.push(`${id}: ${n} B of code for ${chars} characters, over the 4L + 8 bound ${bound}`);
      worst = Math.max(worst, n / Math.max(1, chars));
    }
    const w = walk(hexBytes(b.bytecode), hexBytes(r.bytecode), 0, r.codeBank);
    if (!w.ok) differ.push(id);
    else if (w.copies) copied.push(id);
  }
  if (new Set(EXCUSED).size !== EXCUSED.length || EXCUSED.length !== EXCUSED_COUNT) bad.push(`the frozen excuse list has ${EXCUSED.length} entries, pinned ${EXCUSED_COUNT}`);
  const outside = differ.filter((id) => !EXCUSED.includes(id));
  if (outside.length) bad.push(`${outside.length} case(s) differ from Leap's bytecode and are not on the excuse list: ${outside.slice(0, 5).join(', ')}`);
  if (compared < PIN_COMPARED) bad.push(`only ${compared} cases were compared, pinned ${PIN_COMPARED}: a case dropped out`);
  if (JSON.stringify([...copied].sort()) !== JSON.stringify([...DEFFN_COPY].sort())) bad.push(`the cases that differ by the DEF FN copy are not the pinned ${DEFFN_COPY.length}: ${copied.join(', ')}`);
  if (multi) bad.push(`${multi} corpus case(s) compiled into more than one code bank (their bytecode was not walked)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${compared} cases compared (worst code/source ratio ${worst.toFixed(2)} B a character, inside 4L + 8 for every case), ${compared - differ.length} walk equal (address operands translated, every target checked; ${copied.length} of them but for the DEF FN result copy), ${differ.length} differ and all are on the frozen excuse list of ${EXCUSED_COUNT}; the control (a wrong target, a missing bank byte, a wrong bank byte, a changed opcode, a truncated stream, an opcode number as data) is reported/accepted as planted` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p63-bytecode-translate');
