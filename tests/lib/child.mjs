// P0.3: runs ONE unit in this (fresh) process and sends the result to the parent over IPC. Never writes state
// (it does write the content-addressed image cache, out/tests/images/<sha>.bin, atomically: a recorded deviation).
// argv: <unit file relative to LeapNext> <case id or ''> <unit id>
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import { relative } from 'node:path';
import { abs, LN } from './inputs.mjs';
import { importAllowed } from './allow.mjs';

const [, , unitFile, caseId, unitId] = process.argv;

// Every module loaded from inside LeapNext is an input of the unit [P0.3 code review F3c]: a resolve hook sees each import, so a unit that
// reaches a tools/*.mjs file (or any helper) has its bytes hashed, transitively. tests/lib/, tools/machine.mjs and package.json are the
// harness, vendor/ is the pin, and the unit file has its own hash.
//
// The same hook applies the unit import allowlist (tests/lib/allow.mjs) to every import whose importer is the unit file itself, so the lint's
// text reading cannot be fooled by a string that looks like a comment, a computed specifier or a bare builtin [final fix pass N1c, N4].
// The hook is registered before ctx.mjs and the harness load, and only judges imports whose parentURL is the unit file.
const loaded = new Set();
const unitURL = pathToFileURL(abs(unitFile)).href;
const exempt = JSON.parse(process.env.LN_UNIT_EXEMPT || '[]');
registerHooks({
  resolve(specifier, context, nextResolve) {
    const r = nextResolve(specifier, context);
    if (context.parentURL === unitURL && !importAllowed(specifier, r.url, exempt, LN, fileURLToPath)) {
      throw new Error(`import "${specifier}" is not allowed in a unit (tests/lib/allow.mjs)`);
    }
    if (r.url.startsWith('file:')) loaded.add(fileURLToPath(r.url));
    return r;
  },
});

const { makeCtx, storeImages, ctxProblems } = await import('./ctx.mjs');
const { pack } = await import('./footprint.mjs');

const { ctx, rec, logLines } = makeCtx(unitId);
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => logLines.push(a.join(' '));

// A unit must not reach the built-in modules by another road: the harness above holds what it needs (fs, child_process) already.
for (const k of ['getBuiltinModule', 'binding', 'dlopen']) delete process[k];

const t0 = performance.now();
let result;
try {
  const mod = await import(pathToFileURL(abs(unitFile)).href);
  result = caseId ? await mod.run(ctx, caseId) : await mod.default(ctx);
  if (!result || typeof result.pass !== 'boolean') result = { pass: false, detail: 'the unit did not return {pass, detail}' };
} catch (e) {
  result = { pass: false, detail: 'exception: ' + String((e && e.message) || e).split('\n')[0], stack: String((e && e.stack) || e) };
  logLines.push(result.stack);
}
const problems = ctxProblems(rec);
if (problems.length) result = { pass: false, detail: (result.pass ? '' : result.detail + ' | ') + problems.join('; ') };
const ms = Math.round(performance.now() - t0);

// Modules loaded from inside LeapNext, other than the harness, the pinned core and the unit file itself, become whole-file inputs. A module
// from OUTSIDE LeapNext cannot be tracked as an input, so it fails the unit [final fix pass N5].
const outside = [];
for (const p of loaded) {
  const r = relative(LN, p);
  if (r.startsWith('..')) { outside.push(p); continue; }
  if (r.startsWith('vendor/') || r.startsWith('tests/lib/') || r.startsWith('node_modules/') || r === 'tools/machine.mjs' || r === 'package.json' || r === unitFile) continue;
  rec.note({ kind: 'file', path: r, mod: true });
}

if (outside.length) result = { pass: false, detail: (result.pass ? '' : result.detail + ' | ') + `module(s) loaded from outside LeapNext (not a tracked input): ${outside.join(', ')}` };

storeImages(rec);
const last = [];
for (let i = 8; i >= 1; i--) last.push(rec.ring[(rec.ringPos - i) & 63]);
const msg = {
  pass: result.pass, detail: String(result.detail ?? ''), ms, log: logLines.join('\n'),
  images: Object.fromEntries([...rec.images].map(([k, v]) => [k, { role: v.role, sha: v.sha, length: v.length, src: v.src, ...(v.from ? { from: v.from } : {}) }])),
  footprint: Object.fromEntries([...rec.fp].map(([k, a]) => [k, pack(a)])),
  flags: [...rec.flags], inputs: rec.inputs,
  lastM1: rec.ringPos > 0 ? last.slice(Math.max(0, 8 - rec.ringPos)) : [],
};
process.send(msg, () => process.exit(0));
