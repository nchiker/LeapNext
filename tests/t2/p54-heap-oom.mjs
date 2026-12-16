// P5.4 t2:p54-heap-oom (docs/parts/P5.4.md 1.2, 8; review L7): with every other bank claimed (the compile end takes them, as t2:p52-dim-oom does) and one array leaving a single 1 KB page in the data bank:
// (a) growth inside the page succeeds, (b) a freed block is reused, (c) growth that needs a new page is error 64, the old value stays and the machine goes on; INPUT likewise.
import { pathToFileURL } from 'node:url';
import { peek, poke, textKit } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

const long = (v, n, ch) => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "${ch}"`, 'NEXT i'];

export default async function run(ctx) {
  const bad = [];
  const fresh = () => {
    const s = session(ctx), { m, S, F, byte } = s;
    F.boot && 0;
    const far = S('FARCALL'), at = S('MGR_E_CLAIM_CSP'), STUB = 0xF940, st = m.cpu.state, saved = { ...st }, stack = Array.from(peek(m, 0xFEC0, 0x40)), n = byte('MGR_FREE_CNT') - byte('MGR_FLOOR') - 3;   // P6.1: the program's block takes one bank and raises the floor by one: 1 bank is left above the floor once it is stored
    poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
    const r = textKit(m, S).call(STUB, { b: n });
    poke(m, 0xFEC0, stack); Object.assign(st, saved);
    if (r.f & 1) bad.push('the claim was refused');
    return s;
  };
  // (a) and (b)
  {
    const s = fresh(), { F, out, run: runP, byte, check } = s;
    F.setProgram(['DIM a(1380)', 'g$ = "a"', 'h$ = "b"', 'g$ = "0123456789012345678901234567890123456789"', 'i$ = "c"', 'j$ = "d"', ...long('k', 200, 'z'), 'PRINT LEN(g$); " "; h$; i$; j$; " "; LEN(k$)']);
    const rows = runP();
    if (!rows.includes('40 bcd 200') || byte('VM_ERROR_CODE') !== 0) bad.push(`(a)(b): error ${byte('VM_ERROR_CODE')} ${JSON.stringify(rows.slice(-2))}`);
    if (byte('MGR_FREE_CNT') !== byte('MGR_FLOOR') || byte('MGR_DATA_N') !== 1) bad.push(`banks: free ${byte('MGR_FREE_CNT')}, data ${byte('MGR_DATA_N')}`);
    const why = check(); if (why.length) bad.push(`(a)(b): ${why[0]}`);
    void out;
  }
  // (c)
  {
    const s = fresh(), { F, out, run: runP, byte, check } = s;
    F.setProgram(['DIM a(1380)', 'k$ = "keep"', ...long('p', 200, 'q'), 'b1$ = p$', 'b2$ = p$', 'b3$ = p$', 'PRINT "not reached"']);
    const rows = runP();
    if (byte('VM_ERROR_CODE') !== 64) bad.push(`(c): error ${byte('VM_ERROR_CODE')} ${JSON.stringify(rows.slice(-2))}`);
    const r1 = out(':PRINT k$; " "; LEN(p$); " "; LEN(b1$); " "; LEN(b2$)');
    if (!r1.includes('keep 200 200 200')) bad.push(`(c): after the error ${JSON.stringify(r1.slice(-2))}`);
    out(':k$ = "k2"');
    if (!out(':PRINT k$').includes('k2')) bad.push('(c): a store that fits no longer works');
    out(':k$ = p$');
    if (byte('VM_ERROR_CODE') !== 64) bad.push(`(c): k$ = p$ error ${byte('VM_ERROR_CODE')}`);
    if (!out(':PRINT k$').includes('k2')) bad.push('(c): the old value was lost on a refused growth');
    const why = check(); if (why.length) bad.push(`(c): ${why[0]}`);
  }
  // INPUT: the page is full (k$ and m$ 16 B each, p$ and b1$ one 256 B block each), the typed value of the new variable m$ needs a block that is not there
  {
    const s = fresh(), { F, byte, out, key, SY } = s;
    F.setProgram(['DIM a(1380)', 'k$ = "keep"', 'm$ = "old"', ...long('p', 200, 'q'), 'b1$ = p$', 'INPUT m$', 'PRINT "not reached"']);
    F.type('RUN');
    F.type('y'.repeat(200));
    if (byte('VM_ERROR_CODE') !== 64) bad.push(`INPUT: error ${byte('VM_ERROR_CODE')}`);
    if (F.rows().some((r) => r.trim() === 'not reached')) bad.push('INPUT: the program went on');
    for (let i = 0; i < 4; i++) key(SY.get('KEY_PAGE_DOWN'));
    { F.type(':PRINT m$'); const rows = F.rows().map((r) => r.trim());  if (!rows.includes('old')) bad.push(`INPUT: the old value of m$ after the refusal ${JSON.stringify(rows.slice(-2))}`); }
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'with no free bank: growth in the page and free-list reuse succeed; growth needing a page is error 64, the old value stays, the machine goes on' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-heap-oom');
