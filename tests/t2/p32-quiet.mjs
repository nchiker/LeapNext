// P3.2 t2:p32-quiet: `$24` bit 0 (the new keys stop pressing stock keys) is set ONCE, at cold start, by NK_INIT (PLAN 1.9): 1 after boot; still 1 after a typed NEW (stock NEW's door is dead once slot 0 is
// mapped, so it cannot clear it); a Reset clears it (the part's own reset) and the cold start sets it again.
import { pathToFileURL } from 'node:url';
import { fileKit, resetMachine, peek, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
  F.boot();
  const present = () => peek(m, SY.get('NK_PRESENT'))[0];
  if (!m.keyboard.quiet) bad.push('$24 bit 0 is clear after boot');
  if (present() !== 0xFF) bad.push(`NK_PRESENT is ${present()} after boot, wanted $FF`);
  F.cmd('NEW');
  if (!m.keyboard.quiet) bad.push('$24 bit 0 was cleared by a typed NEW');
  resetMachine(m);
  if (m.keyboard.quiet) bad.push('Reset did not clear $24 bit 0 (the test would prove nothing)');
  F.boot();
  if (!m.keyboard.quiet) bad.push('$24 bit 0 is clear after Reset and a new cold start');
  if (present() !== 0xFF) bad.push(`NK_PRESENT is ${present()} after the second cold start`);
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : '$24 bit 0 = 1 after boot, still 1 after NEW, cleared by Reset (control), 1 again after the next cold start' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-quiet');
