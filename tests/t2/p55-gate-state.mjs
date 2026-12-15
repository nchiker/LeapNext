// P5.5 t2:p55-gate-state (docs/parts/P5.5.md 6, 9): bank 1 is shown only inside the far call from BUILTIN_FN_NUM. After each of the five functions, in a loop and at the end of a run, GATE_SHOWN is $FF (HOME)
// and the three window shadows are what they were before; an error raised inside bank 1 (GATE_ERR) leaves nothing of bank 1 shown (t2:p55-errors checks the same cells after every error).
import { pathToFileURL } from 'node:url';
import { fileKit, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const cells = () => ({ gate: peek(m, S('GATE_SHOWN'))[0], win: Array.from(peek(m, S('WIN_SH'), 3)).join(','), fit: peek(m, S('WIN_FIT'))[0] });
  const before = cells();
  if (before.gate !== 0xFF) bad.push(`GATE_SHOWN before the run is $${before.gate.toString(16)}`);
  F.setProgram(['t = 0', 'FOR i = 1 TO 20', 't = t + EXP(i / 10) + LN(i) + ASN(i / 20) + ACS(i / 20 - 0.5) + ATN(i)', 'NEXT i', 'PRINT t', 'PRINT BANKS() + FREE() - FREE(1)']);
  F.type('RUN');
  const rows = F.rows().map((r) => r.trim()).filter(Boolean), after = cells();
  if (JSON.stringify(after) !== JSON.stringify(before)) bad.push(`cells changed: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  if (peek(m, S('VM_ERROR_CODE'))[0] !== 0) bad.push(`error ${peek(m, S('VM_ERROR_CODE'))[0]}`);
  if (rows.length !== 2 || !/^\d+\.\d{4}$/.test(rows[0]) || rows[1] !== '64.0000') bad.push(`screen: ${JSON.stringify(rows)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `100 calls of the five functions in a loop: GATE_SHOWN $FF, windows ${after.win}, no error (sum ${rows[0]})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-gate-state');
