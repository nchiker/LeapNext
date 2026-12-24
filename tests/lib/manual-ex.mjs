// P3.2: the ONE procedure that runs a manual `keys` or `session` example (and the P3.2 editing and LIST cases of tools/p32-cases.json) on a machine: the recorder
// (tools/oracle-examples.mjs: Leap's release images on the plain machine) and every t2:p32-* unit (LeapNext's images on the full machine) both call it, so the two can never
// differ. It follows LP tools/qual/manual_run.py (run_keys, the `session` branch of _run_case) and qharness.call_routine; the screen decoders are tests/lib/t3.mjs's
// (`leapScreenBold` for keys, `leapScreen` for sessions, exactly as Leap's runner chooses them). It reads no files: the caller gives env = { newMachine(), sym(name), glyphs }.
// Key delivery: the key code is written to KBD_LASTK/KBD_KEYHIT at IO_READ_KEY (as Leap's runner does). `typedNative` (a LeapNext unit only) instead delivers arrows and DEL
// as REAL native key presses through the frame interrupt.
import { ROMS, editorText, chipWide, atHome, runUntil, poke, peek, w16, callRoutine, pressKeys, nativeKey, runFrames } from '../../tools/machine.mjs';
import { createHash } from 'node:crypto';
import { LEAP_FONT, LEAP_ORDER } from '../../vendor/hw-core/tests/lib.mjs';
import { boot, atEndWait, putStore, snapScreen, screenFields, leapScreen, leapScreenBold, rowsText, makeEnv, glyphPath, classify } from './t3.mjs';

export const SPECIAL_KEYS = { ENTER: 0x0D, LEFT: 0x01, DOWN: 0x02, UP: 0x03, RIGHT: 0x04, DEL: 0x08, INSLINE: 0x0B, DELLINE: 0x0F, BREAK: 0x10, ANY: 0x20 };
// The key spec of tools/p32-cases.json (the syntax of Leap's `keys` block, one string): plain characters, `\n` = ENTER, `{NAME}` a special key.
export function keySpec(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') { const j = text.indexOf('}', i); out.push(SPECIAL_KEYS[text.slice(i + 1, j)]); i = j; } else if (c === '\n') out.push(0x0D); else out.push(text.charCodeAt(i));
  }
  return out;
}
const st = (m) => m.cpu.state;

// qharness.call_routine: the routine returns into V2_COMMAND_LOOP.loop; run to its own final key wait, giving `keys` at the key waits met on the way.
// -> { status, msg: V2_MSG_ name or null, scr (the screen at the message, else at the end), ce, ve }
export function callLeap(m, env, routine, keys = [], maxi = 60_000_000) {
  const S = env.sym, iok = S('IO_READ_KEY'), msgAt = S('V2_SHOW_MESSAGE'), ret = S('V2_COMMAND_LOOP.loop');
  callRoutine(m, typeof routine === 'string' ? S(routine) : routine, { retTo: ret });
  let stops = new Set([iok, msgAt, ret]), msg = null, scr = null, status = 'OK';
  const queue = [...keys];
  for (;;) {
    const r = runUntil(m, stops, { maxInstr: maxi, home: true });
    if (r.status !== 'HIT') { status = 'HUNG'; break; }
    if (r.pc === msgAt && stops.has(msgAt)) {
      msg = true; scr = snapScreen(m);
      stops = new Set([iok, ret]); m.stepInstruction(); continue;
    }
    if (r.pc === ret) { status = 'OK'; break; }
    if (r.pc === iok) {
      if (atEndWait(m, S, ret)) { status = 'OK'; break; }                           // V2_COMPILE_RUN's final key wait after a clean run
      if (peek(m, S('KBD_KEYHIT'))[0] !== 0) { m.stepInstruction(); continue; }       // an interrupt taken at the stop: the key is still unread
      if (queue.length) { poke(m, S('KBD_LASTK'), [queue.shift()]); poke(m, S('KBD_KEYHIT'), [1]); m.stepInstruction(); continue; }
      status = 'WAIT'; break;
    }
    status = 'HUNG'; break;
  }
  return { status, msg, scr: scr ?? snapScreen(m), ce: peek(m, S('COMPILE_ERROR_CODE'))[0], ve: peek(m, S('VM_ERROR_CODE'))[0] };
}

// manual_tapes.call_routine_break: CAPS SHIFT + SPACE pressed in the keyboard matrix after `after` instructions (the real ISR scan sets the BREAK request).
export function callBreak(m, env, routine, after, maxi = 60_000_000) {
  const S = env.sym, iok = S('IO_READ_KEY'), msgAt = S('V2_SHOW_MESSAGE'), ret = S('V2_COMMAND_LOOP.loop'), stops = new Set([iok, msgAt, ret]), KEYS = [[0, 0], [7, 0]];
  callRoutine(m, S(routine), { retTo: ret });
  if (runUntil(m, stops, { maxInstr: after, home: true }).status === 'HIT') throw new Error('the program stopped by itself before BREAK was pressed');
  pressKeys(m, KEYS, true);
  runUntil(m, stops, { maxInstr: after, home: true });
  pressKeys(m, KEYS, false);
  for (let i = 0; i < 40 && !(stops.has(st(m).pc) && atHome(m, st(m).pc)); i++) runUntil(m, stops, { maxInstr: after, home: true });
  let msg = null, scr = null;
  if (st(m).pc === msgAt && atHome(m, st(m).pc)) { msg = true; scr = snapScreen(m); m.stepInstruction(); runUntil(m, new Set([iok, ret]), { maxInstr: maxi, home: true }); }
  return { status: 'OK', msg, scr: scr ?? snapScreen(m), ce: peek(m, S('COMPILE_ERROR_CODE'))[0], ve: peek(m, S('VM_ERROR_CODE'))[0] };
}

// The record of one screen: the three decoders' text and the fields a unit compares. rows = 24 rows; fields: attrs (rows 0-22), attrs23, pixels (sha of rows 0-22), pixels23.
const screenRecord = (env, scr, bold) => { const rows = bold ? leapScreenBold(env.glyphs, scr) : leapScreen(env.glyphs, scr); return { rows, ...screenFields(scr, null), ...(scr.purity === undefined ? {} : { purity: scr.purity }) }; };

// run_keys: from power-on (the boot's first key wait), each code at the key wait; every step must come back to IO_READ_KEY. Optional `store` lines are put in the program store first (the LIST cases).
// opts.native: (m, code, env) => true when it delivered the code itself (LeapNext units: a real native key press); false = inject it as Leap's runner does.
export function runKeys(env, ex, opts = {}) {
  const m = boot(env), S = env.sym, iok = S('IO_READ_KEY'), maxi = ex.maxi ?? 300_000_000;
  if (ex.store) putStore(m, env, ex.store);
  for (const k of ex.keycodes) {
    if (st(m).pc !== iok && runUntil(m, [iok], { maxInstr: maxi, home: true }).status !== 'HIT') throw new Error(`key ${k}: no key wait`);
    if (opts.native && opts.native(m, k, env)) continue;
    poke(m, S('KBD_LASTK'), [k]); poke(m, S('KBD_KEYHIT'), [1]);
    let n = 0;
    do { if (++n > maxi) throw new Error(`key ${k}: the key was not taken`); m.stepInstruction(); } while (st(m).pc === iok || peek(m, S('KBD_KEYHIT'))[0] !== 0);
    if (runUntil(m, [iok], { maxInstr: maxi, home: true }).status !== 'HIT') throw new Error(`key ${k}: machine did not return to a key wait (pc=${st(m).pc.toString(16)})`);
  }
  if (st(m).pc !== iok && runUntil(m, [iok], { maxInstr: maxi, home: true }).status !== 'HIT') throw new Error('no final key wait');
  const scr = snapScreen(m), rec = screenRecord(env, scr, true);
  return { kind: 'keys', text: rowsText(rec.rows), ...rec };
}

// The `session` branch of _run_case: each step is a command on the editor's last line (EDIT_LINE_BUF through V2_DISPATCH), RUN, or EDIT (V2_CLEAR_ARRAYS).
export function runSession(env, ex) {
  const m = boot(env), S = env.sym, keys = [...(ex.keys ?? [])], steps = [];
  putStore(m, env, ex.lines ?? []);
  for (const [cmd] of ex.steps) {
    let r;
    if (cmd === 'RUN' && ex.brk) r = callBreak(m, env, 'V2_RUN_STORED', ex.brk);
    else if (cmd === 'RUN') r = callLeap(m, env, 'V2_RUN_STORED', keys, ex.maxi);
    else if (cmd === 'EDIT') r = callLeap(m, env, 'V2_CLEAR_ARRAYS', [], ex.maxi);
    else { poke(m, S('EDIT_LINE_BUF'), [...Buffer.from(cmd, 'latin1'), 0]); r = callLeap(m, env, 'V2_DISPATCH', keys, ex.maxi); }
    const rec = screenRecord(env, r.scr, false), rows = rec.rows.slice(0, 23);
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    steps.push({ cmd, ce: r.ce, ve: r.ve, status: r.status, area: rows.join('\n'), ...rec });
  }
  return { kind: 'session', steps };
}
export const runExample = (env, ex, opts) => (ex.kind === 'session' ? runSession(env, ex) : runKeys(env, ex, opts));

// Leap's own comparison rules (manual_run.py:80-86, 141-169), for the recorder's cross-check of the oracle against the manual's text.
export const stepMatches = (actual, want) => { const wl = want.split('\n'); return wl[wl.length - 1] === '...' ? JSON.stringify(actual.split('\n').slice(0, wl.length - 1)) === JSON.stringify(wl.slice(0, -1)) : actual === want; };
export function screenMatches(text, want) {
  const lines = want.split('\n');
  if (!lines.includes('...')) return text === want;
  const pieces = []; let cur = [];
  for (const ln of lines) { if (ln === '...') { pieces.push(cur); cur = []; } else cur.push(ln); }
  pieces.push(cur);
  const rows = text.split('\n'); let pos = 0;
  for (let k = 0; k < pieces.length; k++) {
    const piece = pieces[k];
    if (k > 0) while (pos < rows.length && rows[pos] === '' && (!piece.length || rows[pos] !== piece[0])) pos++;
    if (JSON.stringify(rows.slice(pos, pos + piece.length)) !== JSON.stringify(piece)) return false;
    pos += piece.length;
  }
  return pos === rows.length;
}

// Real native presses for the arrows and DEL (t2:p32-ex-native): a key held for `frames` interrupts, then released, with the foreground in a spin loop so that the frame interrupt (not the
// injected latch) delivers the key; the foreground returns to IO_READ_KEY and takes it. -> true when it delivered the code.
const NATIVE_OF = { 0x01: 0, 0x04: 1, 0x03: 2, 0x02: 3, 0x08: 10 };
export function nativeDeliver(m, code, env, frames = 3) {
  const n = NATIVE_OF[code];
  if (n === undefined) return false;
  const S = env.sym, iok = S('IO_READ_KEY'), pc0 = st(m).pc;
  if (pc0 !== iok) throw new Error('nativeDeliver: not at a key wait');
  poke(m, S('KBD_KEYHIT'), [0]);
  nativeKey(m, n, true);
  runFrames(m, frames);                                                  // the foreground sits in IO_READ_KEY's poll; the interrupt latches the key and it takes it
  nativeKey(m, n, false);
  runFrames(m, 3);
  if (st(m).pc !== iok && runUntil(m, [iok], { maxInstr: 300_000_000, home: true }).status !== 'HIT') throw new Error('nativeDeliver: no key wait after the press');
  if (peek(m, S('KBD_KEYHIT'))[0] !== 0) throw new Error('nativeDeliver: the key was not taken');
  return true;
}

// ---- the units' side (LeapNext's images on the full machine) ----

// The env of a LeapNext unit: the build's symbols (exrom.sym first), Leap's glyph table (the oracle's own, named by out/baseline/meta.json), the machine from ctx.
export function lnEnv(ctx, opts = {}) {
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { try { return ctx.sym('build-home', n); } catch { try { return ctx.sym('build-bank3', n); } catch { return ctx.sym('build-bank4', n); } } } };
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  return makeEnv({ read: (p) => ctx.file(p), newMachine: opts.newMachine ?? (() => ctx.machine('full', { images: 'build' })), glyphFile, symbols: { sym, msgNames: new Map() } });
}
// Version 3.0.0: the oracle (Leap V2.1.2) shows its own version string. Where a record's row 23 is that string, LeapNext must show its own, with the oracle's
// attributes and this pixel hash (renew both at each release).
export const ownVersion = (r) => r.rows?.[23] === '2068 LEAP V2.1.2'
  ? { ...r, rows: r.rows.map((t, i) => (i === 23 ? '2068 LEAP V3.0.0' : t)), pixels23: '26faa43d901e2c40392daf376fad60f05b67c79016aac5ca19d9e705981d7af5' } : r;
// out/baseline/examples.json through ctx (a footprint input), and the checks that it is the locked file: its SHA-256 equals examples.lock.json's, and the case file is the one it was made from.
export function recordedExamples(ctx) {
  const bytes = ctx.file('out/baseline/examples.json'), lock = JSON.parse(Buffer.from(ctx.file('examples.lock.json')).toString('utf8'));
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== lock.sha256) throw new Error(`out/baseline/examples.json (${sha.slice(0, 12)}) is not the locked record (${lock.sha256.slice(0, 12)}): record it again with tools/oracle-examples.mjs --rebuild --reason`);
  const file = JSON.parse(Buffer.from(bytes).toString('utf8'));
  const caseSha = createHash('sha256').update(ctx.file('tools/p32-cases.json')).digest('hex');
  if (caseSha !== file.cases_sha256) throw new Error('tools/p32-cases.json changed after examples.json was recorded');
  for (const set of [file.examples, file.cases]) for (const [id, v] of Object.entries(set)) set[id] = v.kind === 'session' ? { ...v, steps: v.steps.map(ownVersion) } : ownVersion(v);
  return file;
}
export const exampleIds = () => ['guide.boot', 'guide.first.1', 'guide.first.2', 'guide.first.3', 'guide.first.5', 'guide.first.6', 'guide.fix.1', 'guide.fix.2', 'guide.fix.3', 'guide.sess.1', 'kw.list.1', 'kw.new.1', 'kw.run.1', 'kw.run.2',
  'con.break.2', 'con.err.1', 'con.sess.1', 'con.sess.2', 'con.sess.3', 'con.sess.4', 'con.sess.5', 'con.edit.5', 'con.edit.1', 'con.edit.2', 'con.edit.3', 'con.edit.4', 'app.imm.1'];

// The compared fields of a record (rows 0-23 text, attributes of rows 0-22 and of row 23, the pixel hashes of rows 0-22 and of row 23), flattened to { 'rows[3]': ..., attrs: ..., ... }.
// Session steps are prefixed s<i>. and also compare ce, ve and status. The chip-only `purity` is compared against 0 (as t3.mjs does).
export function flatten(rec) {
  const out = {}, put = (p, r) => { r.rows.forEach((t, i) => { out[`${p}rows[${i}]`] = t; }); for (const f of ['attrs', 'attrs23', 'pixels', 'pixels23']) out[p + f] = r[f]; };
  if (rec.kind === 'session') rec.steps.forEach((s, i) => { out[`s${i}.ce`] = s.ce; out[`s${i}.ve`] = s.ve; out[`s${i}.status`] = s.status; put(`s${i}.`, s); });
  else put('', rec);
  return out;
}
// -> { diffs: [{field, want, got}], excused: [{field, id}] }. A difference is excused only through `classify` (tests/lib/classes.mjs), the same function the expected-diffs generator uses;
// a field outside its reach (row 23's attrs23 and pixels23 among them) is never excused.
export function compareRecords(want, got, k) {
  const a = flatten(want), b = flatten(got), diffs = [], excused = [];
  for (const f of Object.keys(a)) {
    if (JSON.stringify(a[f]) === JSON.stringify(b[f])) continue;
    const m = /^s(\d+)\.(.*)$/.exec(f), base = m ? want.steps[Number(m[1])] : want, field = m ? m[2] : f;
    const id = classify(k, base, { field, want: a[f], got: b[f] });
    if (id) excused.push({ field: f, id }); else diffs.push({ field: f, want: a[f], got: b[f] });
  }
  if (got.kind === 'keys' && got.purity !== undefined && got.purity !== 0) diffs.push({ field: 'purity', want: 0, got: got.purity });
  return { diffs, excused };
}
export const describeDiffs = (diffs) => diffs.slice(0, 3).map((d) => `${d.field}: want ${JSON.stringify(d.want)?.slice(0, 80)} got ${JSON.stringify(d.got)?.slice(0, 80)}`).join('; ') + (diffs.length > 3 ? ` (+${diffs.length - 3} more)` : '');
// The text a class detector reads for an example: the typed lines or the program.
export const caseLines = (ex) => (ex.kind === 'session' ? [...(ex.lines ?? []), ...ex.steps.map((s) => s[0])] : [ex.keys ?? '', ...(ex.store ?? [])]);

// P4.7a: a case whose screen has a line of more than 32 characters cannot equal the 32-column oracle: the editor runs in 64 columns. Its expected screen is pinned here by hand-checked text in the
// unit: rows (all 24, 64 columns), the cursor cell ('row,col' or ''), every other cell of rows 0-22 ink 0 on paper 7, and row 23's text equal to the oracle's row 23.
// Pixels of rows 0-22: every cell's pattern is Leap's glyph of the pinned character, widened (row | row >> 1) in the spans `bold` ([row, column, length]: the keywords) and plain elsewhere.
export function wideUnit(ctx, set, id, { rows, cursor = '', bold = [], red = [] }) {
  // P4.7c: inks are pinned: keywords (bold) 1, strings (red) 2, everything else 0.
  const file = recordedExamples(ctx), want = file[set][id];
  if (!want) throw new Error(`${set}/${id} is not in examples.json`);
  const env = lnEnv(ctx), make = env.newMachine;
  let m; env.newMachine = () => (m = make());
  runExample(env, file.inputs[id]);
  const bad = [], got = editorText(m), w = chipWide(m), all = Array.from({ length: 24 }, (_, i) => rows[i] ?? '');
  all[23] = want.rows[23];
  // P4.7c: row 23 carries "COL n" at columns 53-60; the rest is the oracle's.
  const col = got[23].slice(53), has = /^COL \d+$/.test(col), line = /^LINE /.test(want.rows[23]);   // LIST leaves row 23 blank
  if (has) got[23] = got[23].slice(0, 53).trimEnd(); else if (line) bad.push(`row 23 has no column field: ${JSON.stringify(got[23])}`);
  got.forEach((t, i) => { if (t !== all[i]) bad.push(`rows[${i}]: want ${JSON.stringify(all[i])} got ${JSON.stringify(t)}`); });
  const at = [], glyph = (ch) => { const i = LEAP_ORDER.indexOf(ch); return Array.from(ROMS.leap.home.subarray(LEAP_FONT + i * 8, LEAP_FONT + (i + 1) * 8)); };
  for (let r = 0; r < 23; r++) for (let c = 0; c < 64; c++) {
    const x = w.cell(r, c), wide = bold.some(([br, bc, n]) => br === r && c >= bc && c < bc + n), px = glyph(all[r][c] ?? ' ').map((v) => (wide ? v | (v >> 1) : v));
    if (Array.from(x.bytes).join() !== px.join()) bad.push(`cell ${r},${c}: pattern ${Array.from(x.bytes).join()}, want the ${wide ? 'bold' : 'plain'} glyph ${px.join()}`);
    if (x.flags === 8 && x.ink === 7 && x.paper === 0) at.push(`${r},${c}`); else if (x.ink !== (wide ? 1 : red.some(([rr, rc, n]) => rr === r && c >= rc && c < rc + n) && (all[r][c] ?? ' ') !== ' ' ? 2 : 0) && !((all[r][c] ?? ' ') === ' ' && x.ink === 0) || x.paper !== 7 || x.flags !== 0) bad.push(`cell ${r},${c}: ink ${x.ink} paper ${x.paper} flags ${x.flags}`);
  }
  if (at.join(' ') !== cursor) bad.push(`cursor at "${at.join(' ')}", want "${cursor}"`);
  return bad.length ? { pass: false, detail: bad.slice(0, 3).join('; ') } : { pass: true, detail: `${id}: the 64-column screen as pinned, row 23 as the oracle's` };
}

// The body of every t2:p32-ex-*, p32-edit-* and p32-list-* unit: run the example on LeapNext and compare with the recorded oracle. `set` = 'examples' | 'cases'.
// `pinned` = the number of excused fields the unit may have (default 0): a different count fails (the excusals are pinned by count, as t2:p31-excused-count pins T3's).
// `expected` = single differences approved by the owner for this unit, outside any class: each names one field and both values, and must occur (else the unit fails).
export function exampleUnit(ctx, set, id, { pinned = 0, opts = {}, expected = [] } = {}) {
  const file = recordedExamples(ctx), want = file[set][id];
  if (!want) throw new Error(`${set}/${id} is not in examples.json`);
  const ex = file.inputs[id], env = lnEnv(ctx), got = runExample(env, ex, opts);
  const res = compareRecords(want, got, { lines: caseLines(ex) }), { excused } = res;
  const is = (e) => (d) => d.field === e.field && d.want === e.want && d.got === e.got;
  const diffs = res.diffs.filter((d) => !expected.some((e) => is(e)(d))), gone = expected.filter((e) => !res.diffs.some(is(e)));
  if (diffs.length) return { pass: false, detail: describeDiffs(diffs) };
  if (gone.length) return { pass: false, detail: `expected difference not seen: ${gone.map((e) => `${e.field} ${e.want} -> ${e.got}`).join(', ')}` };
  if (excused.length !== pinned) return { pass: false, detail: `${excused.length} excused field(s), pinned at ${pinned}: ${excused.slice(0, 3).map((e) => `${e.field} [${e.id}]`).join(', ')}` };
  return { pass: true, detail: `${id}: ${Object.keys(flatten(got)).length} fields equal the recorded oracle${excused.length ? `, ${excused.length} excused by class (pinned)` : ''}${expected.length ? `, except ${expected.map((e) => `${e.field} ${e.want} -> ${e.got} (${e.reason})`).join(', ')}` : ''}` };
}
