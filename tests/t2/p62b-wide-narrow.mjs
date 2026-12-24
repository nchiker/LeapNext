// P6.2b t2:p62b-wide-narrow (docs/parts/P6.2b.md 3.1 "Narrow identity", review L1): a program with at most 251 / 251 / 255 / 255 names compiles to the SAME code as the stage-0 build. The list
// tests/lib/p62b-narrow-sha.json (recorded from build 408694378ed8 by tools/p62b-record-sha.mjs) holds one SHA-256 per case over `ce`, `stop` and the code chain's bytes, for the 772 baseline cases that
// compile in one code bank and the 23 tests/t5/programs. Every entry is recompiled and compared; a changed byte, a dropped case or a changed count fails. (The code reads no new opcode below 252 names.)
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { narrowShas, programShas, SHA_FILE } from '../lib/p62b.mjs';
import { bankSym } from '../lib/p123.mjs';

const T5 = ['arr-num', 'arr-str', 'compile-long', 'float-arith', 'float-step', 'gfx-attr', 'gfx-block', 'gfx-circle', 'gfx-cplot', 'gfx-fill', 'gfx-line', 'gfx-plot', 'gfx-plot-recolour', 'gfx-point', 'int-for', 'int-goto', 'mode-switch', 'print-scroll', 'print-wide', 'proc-call', 'proc-fib', 'str-concat', 'str-slice'];
// the two cases the part LIFTS (class W, P6.2b 3.10): they stopped at compile error 1 / 39 in the stage-0 build and compile now (their code is wide by design, so they are not on the list)
const LIFTED_W = ['manual:app.cerr.ce1', 'manual:app.cerr.ce39'];
// P6.5: the two cases that use ELSEIF stopped at compile error 2 in the stage-0 build (an unknown word) and compile now (class X)
const LIFTED_X = ['corpus:if.elseif_kw', 'corpus:ns.elseif'];
// P7.2 (OD17): a lone HIDE n (the cell-sprite form) and HIT(1,2) stopped at a compile error in the stage-0 build and compile now (class G)
const LIFTED_G = ['corpus:pkg.sprite.badslot', 'corpus:ns.hit', 'manual:app.verr.ve19'];
// P10.2: CBEEP is built (Leap ran it as a package call, the stage-0 build stopped at NOT YET): the four cases that use it compile now
const LIFTED_P = ['manual:kw.cbeep.1', 'manual:pkg.cbeep.1', 'manual:app.verr.ve15.h', 'manual:app.verr.ve15.i'];
// P12.1 (OD21 a, b, c, e, class J): a one-line IF, _ in a name, ^ and INPUT a(1) stopped at a compile error in the stage-0 build and compile now
const LIFTED_J = ['corpus:if.single_line', 'corpus:lex.ident.underscore', 'corpus:ns.pow', 'corpus:input.array'];
// P12.5 (class T): several or no parameters stopped at a compile error in the stage-0 build and compile now
const LIFTED_T = ['corpus:fn.def_two_args', 'corpus:proc.no_params', 'corpus:proc.two_params'];
// P12.5b (class U): a DEF FN string function stopped at compile error 50 in the stage-0 build and compiles now
const LIFTED_U = ['corpus:fn.def_string'];
// night fix A (class M): a second DIM of one shape compiles.
const LIFTED_M = ['corpus:arr.redim', 'corpus:clear.arrays', 'manual:app.cerr.ce38'];
const LIFTED = [...LIFTED_W, ...LIFTED_X, ...LIFTED_G, ...LIFTED_P, ...LIFTED_J, ...LIFTED_T, ...LIFTED_U, ...LIFTED_M];
// P12.5 (note section 9 item 2): a DEF FN with a parameter copies its result (PUSH_I8 0, ADD) before the unbind. These cases' code differs from the list by that alone: compiled by a ROM whose EMIT_FLOAT_COPY returns at
// once, each gives the recorded code. The list itself is not renewed.
const DEFFN_COPY = ['corpus:proc.fn_arg', 'corpus:proc.deffn_inside', 'corpus:fn.def_basic', 'corpus:fn.def_float', 'corpus:fn.def_nested_call', 'corpus:fn.def_recursive', 'corpus:fn.def_param_restore', 'corpus:fn.def_global', 'corpus:fn.def_in_expr', 'corpus:fn.def_arg_fn', 'corpus:fn.def_mod_param', 'corpus:fn.def_array_param_collision', 'corpus:arr.in_fn', 'manual:guide.proc.3', 'manual:kw.deffn.1', 'manual:kw.deffn.2'];
// ctx with EMIT_FLOAT_COPY = RET in bank 3
function noCopy(ctx) {
  const img = ctx.images('build'), banks = Uint8Array.from(img.banks), at = 3 * 8192 + bankSym(ctx, 3, 'EMIT_FLOAT_COPY') - 0x2000;
  if (banks[at] !== 0x3E) throw new Error('no LD A,n at EMIT_FLOAT_COPY');
  banks[at] = 0xC9;
  return { ...ctx, machine: (kind, opts = {}) => ctx.machine(kind, opts.images === 'build' ? { home: img.home, ex: img.ex, banks } : opts) };
}
export default async function run(ctx) {
  const rec = JSON.parse(Buffer.from(ctx.file(SHA_FILE)).toString('utf8'));
  const { shas, skipped } = narrowShas(ctx);
  Object.assign(shas, programShas(ctx, T5));
  const plain = narrowShas(noCopy(ctx), DEFFN_COPY).shas;
  const bad = [];
  if (Object.keys(rec.shas).length !== rec.count) bad.push(`the list holds ${Object.keys(rec.shas).length} entries, its own count says ${rec.count}`);
  for (const id of Object.keys(rec.shas)) {
    if (!(id in shas)) bad.push(`${id}: no bytecode now (the list has one)`);
    else if (DEFFN_COPY.includes(id)) {
      if (shas[id] === rec.shas[id]) bad.push(`${id}: the DEF FN result copy is missing`);
      if (plain[id] !== rec.shas[id]) bad.push(`${id}: without the DEF FN result copy the code still differs from the stage-0 build`);
    } else if (shas[id] !== rec.shas[id]) bad.push(`${id}: the code differs from the stage-0 build`);
  }
  for (const id of Object.keys(shas)) if (!(id in rec.shas) && !LIFTED.includes(id)) bad.push(`${id}: compiles now but is not on the list`);
  for (const id of LIFTED) if (!(id in shas)) bad.push(`${id}: a lifted case no longer compiles in one bank`);
  if (skipped !== rec.skipped - LIFTED.length) bad.push(`${skipped} cases without a one-bank bytecode, the list has ${rec.skipped} less the ${LIFTED.length} lifted`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} difference(s): ${bad.slice(0, 3).join(' | ')}` : `${rec.count} entries (${rec.count - T5.length} cases + ${T5.length} programs) compile to the stage-0 code (${DEFFN_COPY.length} of them with the DEF FN result copy switched off); the ${LIFTED.length} lifted cases (ce1, ce39, the two ELSEIF cases and the three P7.2 sprite cases the four P10.2 CBEEP cases and the other listed lifts) compile now; ${skipped} cases give no one-bank bytecode (as recorded less the lifted)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-wide-narrow');
