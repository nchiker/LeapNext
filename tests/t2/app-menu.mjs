// t2:app-menu (docs/parts/menu.md): BREAK on the app build's list, "no files" and CARD ERROR screens goes to the board's menu where register $0A is there
// (a model); elsewhere the footer says to hold S1 and BREAK does nothing. A BREAK held from a running app stops at the list.
import { appEnv, exportProg, loader, diskHost, runFrames, pressKeys, resetMachine, BREAK, SPACE } from '../lib/app.mjs';
import { menuModel, WANT_WRITES } from '../lib/menu.mjs';

const HOLD = 'Hold S1 2 seconds for menu', BOARD = 'BREAK: BOARD MENU';
export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  const A = exportProg(ctx, env, ['PRINT "one"']).file;
  const loop = exportProg(ctx, env, ['PRINT "looping"', 'a1:', 'x = x + 1', 'GOTO a1']).file;
  const ask = exportProg(ctx, env, ['PRINT "ask"', 'INPUT a', 'PRINT "after"']).file;
  const rig = (version, opts) => {
    const k = loader(ctx, env, opts);
    k.model = version === null ? null : menuModel(k.m, { version });
    return k;
  };
  const expect = (label, k, text) => { if (!k.rows().includes(text)) bad.push(`${label}: "${k.rows()}", want "${text}"`); };
  const hold = (k, on) => pressKeys(k.m, [[0, 0], [7, 0]], on);
  // a Reset leaves the stop, as the board's menu does; the app set then starts again (a looping program never waits for a key: run on until it shows)
  const done = (k) => {
    resetMachine(k.m);
    for (let i = 0; i < 2000 && !/looping|ask|one|FILES|CHOOSE|CARD/.test(k.rows()); i++) runFrames(k.m, 1);
    runFrames(k.m, 20);
    ctx.release(k.m);
  };
  const asked = (label, k) => {
    hold(k, true);
    runFrames(k.m, 60);
    if (k.model.asked) bad.push(`${label}: asked while BREAK is held`);
    hold(k, false);
    for (let i = 0; i < 600 && !k.model.asked; i++) runFrames(k.m, 1);
    if (k.model.asked !== 1) { bad.push(`${label}: asked ${k.model.asked} times, "${k.rows()}"`); return; }
    if (JSON.stringify(k.model.at.writes) !== WANT_WRITES) bad.push(`${label}: writes ${JSON.stringify(k.model.at.writes)}`);
    runFrames(k.m, 20);
    if (k.model.asked !== 1 || k.m.cpu.state.iff1) bad.push(`${label}: the machine went on after the request`);
  };

  // absent: the pinned core
  {
    const k = rig(null); k.wait();
    expect('no files', k, HOLD);
    k.disk.put('PROG.APP', A); k.key(SPACE); k.key(BREAK);
    expect('the list', k, HOLD); expect('the list', k, 'PROG.APP');
    const list = k.rows(); k.brk(); k.wait();
    if (k.rows() !== list) bad.push(`BREAK in the list without a menu: "${k.rows()}"`);
    ctx.release(k.m);
    const d = diskHost({ mediaOn: false }), c = rig(0, { disk: d }); c.wait();
    expect('card error', c, 'CARD ERROR'); expect('card error', c, HOLD);
    c.brk(); c.wait(); expect('BREAK at CARD ERROR without a menu', c, 'CARD ERROR');
    if (c.model.asked) bad.push('asked without a menu');
    ctx.release(c.m);
  }
  notes.push('without $0A: the S1 footer on the three screens, BREAK does nothing');

  // present: each of the three screens
  {
    const k = rig(1); k.wait();
    expect('no files', k, BOARD);
    k.key(SPACE); expect('no files, another key', k, 'PUT .APP FILES ON C:');
    if (k.model.asked) bad.push('asked by another key');
    asked('no files', k); done(k);
  }
  {
    const d = diskHost({ mediaOn: false }), k = rig(1, { disk: d }); k.wait();
    expect('card error', k, BOARD);
    asked('card error', k); done(k);
  }
  {
    const k = rig(1, { files: { 'A.APP': A, 'B.APP': A } }); k.wait();
    expect('the list', k, BOARD);
    asked('the list', k); done(k);
  }
  notes.push('with $0A: BREAK on the list, no files and CARD ERROR writes $0A $42 $BD with interrupts off');

  // a BREAK held from a running app (in a loop, at INPUT), on a quick card and a slow one: the list, not the menu; the next press is the menu
  for (const [label, prog, mark] of [['a loop', loop, 'looping'], ['INPUT', ask, 'ask']]) {
    for (const slow of [0, 8_000_000]) {
      const d = diskHost(slow ? { slow } : {}), k = rig(1, { disk: d, files: { 'PROG.APP': prog } });
      for (let i = 0; i < 2000 && !k.rows().includes(mark); i++) runFrames(k.m, 1);
      runFrames(k.m, 20);
      expect(`${label}: running`, k, mark);
      hold(k, true);
      runFrames(k.m, 400);
      const held = k.rows();
      hold(k, false); runFrames(k.m, 4);
      const tag = `${label}${slow ? ', slow card' : ''}`;
      if (k.model.asked || !held.includes('CHOOSE A PROGRAM')) bad.push(`${tag}: held BREAK: asked ${k.model.asked}, "${held}"`);
      else asked(`${tag}: the second press`, k);
      done(k);
    }
  }
  notes.push('a BREAK held from a loop or INPUT stops at the list; the second press is the menu');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
