// P4.4 T1 t1:p44-calc-direct: the calculator boundary routines and the number-to-text routines, called by symbol (EXROM up to the P4.4-1 step 2 build, bank H from step 3; P5.3b: the float formatter by a far call to bank 0).
// The golden values were recorded from build e4ef5f60fa04 (P4.3, before any P4.4 change): `P44_RECORD=1 node tests/t1/p44-calc-direct.mjs` prints them.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, callRoutine } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const GOLDEN = {"intToFp":[{"sp":1,"top":[0,0,0,0,0],"c":0},{"sp":1,"top":[0,0,1,0,0],"c":0},{"sp":1,"top":[0,255,255,255,0],"c":0},{"sp":1,"top":[0,0,7,0,0],"c":0},{"sp":1,"top":[0,0,210,4,0],"c":0},{"sp":1,"top":[0,0,255,127,0],"c":0},{"sp":1,"top":[0,255,0,128,0],"c":0}],"fpToInt":[{"hl":0,"c":0,"sp":0},{"hl":1,"c":0,"sp":0},{"hl":65535,"c":0,"sp":0},{"hl":7,"c":0,"sp":0},{"hl":1234,"c":0,"sp":0},{"hl":32767,"c":0,"sp":0},{"hl":32768,"c":0,"sp":0},{"hl":0,"c":0,"sp":0},{"hl":2,"c":0,"sp":0},{"hl":65534,"c":0,"sp":0},{"hl":32767,"c":1,"sp":0},{"hl":3,"c":0,"sp":0},{"hl":32767,"c":1,"sp":0}],"pushPi":{"sp":1,"top":[130,73,15,218,162]},"pushRaw":[{"sp":1,"top":[128,0,0,0,0]},{"sp":1,"top":[130,48,0,0,0]},{"sp":1,"top":[130,176,0,0,0]},{"sp":1,"top":[145,67,80,0,0]},{"sp":1,"top":[130,73,15,218,162]},{"sp":1,"top":[162,21,2,249,0]}],"spToPtr":[0,5,15,35],"numText":["0","1","-1","7","1234","32767","-32768"],"floatText":["0.5000","2.7500","100000.0000","3.1416","10000000000.0000"]};

const FLOATS = [[0x80, 0, 0, 0, 0], [0x82, 0x30, 0, 0, 0], [0x82, 0xB0, 0, 0, 0], [0x91, 0x43, 0x50, 0, 0], [0x82, 0x49, 0x0F, 0xDA, 0xA2], [0xA2, 0x15, 0x02, 0xF9, 0x00]];
const INTS = [0, 1, -1, 7, 1234, 32767, -32768];

export default async function run(ctx) {
  const S = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, RET = 0xFE00, BUF = 0xF600;
  if (runUntil(m, [ctx.sym('build-home', 'IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no IO_READ_KEY');
  const CSP = S('CALC_SP'), CST = S('CALC_STACK');
  const call = (name, regs = {}) => {
    callRoutine(m, S(name), { retTo: RET });
    Object.assign(st, regs);
    if (runUntil(m, [RET], { maxInstr: 2_000_000 }).status !== 'HIT') throw new Error(`${name} did not return`);
  };
  const hl = (v) => ({ h: (v >> 8) & 255, l: v & 255 }), de = (v) => ({ d: (v >> 8) & 255, e: v & 255 });
  const top = () => { const n = peek(m, CSP, 1)[0]; return { sp: n, top: n ? Array.from(peek(m, CST + 5 * (n - 1), 5)) : [] }; };
  const reset = () => poke(m, CSP, [0]);
  const text = (a) => { const out = []; for (let i = 0; i < 48; i++) { const c = peek(m, a + i, 1)[0]; if (!c) break; out.push(c); } return Buffer.from(out).toString('latin1'); };
  // P5.3b (size review H2): the formatter is bank 0 code now. It is called through the far-call record (CALL FARCALL / DB 0 / DW FMT_E_FLOAT), so bank 0 is shown while it runs; the golden values are unchanged.
  const STUB = 0xF700, FC = S('FARCALL'), FE = S('FMT_E_FLOAT');
  const farFloatText = () => {
    poke(m, STUB, [0xCD, FC & 255, FC >> 8, 0, FE & 255, FE >> 8, 0x18, 0xFE]);
    st.sp = 0xFF00; st.pc = STUB; st.halted = 0;
    if (runUntil(m, [STUB + 6], { maxInstr: 2_000_000 }).status !== 'HIT') throw new Error('the far call to the float formatter did not return');
  };
  const got = {};
  got.intToFp = INTS.map((v) => { reset(); call('CALC_INT_TO_FP', hl(v & 0xFFFF)); return { ...top(), c: st.f & 1 }; });
  got.fpToInt = [...INTS.map((v) => ['CALC_INT_TO_FP', hl(v & 0xFFFF)]), ...FLOATS.map((f) => ['raw', f])].map(([how, arg]) => {
    reset();
    if (how === 'raw') { poke(m, BUF, arg); call('CALC_PUSH_FP_RAW', hl(BUF)); } else call(how, arg);
    call('CALC_FP_TO_INT');
    return { hl: (st.h << 8) | st.l, c: st.f & 1, sp: peek(m, CSP, 1)[0] };
  });
  reset(); call('CALC_PUSH_PI'); got.pushPi = top();
  got.pushRaw = FLOATS.map((f) => { reset(); poke(m, BUF, f); call('CALC_PUSH_FP_RAW', hl(BUF)); return top(); });
  got.spToPtr = [0, 1, 3, 7].map((n) => { poke(m, CSP, [n]); call('CALC_SP_TO_NEXT_FREE_PTR'); return ((st.d << 8) | st.e) - CST; });
  got.numText = INTS.map((v) => { call('BASIC_NUM_TO_STRING_EXROM', de(v & 0xFFFF)); return text((st.h << 8) | st.l); });
  got.floatText = FLOATS.filter((f) => !(f[1] & 0x80)).map((f) => { reset(); poke(m, BUF, f); call('CALC_PUSH_FP_RAW', hl(BUF)); farFloatText(); return text((st.h << 8) | st.l); });
  reset();
  if (process.env.P44_RECORD) console.log('GOLDEN ' + JSON.stringify(got));
  const bad = [];
  for (const k of Object.keys(got)) if (JSON.stringify(got[k]) !== JSON.stringify(GOLDEN?.[k])) bad.push(`${k}: got ${JSON.stringify(got[k]).slice(0, 120)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 2).join('; ') : `${Object.values(got).reduce((n, v) => n + (Array.isArray(v) ? v.length : 1), 0)} results equal the P4.3 golden values; number text ${got.numText.join(' ')}; float text ${got.floatText.join(' ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p44-calc-direct');
