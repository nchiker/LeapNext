// P2.5 T2 t2:p25-break: BREAK (VM_HALTED set the way t2:p24-break does, between the driver's pieces) during FS_FILE over a slow x100 host: a SAVE (66, the old file intact, no new one, handle 3 closed, the NEXT SAVE succeeds), a LOAD of a program after its
// first stored line (66, the EMPTY program, FS_TOUCH 1, handle closed), a CODE LOAD (66, handle closed), a CODE SAVE (66, the old file intact), a VERIFY of a program and of CODE (66, nothing changed). A BREAK before the first read of a LOAD leaves the old
// program. [A stray key in the keyboard buffer after BREAK was not examined: the BREAK here is the flag, not the key.]
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, stockPoke, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SLOW = 1500 * 100 * 8;
export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], START = S('PROG_AREA_START'), PEND = S('PROG_END'), TOUCH = S('FS_TOUCH');
  const lines = Array.from({ length: 80 }, (_, i) => `REM ${String(i).padStart(3, '0')} ${'x'.repeat(88)}`);
  const text = Buffer.from(lines.map((l) => l + '\r').join('')), recs = [];
  for (const l of lines) { const t = Buffer.from(l, 'latin1'); recs.push((t.length + 1) & 255, (t.length + 1) >> 8, ...t, 13); }
  const mk = (opt = {}) => { const d = diskHost({ files: { 'OLD.BAS': new Uint8Array(50).fill(7), 'BIG.BAS': Uint8Array.from(text), 'OLD.TAP': new Uint8Array(50).fill(9) }, ...opt }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  const file = (K, m, word, t, o = {}) => { poke(m, K.NAME, [...Buffer.from(t, 'latin1'), 0]); return K.call(0x202E, { a: word, h: K.NAME >> 8, l: K.NAME & 255 }, o); };
  const setProg = (m, bytes) => { poke(m, START, bytes); poke(m, PEND, [(START + bytes.length) & 255, (START + bytes.length) >> 8]); };
  const pend = (m) => peek(m, PEND, 1)[0] | (peek(m, PEND + 1, 1)[0] << 8);
  const shut = (m, K, tag) => { if (K.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${tag}: handle 3 or FS_OWN left open`); };
  { const { d, m, K } = mk({ slow: SLOW }); setProg(m, recs);
    let r = file(K, m, 0, '"OLD"', { breakAfterFrames: 8 }); K.setHalt(0);
    if (!r.carry || r.a !== 66) bad.push(`SAVE: ${JSON.stringify({ c: r.carry, a: r.a, frames: r.frames })}`); const f = d.get('OLD.BAS'); if (!f || f.length !== 50) bad.push(`SAVE BREAK: OLD.BAS is ${f ? f.length : 'gone'} B`);
    shut(m, K, 'SAVE'); r = file(K, m, 0, '"NEW1"'); if (r.carry) bad.push(`the next SAVE: status ${r.a}`); else if (d.get('NEW1.BAS')?.length !== text.length) bad.push('the next SAVE wrote a wrong file'); shut(m, K, 'next SAVE');
    notes.push(`SAVE: 66 after ${8} frames, old file intact, handle closed, the next SAVE succeeds`);
    stockPoke(m, 36000, new Uint8Array(3000).fill(5)); r = file(K, m, 0, '"OLD" CODE 36000,3000', { breakAfterFrames: 3 }); K.setHalt(0);
    if (!r.carry || r.a !== 66) bad.push(`SAVE CODE: ${JSON.stringify({ c: r.carry, a: r.a })}`); if (d.get('OLD.TAP')?.length !== 50) bad.push('SAVE CODE BREAK: OLD.TAP changed'); shut(m, K, 'SAVE CODE'); notes.push('SAVE CODE: 66, old file intact'); }
  { const { m, K } = mk({ slow: SLOW }); setProg(m, recs.slice(0, 30)); poke(m, TOUCH, [0]);
    let r = file(K, m, 1, '"BIG"', { breakAfterFrames: 9 }); K.setHalt(0);
    if (!r.carry || r.a !== 66) bad.push(`LOAD: ${JSON.stringify({ c: r.carry, a: r.a, frames: r.frames })}`);
    if (pend(m) !== START) bad.push(`LOAD BREAK: the program is not empty (PROG_END $${pend(m).toString(16)})`); if (peek(m, TOUCH, 1)[0] !== 1) bad.push('LOAD BREAK: FS_TOUCH not set'); shut(m, K, 'LOAD');
    notes.push('LOAD: 66, the empty program, FS_TOUCH 1, handle closed'); }
  { const { m, K } = mk({ slow: SLOW }); setProg(m, recs.slice(0, 30)); K.setHalt(1);
    const r = file(K, m, 1, '"BIG"'); K.setHalt(0); if (!r.carry || r.a !== 66) bad.push(`LOAD with BREAK set before: ${JSON.stringify({ c: r.carry, a: r.a })}`);
    if (pend(m) !== START + recs.slice(0, 30).length) bad.push('a BREAK before the first read changed the program'); shut(m, K, 'LOAD before'); notes.push('BREAK before the first read leaves the old program'); }
  { const { d, m, K } = mk({ slow: SLOW, files: { 'C.TAP': new Uint8Array(0), 'BIG.BAS': Uint8Array.from(text) } });
    stockPoke(m, 36000, new Uint8Array(2500).fill(3)); let r = file(K, m, 0, '"C" CODE 36000,2500'); if (r.carry) bad.push(`set-up SAVE CODE: ${r.a}`);
    stockPoke(m, 36000, new Uint8Array(2500)); r = file(K, m, 1, '"C" CODE', { breakAfterFrames: 3 }); K.setHalt(0); if (!r.carry || r.a !== 66) bad.push(`LOAD CODE: ${JSON.stringify({ c: r.carry, a: r.a })}`); shut(m, K, 'LOAD CODE');
    r = file(K, m, 2, '"C" CODE', { breakAfterFrames: 3 }); K.setHalt(0); if (!r.carry || r.a !== 66) bad.push(`VERIFY CODE: ${JSON.stringify({ c: r.carry, a: r.a })}`); shut(m, K, 'VERIFY CODE');
    setProg(m, recs); r = file(K, m, 2, '"BIG"', { breakAfterFrames: 5 }); K.setHalt(0); if (!r.carry || r.a !== 66) bad.push(`VERIFY: ${JSON.stringify({ c: r.carry, a: r.a })}`); shut(m, K, 'VERIFY'); void d;
    notes.push('LOAD CODE, VERIFY CODE, VERIFY: 66, handle closed'); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-break');
