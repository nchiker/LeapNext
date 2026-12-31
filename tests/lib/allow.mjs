// P0.3 (final fix pass N1): what a UNIT FILE may import. One list, used twice: the lint reads the unit's text (units.mjs) and the child
// process checks every import the unit file makes while it runs (child.mjs, a resolve hook), so a text trick that fools the lint is stopped
// at run time. A unit gets every input through `ctx`; it may import only these NAMED harness modules (never tests/lib/{inputs,units,child,
// footprint,selftest,ctx}.mjs, whose functions read files or make a ctx that records nothing).
import { relative } from 'node:path';

export const ALLOWED_BARE = new Set(['node:crypto', 'node:url', 'node:path', 'crypto', 'url', 'path']);
// LeapNext-relative paths. tools/machine.mjs: the machine and its helpers. tests/lib/t3.mjs: P0.4's T3 procedure. tests/lib/standalone.mjs:
// `standalone`, the "run this unit alone" entry (it is the only thing a unit takes from ctx.mjs, so it lives in its own file).
export const HARNESS_UNIT_MODULES = new Set(['tools/machine.mjs', 'tests/lib/t3.mjs', 'tests/lib/standalone.mjs', 'tests/lib/manual-ex.mjs', 'tests/lib/p34-cases.mjs', 'tests/lib/p35-cases.mjs', 'tests/lib/p42-cases.mjs', 'tests/lib/fence.mjs', 'tests/lib/p53.mjs', 'tests/lib/p55.mjs', 'tools/srcstore.mjs', 'tests/lib/p61.mjs', 'tests/lib/p62.mjs', 'tests/lib/p62b.mjs', 'tests/lib/p71.mjs', 'tests/lib/p81.mjs', 'tests/lib/p91.mjs', 'tests/lib/p92.mjs', 'tests/lib/p101.mjs', 'tests/lib/p123.mjs', 'tests/lib/p124.mjs', 'tests/lib/p127.mjs', 'tests/lib/p128.mjs', 'tests/lib/p13d.mjs', 'tests/lib/p66.mjs', 'tools/app-file.mjs', 'tests/lib/app.mjs', 'tests/lib/menu.mjs']);   // p123.mjs: P12.3, the WHEN ERROR kit   // P6.2: the table test kit (labels, claim data, rig3, log walker), as p61.mjs for P6.1;   // P6.1: the source-block test aid (writes added RAM as the ROM does) and the line-store rig   // p55.mjs: P5.5, the bank-1 call kit and the model's sample sets; fence.mjs: P4.4, t2:p44-fence asks the phase fence directly

// A path relative to LeapNext that a unit may import (a named harness module).
export const harnessModuleOk = (r) => HARNESS_UNIT_MODULES.has(r);

// The decision for one import of a unit, at run time. specifier: as written; url: what it resolved to; exempt: the unit's LINT_EXEMPT list.
export function importAllowed(specifier, url, exempt, LN, fileURLToPath) {
  if (exempt.includes(specifier)) return true;
  if (url.startsWith('node:')) return ALLOWED_BARE.has(url) || ALLOWED_BARE.has(specifier);
  if (url.startsWith('file:')) return harnessModuleOk(relative(LN, fileURLToPath(url)));
  return false;
}
