// P0.3: the `ctx` a unit receives. Every input a unit uses comes through here and is recorded (the skip rule's inputs).
import { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { fullMachine, plainMachine } from '../../tools/machine.mjs';
import { createRecorder, addImage, installHooks, hookProblems, invariantProblems, releaseMachine } from './footprint.mjs';
import { abs, rel, sha256, testsRoot, imageSet, symPath, readSym, inputNow, caseRecord, baselineRecord, expectedEntries, caseIdList, canon } from './inputs.mjs';

// P1.1: HOME read from this file is LeapNext's; on a machine with added RAM it turns the end-of-unit invariant and the shim's copy-loop rule on by itself.
export const BUILD_HOME = 'out/build/leapnext-0.rom';
export const APP_HOME = 'out/app/build/leapnext-0.rom';   // the app set (docs/parts/APP.md): the same invariants, its own symbols
const tag = (bytes, src) => { Object.defineProperty(bytes, 'src', { value: src }); return bytes; };

// list: true for the discovery of a list module's cases(ctx): the ids it asks for are then the unit list itself, not an input of a unit.
export function makeCtx(unitId, { list = false } = {}) {
  const rec = createRecorder();
  const logLines = [];
  rec.logLines = logLines;
  const note = (spec) => {
    spec.sig = inputNow(spec);
    if (spec.sig === null) throw new Error(`input ${spec.kind} cannot be evaluated: ${JSON.stringify(spec)}`);
    const same = (s) => JSON.stringify({ ...s, sig: 0 }) === JSON.stringify({ ...spec, sig: 0 });
    if (!rec.inputs.some(same)) rec.inputs.push(spec);
  };
  rec.note = note;
  const load = (set) => {
    const out = { files: [] };
    note({ kind: 'imageset', set });   // the role -> path map is an input: a dir: set that gains or loses a role reruns the unit [F8]
    for (const [role, p] of Object.entries(imageSet(set))) { out[role] = tag(new Uint8Array(readFileSync(abs(p))), rel(p)); out.files.push(rel(p)); }
    return out;
  };
  const ctx = {
    unit: unitId,
    // kind: 'full' (SCLD 2, added RAM, command ROM `banks`) or 'plain' (the oracle machine).
    // opts: images: <set> (the machine loads the set's bytes itself, so the unit never holds them and only the footprint is recorded);
    //       or home/ex/banks (bytes from ctx.images or ctx.file); memory, speed; copyLoop {start, end}; forceCopyBank (self-test only).
    //       P1.1: when HOME comes from out/build/leapnext-0.rom (by `images: 'build'` or by bytes read with ctx.file) and the machine has added RAM, the
    //       shim's copy loop (SHIM_COPY_START/END from build-home) and the end-of-unit invariant are on by themselves. The only way out is
    //       `invariant: { off: '<reason>' }`, which is logged (a machine without added RAM needs none).
    machine(kind, opts = {}) {
      const { images: set, copyLoop = null, forceCopyBank = false, invariant: invOpt, fence: fenceOpt, home: h, ex: e, banks: b, files, ...rest } = opts;
      const off = invOpt === undefined || invOpt === true ? null : (typeof invOpt?.off === 'string' && invOpt.off.trim() ? invOpt.off.trim() : undefined);
      if (off === undefined) throw new Error('ctx.machine: invariant is only ever given as { off: "<reason>" }');
      if (off !== null) logLines.push(`invariant: off (${off})`);
      // P4.4: the phase fence is on by itself; the only way out is `fence: { off: '<reason>' }`, logged (a control that breaks the bank switch on purpose).
      const unfenced = fenceOpt === undefined ? null : (typeof fenceOpt?.off === 'string' && fenceOpt.off.trim() ? fenceOpt.off.trim() : undefined);
      if (unfenced === undefined) throw new Error('ctx.machine: fence is only ever given as { off: "<reason>" }');
      if (unfenced !== null) logLines.push(`fence: off (${unfenced})`);
      const got = set !== undefined ? load(set) : {};
      const home = h ?? got.home, ex = e ?? got.ex, banks = b ?? got.banks;
      const m = kind === 'full' ? fullMachine({ home, ex, banks, ...rest })
        : kind === 'plain' ? plainMachine({ home, ex })
          : (() => { throw new Error(`unknown machine kind "${kind}"`); })();
      const imgs = {};
      for (const [role, bytes] of [['home', home], ['ex', ex], ['banks', banks]]) if (bytes) imgs[role] = { key: addImage(rec, role, bytes), bytes };
      const app = home?.src === APP_HOME, hs = app ? 'app-home' : 'build-home', bs = app ? 'app-bank3' : 'build-bank3';
      const armed = (home?.src === BUILD_HOME || app) && (m.added?.memory?.bankCount ?? 0) > 0;
      const loop = copyLoop ?? (armed ? { start: ctx.sym(hs, 'SHIM_COPY_START'), end: ctx.sym(hs, 'SHIM_COPY_END') } : null);
      // P2.3 (P2.2 code review L5, P2.3 code review M1): the gate's two RAM cells join the invariant when the build has them.
      const gate = armed && off === null && readSym(hs, 'GATE_JP') !== null && readSym(hs, 'GATE_SHOWN') !== null
        ? { jp: ctx.sym(hs, 'GATE_JP'), shown: ctx.sym(hs, 'GATE_SHOWN') } : null;
      // P4.3 (plan review L5): the three window shadows join the invariant once WIN_BOOT has run (WIN_FIT != 0): each must equal the slot register (or $FE, unknown, only if the unit ended inside a mapper: never).
      const win = armed && off === null && readSym(hs, 'WIN_SH') !== null && readSym(hs, 'WIN_FIT') !== null
        ? { sh: ctx.sym(hs, 'WIN_SH'), fit: ctx.sym(hs, 'WIN_FIT') } : null;
      // P6.2: SYM_FIND is a compile-space reader (flag true): slot 2 may show the pool bank or a held compile bank. P5.2: the pool readers (footprint.mjs, the pool-shown invariant), when the build has arrays in the data space.
      const readers = [['V2_ERR_CURSOR', hs, null], ['SYM_FIND', bs, 3, true], ['B3_E_CHUNK_REFILL', bs, 3], ['B3_E_ERRLINE', bs, 3]];
      const pool = armed && off === null && readSym(hs, 'ARR_RESET') !== null
        ? { fit: ctx.sym(hs, 'WIN_FIT'), lo: ctx.sym(hs, 'WIN_POOL_LO'), hi: ctx.sym(hs, 'WIN_POOL_HI'), at: readers.map(([n, set, cmd, cs]) => [n, ctx.sym(set, n), cmd, cs === true]), map: ctx.sym(hs, 'RAM_MAP'), csn: ctx.sym(hs, 'MGR_CSP_N'), csb: ctx.sym(hs, 'MGR_CSP_BASE') } : null;
      installHooks(rec, m, imgs, { copyLoop: loop, forceCopyBank, invariant: armed && off === null, gate, win, pool, fence: unfenced === null, appBank: app ? 7 : null });
      return m;
    },
    // Ends the unit's use of a machine: its end-of-unit checks run now and it is freed. For a unit that builds hundreds of machines.
    release(m) { releaseMachine(rec, m); },
    // A patched copy of an image the unit read with ctx.file (a mutant ROM for a control). The image is marked as derived from that file, which is
    // already a WHOLE-file input, and the patch is the unit's own code (the unit file, its symbols): without the mark the runner cannot compare the
    // image and reruns the unit on every run.
    derived(bytes) {
      if (!bytes.src || !rec.inputs.some((s) => s.kind === 'file' && s.path === bytes.src)) throw new Error('ctx.derived: the source must be bytes read with ctx.file');
      const copy = Uint8Array.from(bytes);
      Object.defineProperty(copy, 'from', { value: bytes.src });
      return copy;
    },
    // set: build | leap | stock | commands | dir:<path>. Returns { home?, ex?, banks?, files }. The bytes are in the unit's hands, so
    // every file is recorded WHOLE (nm) [P0.3 code review F2]: only ctx.machine(kind, { images: set }) gives a footprint-only record.
    images(set) {
      const out = load(set);
      rec.imagesLoaded = true;
      for (const p of out.files) note({ kind: 'file', path: p, nm: true });
      return out;
    },
    // file: 'home' | 'exrom' | 'build-home' | 'build-exrom' | 'file:<path>'
    sym(file, name) {
      const value = readSym(file, name);
      if (value === null) throw new Error(`symbol ${name} not found in ${symPath(file)}`);
      note({ kind: 'sym', file, name });
      return value;
    },
    // The whole symbol table(s), as a Map (for typeKeys and the like): each file is recorded whole. Units may not import syms/leapSyms.
    syms(...files) {
      const out = new Map();
      for (const f of files) {
        const p = symPath(f);
        if (!existsSync(abs(p))) throw new Error(`symbol file ${p} is missing`);
        note({ kind: 'file', path: p, nm: true });
        for (const line of readFileSync(abs(p), 'utf8').split('\n')) {
          const t = line.trim().split(/\s+/);
          if (t.length >= 3 && t[1] === 'EQU') { const n = t[0].replace(/:+$/, ''); if (!out.has(n)) out.set(n, parseInt(t[2], 16)); }
        }
      }
      return out;
    },
    file(path) {
      const p = rel(path), bytes = new Uint8Array(readFileSync(abs(p)));
      note({ kind: 'file', path: p });
      return tag(bytes, p);
    },
    case(set, id) { const r = caseRecord(set, id); note({ kind: 'case', set, id }); return r; },
    baseline(tier, key) { const r = baselineRecord(tier, key); note({ kind: 'baseline', tier, key }); return r; },
    expected(unit = unitId) { const e = expectedEntries(unit); note({ kind: 'expected', unit }); return e; },
    // For a unit that builds no machine through ctx: declare every file it depends on. Entries are paths or images() results.
    noMachine(files) {
      rec.declared = true;
      for (const f of files) for (const p of (typeof f === 'string' ? [f] : f.files)) note({ kind: 'file', path: rel(p), nm: true });
    },
    // The case ids of a set, from the baseline's cases.json. Called from a unit's run(), the id LIST is an input (a case added or removed
    // reruns the unit) [final fix pass N6]; called from cases(ctx) at discovery it is not (it only makes the unit list).
    caseIds(set) {
      const ids = caseIdList(set);
      if (!list) note({ kind: 'caseids', set: set ?? null });
      return ids;
    },
    log(line) { logLines.push(String(line)); },
  };
  return { ctx, rec, logLines };
}

// What is wrong with the way a unit used ctx, at the end of its run (the footprint's own hook problems included).
export function ctxProblems(rec) {
  const out = [...rec.errors, ...hookProblems(rec), ...invariantProblems(rec)];
  if (rec.imagesLoaded && rec.made === 0 && !rec.declared) {
    out.push('the unit loaded images with ctx.images but built no machine through ctx.machine and declared nothing with ctx.noMachine');
  }
  return out;
}

// Image bytes are kept by hash, so that a later run can tell which byte changed.
export function storeImages(rec) {
  const dir = abs(join(testsRoot(), 'images'));
  mkdirSync(dir, { recursive: true });
  for (const img of rec.images.values()) {
    const p = join(dir, img.sha + '.bin');
    if (existsSync(p)) continue;
    const tmp = `${p}.${process.pid}.tmp`;
    writeFileSync(tmp, img.bytes);
    renameSync(tmp, p);
  }
}
export { sha256, canon };
