// P4.7b t2:p47b-typeahead (docs/parts/P4.7b.md 3): keys typed during a full redraw are not lost. The review's probe (qwert ENTER three times, keys held 4 frames, 4 apart) on 20 lines of 60 characters, 40 lines of 127 and 1,000 short
// lines; the longest gap between two key polls (and from ENTER to the first) at most 6 frames; three DELETE taps during a redraw all apply; a held UP or ENTER through a scrolled view does not run on.
// Controls: with the poll patched out letters are lost; with the repeat test patched out the held UP and the held ENTER run on.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, runUntil, runInterrupts, runFrames, pressKeys, nativeKey, peek, poke, w16, ticks, watchFetches, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const KEY = { q: [2, 0], w: [2, 1], e: [2, 2], r: [2, 3], t: [2, 4], a: [1, 0], b: [7, 4], '\n': [6, 0] };
const LIMIT = 6;
export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], S = (n) => SY.get(n), IOK = S('IO_READ_KEY');
  const POLL = ctx.sym('file:out/build/banks/4/bank.sym', 'B4_KEYPOLL');
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const images = ctx.images('build');
  const patched = (at, bytes) => { const b = Uint8Array.from(images.banks); b.set(bytes, 4 * 8192 + at - 0x2000); return b; };
  const session = (lines, banks) => {
    const m = banks ? ctx.machine('full', { home: images.home, ex: images.ex, banks }) : ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
    F.setProgram(lines); poke(m, S('CUR_EDIT_INDEX'), [lines.length & 255, lines.length >> 8]);
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); F.wait(); };
    // run until the editor waits with nothing left to read
    const idle = () => { for (let i = 0; i < 200; i++) { F.wait(); runFrames(m, 2); F.wait(); if (peek(m, S('KBD_KEYHIT'))[0] === 0 && peek(m, S('KQ_R'))[0] === peek(m, S('KQ_W'))[0]) return; } throw new Error('the editor never went idle'); };
    const tap = (press, hold = 4, gap = 4) => { press(true); runInterrupts(m, hold); press(false); runInterrupts(m, gap); };
    const letters = (text) => { for (const c of text) tap((d) => pressKeys(m, [KEY[c]], d)); };
    const stored = () => { const out = [], p = Buffer.from(F.prog()); for (let i = 0; i < p.length;) { const n = p[i] | (p[i + 1] << 8); out.push(p.subarray(i + 2, i + 1 + n).toString('latin1')); i += 2 + n; } return out; };
    const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 128)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    return { m, F, keys, idle, tap, letters, stored, buf };
  };
  const P = {
    '20 x 60': Array.from({ length: 20 }, (_, i) => `v${i} = 1 : ${'x'.repeat(60)}`.slice(0, 60)),
    '40 x 127': Array.from({ length: 40 }, (_, i) => `v${i} = 1 : ${'x'.repeat(127)}`.slice(0, 127)),
    '1,000 short': Array.from({ length: 1000 }, (_, i) => `a=${i}`),
  };
  // 1. the probe
  const probe = (e, n) => { e.letters('qwert\nqwert\nqwert\n'); e.idle(); return e.stored().slice(n).join('|'); };
  for (const [name, lines] of Object.entries(P)) {
    want(`${name}: three typed lines`, probe(session(lines), lines.length), 'qwert|qwert|qwert');
  }
  // control: no poll
  {
    const n = P['40 x 127'].length, got = probe(session(P['40 x 127'], patched(POLL, [0xC9])), n);
    if (got === 'qwert|qwert|qwert') bad.push('control: with the poll patched out no key was lost on 40 x 127: the probe proves nothing');
    else notes.push(`control without the poll: ${JSON.stringify(got)}`);
  }
  // 2. the gap between polls
  const worst = {};
  for (const [name, lines] of Object.entries(P)) {
    const e = session(lines), m = e.m;
    let at = [];
    watchFetches(m, [POLL], () => { if (doorCounts(m).command === 4) at.push(ticks(m)); });
    runFrames(m, 1); const t0 = ticks(m); runFrames(m, 8); const frame = (ticks(m) - t0) / 8;
    e.F.wait();
    const gap = (what, code) => {
      at = [];
      typeKeys(m, SY, [code], { maxInstr: 300_000_000 }); const from = ticks(m); at = at.filter((x) => x >= from);
      e.F.wait();
      const pts = [from, ...at, ticks(m)];
      let g = 0; for (let i = 1; i < pts.length; i++) g = Math.max(g, pts[i] - pts[i - 1]);
      const f = Math.round(g / frame * 10) / 10;
      if (!(worst[what] >= f)) worst[what] = f;
      if (g > LIMIT * frame) bad.push(`${name}, ${what}: ${f} frames without a key poll (limit ${LIMIT})`);
    };
    e.keys([0x71]); gap('ENTER appending', 13);
    gap('UP', S('KEY_CURSOR_UP')); gap('UP', S('KEY_CURSOR_UP')); gap('UP', S('KEY_CURSOR_UP')); gap('DOWN', S('KEY_CURSOR_DOWN'));
    gap('page up', S('KEY_PAGE_UP')); gap('page up', S('KEY_PAGE_UP')); gap('ENTER inside', 13); gap('page down', S('KEY_PAGE_DOWN'));
  }
  // and while a key is held (UP through the scrolled view): the latch is read by a poll or by the waiting IO_READ_KEY; the same limit between two reads
  for (const [name, lines] of Object.entries(P)) {
    const e = session(lines), m = e.m;
    e.keys([0x71]); e.keys([13]);
    let last = null, g = 0, polls = 0;
    const read = () => { const t = ticks(m); if (last !== null && t - last > g) g = t - last; last = t; };
    runFrames(m, 1); const t0 = ticks(m); runFrames(m, 8); const frame = (ticks(m) - t0) / 8;
    e.F.wait();
    watchFetches(m, [POLL, IOK], () => { if (m.cpu.state.pc === IOK) read(); else if (doorCounts(m).command === 4) { polls++; read(); } });
    nativeKey(m, 2, true); runInterrupts(m, 150); nativeKey(m, 2, false);
    const f = Math.round(g / frame * 10) / 10;
    if (!(worst['held UP'] >= f)) worst['held UP'] = f;
    if (polls < 10 || g > LIMIT * frame) bad.push(`${name}, held UP: ${f} frames without a key read (limit ${LIMIT}; ${polls} polls)`);
    e.idle();
  }
  notes.push(`longest gap between polls, frames: ${Object.entries(worst).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  // 3. three DELETE taps during a redraw (the 64th character makes the line two rows: a full redraw)
  {
    const e = session(P['40 x 127']);
    e.keys([...Buffer.from('k'.repeat(63), 'latin1')]);
    e.tap((d) => pressKeys(e.m, [KEY.a], d), 4, 2);
    for (let i = 0; i < 3; i++) e.tap((d) => nativeKey(e.m, 10, d), 3, 2);
    e.tap((d) => pressKeys(e.m, [KEY.b], d), 4, 2);
    e.idle();
    want('three DELETE taps during a redraw', e.buf(), `${'k'.repeat(61)}b`);
  }
  // 4. a held UP through a scrolled view stops when the key is released
  const held = (banks) => {
    const e = session(P['40 x 127'], banks), m = e.m;
    e.keys([0x71]); e.keys([13]);   // draws the program
    const pos = () => w16(m, S('CUR_EDIT_INDEX')) * 2 + (w16(m, S('EDIT_BUF_OFFSET')) >= 64 ? 1 : 0);
    nativeKey(m, 2, true); runInterrupts(m, 200); nativeKey(m, 2, false);
    const atRelease = pos(); e.idle();
    return atRelease - pos();
  };
  const on = held(), ctl = held(patched(ctx.sym('file:out/build/banks/4/bank.sym', 'B4_KEYPOLL.put') - 2, [0x00, 0x00]));
  if (on > 3 || on < 0) bad.push(`a held UP ran on for ${on} moves after release, wanted at most 3`);
  if (ctl <= 3) bad.push(`control: with the repeat test patched out the held UP ran on only ${ctl} moves`);
  notes.push(`held UP: ${on} moves after release (${ctl} without the repeat test)`);
  // 5. a held ENTER (code review M1): each repeat stores a line, moves down and redraws; 60 lines of 127, from line 21
  const heldEnter = (banks) => {
    const e = session(Array.from({ length: 60 }, (_, i) => `v${i} = 1 : ${'x'.repeat(127)}`.slice(0, 127)), banks), m = e.m;
    poke(m, S('CUR_EDIT_INDEX'), [0, 0]); e.keys([S('KEY_PAGE_DOWN')]);
    const idx = () => w16(m, S('CUR_EDIT_INDEX')), before = e.stored().join('|'), from = idx();
    pressKeys(m, [KEY['\n']], true); runInterrupts(m, 250); pressKeys(m, [KEY['\n']], false);
    const atRelease = idx(); e.idle();
    want('held ENTER changes no line', e.stored().join('|'), before);
    if (atRelease <= from) bad.push(`held ENTER did not move (${from} to ${atRelease}): the test proves nothing`);
    if (idx() >= 60) bad.push('held ENTER reached the end of the program: the run-on cannot be measured');
    return idx() - atRelease;
  };
  const onEnter = heldEnter(), ctlEnter = heldEnter(patched(ctx.sym('file:out/build/banks/4/bank.sym', 'B4_KEYPOLL.put') - 2, [0x00, 0x00]));
  if (onEnter > 3 || onEnter < 0) bad.push(`a held ENTER ran on for ${onEnter} lines after release, wanted at most 3`);
  if (ctlEnter <= 3) bad.push(`control: with the repeat test patched out the held ENTER ran on only ${ctlEnter} lines`);
  notes.push(`held ENTER: ${onEnter} lines after release (${ctlEnter} without the repeat test)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') + ' | ' + notes.join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-typeahead');
