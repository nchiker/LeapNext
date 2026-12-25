// P5.2 t2:p52-dim-oom (docs/parts/P5.2.md 1.10, 8): error 64 claims and writes nothing and keeps the program: a count over 2^24, more banks than are free, the 24-bit wrap case (DIM b(500), then DIM a(32767,256)),
// and DIM with only the floor free; FILL then still works.
import { pathToFileURL } from 'node:url';
import { fileKit, textKit, peek, poke, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let m, F;
  const fresh = (program, opts = {}) => { m = ctx.machine('full', { images: 'build', ...opts }); F = fileKit(m, SY); F.boot(); if (program) F.setProgram(program); };
  const byte = (n, i = 0) => peek(m, S(n) + i)[0];
  const lines = () => F.rows().map((r) => r.trim()).filter(Boolean);
  const cells = () => [byte('MGR_FREE_CNT'), byte('MGR_DATA_N'), byte('DS_NEXT') + 256 * byte('DS_NEXT', 1) + 65536 * byte('DS_NEXT', 2)].join();
  const free = () => byte('MGR_FREE_CNT');
  // after a run-time error the editor is on the failing line: go to the empty line at the end before the next command
  const end = () => { typeKeys(m, SY, [S('KEY_PAGE_DOWN')], { maxInstr: 300_000_000 }); F.wait(); };
  const oom = (what, program, data, next) => {
    fresh(null); F.setProgram(program); const all = free();   // P6.1: the program's block is held already
    const before = F.prog().join();
    for (const pass of [1, 2]) {
      F.type('RUN');
      if (byte('VM_ERROR_CODE') !== 64) bad.push(`${what}, run ${pass}: error ${byte('VM_ERROR_CODE')}`);
      const want = [all - data, data, next].join();
      if (cells() !== want) bad.push(`${what}, run ${pass}: free,data,DS_NEXT = ${cells()}, want ${want}`);
      if (F.prog().join() !== before) bad.push(`${what}: the program changed`);
      F.dismiss(); end();
    }
  };
  oom('count over 2^24', ['DIM a(32767, 32767)'], 0, 16);
  oom('more banks than free', ['DIM a(32767, 20)'], 0, 16);
  oom('the wrap case', ['DIM b(500)', 'DIM a(32767, 256)'], 1, 32 + 2512);
  // only the floor free (P13.D 6b: the editor's share, one bank): a compile-end claim takes the rest (RUN releases only the data banks)
  fresh(null); F.setProgram(['DIM a(10)']);   // P6.1: the program's block first (a source claim never takes the floor), the floor is then 1
  const far = S('FARCALL'), at = S('MGR_E_CLAIM_CSP'), STUB = 0xF940, st = m.cpu.state;
  // P6.2: NEW (like any edit) now releases the compile banks (D5), so the claim of everything above the floor is made again after it
  const claimRest = () => {
    const saved = { ...st }, stack = Array.from(peek(m, 0xFEC0, 0x40)), n = free() - byte('MGR_FLOOR');
    poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
    const r = textKit(m, S).call(STUB, { b: n });
    poke(m, 0xFEC0, stack); Object.assign(st, saved);
    if (r.f & 1) bad.push('the claim was refused');
  };
  claimRest();
  F.type('RUN');
  if (byte('VM_ERROR_CODE') !== 64 || cells() !== [1, 0, 16].join()) bad.push(`floor only: error ${byte('VM_ERROR_CODE')}, cells ${cells()}`);
  F.dismiss(); end();
  F.type('NEW'); F.setProgram(['CIRCLE 100,90,20', 'FILL 100,90', 'PRINT "ok"']); claimRest(); F.type('RUN');   // NEW gave the block back (floor 0, 1 free); the program's block again (floor 1, 1 free after the claim). FILL claims no bank
  if (byte('VM_ERROR_CODE') !== 0 || !lines().includes('ok')) bad.push(`FILL with only the floor free: error ${byte('VM_ERROR_CODE')}`);
  if (cells() !== [1, 0, 16].join()) bad.push(`after FILL: ${cells()}, want 1,0,16 (the claim made again after NEW still holds the rest: 1 free = the floor)`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'error 64 for an oversized count, too many banks, the wrap case and the floor, with nothing claimed or written and the program kept; FILL still works' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-dim-oom');
