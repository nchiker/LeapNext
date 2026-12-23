// P12.4 t2:p124-time (docs/parts/P12.4.md 2, 4.5, 8): frames per length and tempo; three voices stay together over a minute; 1x and 8x alike; CBEEP delays by its own time; a voice with many setting characters stays with a plain one; the interrupt time. Expected values come from the note's tables and formulas.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, notes, onTime } from '../lib/p124.mjs';

export default async function run(ctx) {
  const bad = [], facts = [], s = kit(ctx), m = s.m;
  const play = (lines) => { s.log.length = 0; const r = s.exec(lines); if (r.ve !== 0 || r.ce !== 0) bad.push(`${lines[0]}: error ${r.ce}/${r.ve}`); };
  const cum = (lens) => lens.reduce((a, u) => [...a, a[a.length - 1] + u], [0]);
  // lengths 1 3 5 7 9 = 6 12 24 48 96 units; a unit is 150/T frames
  for (const T of [60, 120, 240]) {
    play([`PLAY "T${T} 1c3c5c7c9cc"`, 'PAUSE 600']);
    const ev = notes(s.log, 0), units = cum([6, 12, 24, 48, 96]);
    if (!onTime(ev, units, T) || ev.length !== 6) bad.push(`T${T}: starts ${ev.map((e) => e.f - ev[0].f)}, wanted units ${units} x ${150 / T}`);
  }
  // a T in the first string with no note or rest after it still counts for the others (P12.4 code review H1); the third voice too
  for (const [line, v, want] of [['PLAY "T240", "cccc"', 1, [15, 15, 15]], ['PLAY "cT240", "cccccc"', 1, [30, 15, 15, 15, 15]], ['PLAY "T240&", "cccc"', 1, [15, 15, 15]], ['PLAY "T60", "", "cccc"', 2, [60, 60, 60]]]) {
    play([line, 'PAUSE 300']);
    const f = notes(s.log, v).map((e) => e.f), d = f.slice(1).map((x, k) => x - f[k]);
    if (d.length !== want.length || d.some((x, k) => Math.abs(x - want[k]) > 1)) bad.push(`${line}: gaps ${d}, wanted ${want}`);
  }
  // three voices with equal bars stay together for a minute
  play(['PLAY "c))", "1cccc))", "3cc))"', 'PAUSE 3700']);
  const [a, b, c] = [0, 1, 2].map((v) => notes(s.log, v).map((e) => e.f));
  const n = Math.min(a.length, b.length >> 2, c.length >> 1);
  if (n < 120) bad.push(`a minute: only ${n} beats`);
  const off = Array.from({ length: n }, (_, k) => k).filter((k) => a[k] !== b[4 * k] || a[k] !== c[2 * k]);
  if (off.length) bad.push(`three voices: beat ${off[0]} at ${a[off[0]]} ${b[4 * off[0]]} ${c[2 * off[0]]}`);
  if (Math.abs(a[119] - a[0] - (119 * 24 * 150) / 120) > 1) bad.push(`a minute: beat 119 at ${a[119] - a[0]} frames`);
  // 1x and 8x: the same frames
  const at = (speed) => { play([`SPEED ${speed}`, 'PLAY "T137 1c3d5e1f3g5a7b1c"', 'PAUSE 300', 'SPEED 1']); const f = notes(s.log, 0).map((e) => e.f); return f.map((x) => x - f[0]); };
  const one = at(1), eight = at(8);
  if (one.length !== 8 || JSON.stringify(one) !== JSON.stringify(eight)) bad.push(`1x ${one} against 8x ${eight}`);
  // CBEEP holds interrupts off: the note sounding then lasts that much longer (timed in machine ticks; a plain interval is 30 frames = 0.4991 s)
  play(['PLAY "cccccccc"', 'PAUSE 40', 'CBEEP 1000, 0, 0', 'PAUSE 250']);
  {
    const ev = notes(s.log, 0), d = ev.slice(1).map((e, k) => e.t - ev[k].t), plain = [...d].sort((x, y) => x - y)[d.length >> 1], sec = (plain * 60.11) / 30;
    const long = d.filter((x) => x > plain * 1.5).map((x) => (x - plain) / sec);
    if (ev.length !== 8 || long.length !== 1 || Math.abs(long[0] - 1) > 0.06) bad.push(`CBEEP: ${ev.length} notes, extra seconds ${long.map((x) => x.toFixed(2))}`);
  }
  // a voice of 40 setting characters before each note starts in the same frames as a plain one (PLAY reads the string; the tick reads events)
  play([`a$ = "" : FOR i = 1 TO 6 : a$ = a$ + "${'N'.repeat(40)}c" : NEXT i`, 'PLAY "cccccc", a$', 'PAUSE 250']);
  {
    const p = notes(s.log, 0), q = notes(s.log, 1), d = q.map((e, k) => e.f - p[k]?.f);
    if (q.length !== 6 || d.some((x) => x !== 0)) bad.push(`settings voice: late by ${d}`);
  }
  // the interrupt's time, key scan included (note 4.5), at the INPUT's key wait. Limits 4,000 T (three plain note starts) and 6,000 T (the worst legal tunes), 1x.
  const cost = (lines, n) => { s.prog([...lines, 'INPUT x', 'PLAY ""']); s.go(); const max = s.isrCost(n); s.key(13); s.end(); return max; };
  const c40 = `"1${'c'.repeat(40)}"`;
  const idle = cost(['PLAY ""'], 60);
  const plain = cost([`PLAY ${c40}, ${c40}, ${c40}`], 100);
  // the reviewer's worst case: three short looping voices, so every loop frame reads the loop, the settings and a note for each
  const loops = cost(['PLAY "T130 1V10 c))", "1V10 c))", "1V10 c))"'], 100);
  const settings = cost(['a$ = "" : FOR i = 1 TO 62 : a$ = a$ + "V15 " : NEXT i : a$ = a$ + "1c))"', 'b$ = "" : FOR i = 1 TO 250 : b$ = b$ + "N" : NEXT i : b$ = b$ + "1c))"', 'PLAY a$, b$, a$'], 100);
  // the interrupt's machine stack (note 4.4; review L3): a tune that ends inside the measured frames is the deepest
  cost(['PLAY "1c", "3e", "5g"'], 150);
  const stack = s.isr.stack;
  if (stack !== 24) bad.push(`interrupt stack with a tune: ${stack} B, pinned 24`);
  facts.push(`interrupt stack ${stack} B`);
  facts.push(`interrupt T: idle ${idle}, three note starts ${plain}, three looping voices ${loops}, long settings ${settings}`);
  if (plain > 4000) bad.push(`three note starts: ${plain} T`);
  if (loops > 6000 || settings > 6000) bad.push(`worst: ${loops}, ${settings} T`);
  return { pass: bad.length === 0, detail: (bad.length ? bad.slice(0, 4).join(' | ') + '; ' : 'lengths at T60/120/240, a minute of three voices, 1x = 8x, CBEEP, a voice of settings; ') + facts.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-time');
