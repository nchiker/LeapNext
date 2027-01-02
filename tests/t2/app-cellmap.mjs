// t2:app-cellmap (docs/parts/APP.md 3 item 3): stopped at VM_RUN, every cell outside the kept ranges equals the file's (but the few written after the copy,
// named below), and every kept cell equals the running machine's before the copy. Junk is planted in kept cells so that "kept" shows.
import { appEnv, exportProg, loader, runApp, runUntil, poke, parseFile } from '../lib/app.mjs';

export default async function run(ctx) {
  const env = appEnv(ctx), S = env.S;
  const r = exportProg(ctx, env, ['DIM a(5)', 'a(1) = 7', 'x$ = "q"', 'PRINT a(1); x$']);
  const file = parseFile(r.file).cells;
  const k = loader(ctx, env, { files: { 'PROG.APP': r.file } });
  const m = k.m;
  if (runApp(m, [env.S7('COMMIT')]).status !== 'HIT') return { pass: false, detail: 'COMMIT not reached' };
  poke(m, S('RND_STATE'), [0x34, 0x12]); poke(m, S('NK_PRESENT'), [0]); poke(m, S('UNDO_REC') + 15, [0x5A]); poke(m, S('TXT_PALDIRTY'), [1]);
  const running = m.memory.ram.slice(0xE000, 0xF800);
  // the kept cells right after the copy (later steps write some of them: the gate, the mode write, the storage driver)
  if (runUntil(m, [S('WIN_RESHOW')], { maxInstr: 300_000_000, home: true }).status !== 'HIT') return { pass: false, detail: 'WIN_RESHOW not reached' };
  const copiedAt = m.memory.ram.slice(0xE000, 0xF800);
  if (runUntil(m, [S('VM_RUN')], { maxInstr: 300_000_000, home: true }).status !== 'HIT') return { pass: false, detail: 'VM_RUN not reached' };
  const now = m.memory.ram.slice(0xE000, 0xF800);
  const KEPT = [[S('IO_SCAN_TABLE'), 8], [S('FS_OWN'), S('FS_NETL') - S('FS_OWN') + 1], [S('RND_STATE'), 2], [S('KBD_LASTK'), S('KBD_REPEAT') - S('KBD_LASTK') + 1], [S('FRAMES'), 2],
    [S('GATE_SHOWN'), 5], [S('NK_NOW'), 7], [S('TXT_MODE'), S('TXT_PVEC') + 3 - S('TXT_MODE')], [S('UNDO_REC'), 16]];
  // written after the copy, by the loader's end or by APP_RUN: the window shadows, the saved SP, VM_IP and the running bank (the same values here), the text driver's and the
  // mode write's cells (ED_LEAVE: motion, window and print-size cells); the two head notes of the reservation's scan (line-store scratch, docs/parts/two-programs.md)
  const AFTER = [[S('WIN_SH'), 3], [S('VM_RUN_SP'), 2], [S('VM_IP'), 2], [S('WIN_CODE'), 1], [S('RAM_MOT'), S('RAM_MOT_SIZE')], [S('RAM_UW'), S('RAM_UW_SIZE')], [S('SRC_SCR') + 3, 2]];
  const inside = (spans, a) => spans.some(([b, n]) => a >= b && a < b + n);
  const bad = [], after = new Set();
  let kept = 0, copied = 0;
  for (let a = 0xE000; a < 0xF800; a++) {
    const i = a - 0xE000;
    if (inside(KEPT, a)) { kept++; if (copiedAt[i] !== running[i] && !inside([[S('FRAMES'), 2]], a)) bad.push(`kept $${a.toString(16)} is $${copiedAt[i].toString(16)}, was $${running[i].toString(16)}`); }
    else { copied++; if (now[i] !== file[i]) { if (inside(AFTER, a)) after.add(a.toString(16)); else bad.push(`$${a.toString(16)} is $${now[i].toString(16)}, the file has $${file[i].toString(16)}`); } }
  }
  // the junk was not in the file, so the comparison above means something
  for (const [n, v] of [['RND_STATE', 0x34], ['NK_PRESENT', 0]]) if (file[S(n) - 0xE000] === v) bad.push(`the file's ${n} equals the planted value: the case proves nothing`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length}: ${bad.slice(0, 8).join('; ')}` : `${copied} cells equal the file (written after the copy: ${[...after].join(' ') || 'none'}), ${kept} kept cells are the running machine's` };
}
