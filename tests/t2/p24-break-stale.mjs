// P2.4 T2 t2:p24-break-stale (plan review finding 8): VM_HALTED is stale after every RUN (OP_HALT and every error exit set it; only VM_INIT_REGS clears it), so a HOME caller of the driver in
// immediate mode must zero VM_HALTED and VM_ERROR_CODE once before its first driver call. Three set-ups, each on a fresh machine: after a RUN that ended with HALT, after a RUN that ended with
// a run-time error (1/0), after a BREAK held in the editor. With the zeroing the driver call succeeds; WITHOUT it the same call returns 66 (the control). P2.5's units repeat these on SAVE/LOAD.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, typeKeys, runUntil, runFrames, pressKeys, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => ctx.sym('build-home', n), iok = SY.get('IO_READ_KEY'), bad = [], notes = [];
  const files = { 'A.BIN': new Uint8Array(100).fill(1) };
  const setups = {
    'after RUN ended by HALT': (m) => { type(m, 'PRINT 5'); type(m, 'RUN'); },
    'after RUN ended by a run-time error': (m) => { type(m, 'PRINT 1/0'); type(m, 'RUN'); },
    'after BREAK held in the editor': (m) => { pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 6); pressKeys(m, [[0, 0], [7, 0]], false); runFrames(m, 2); },
  };
  function type(m, s) { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); }
  for (const [name, setup] of Object.entries(setups)) {
    const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot');
    setup(m);
    const halted = peek(m, K.HALT, 1)[0], code = peek(m, K.ERRC, 1)[0];
    if (halted === 0) { bad.push(`${name}: VM_HALTED is 0, the set-up did not leave the stale flag`); continue; }
    // the control: no zeroing (an owned OPEN, so the BREAK leaves nothing queued at the part)
    let r = K.open(1, 'A.BIN', { owned: true });
    if (!r.carry || r.a !== 66) bad.push(`${name}: without the zeroing: ${JSON.stringify({ carry: r.carry, a: r.a })} (wanted 66)`);
    K.setHalt(0); K.setErr(0);                // the caller's one-time zeroing
    r = K.open(1, 'A.BIN', { owned: false }); if (r.carry) bad.push(`${name}: with the zeroing: status ${r.a}`);
    r = K.rdwr('read', 0, K.BUF, 100); if (r.carry || r.de !== 0) bad.push(`${name}: read after the zeroing: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    K.close(0);
    notes.push(`${name} (VM_HALTED ${halted}, error ${code}): 66 without the zeroing, success with it`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-break-stale');
