// t2:app-keys (docs/parts/APP.md 7): INPUT and KEY() in an app, with the keyboard part fitted and not (NK_PRESENT is a kept cell), and RND differing between
// two loads (RND_STATE is kept, so a rerun goes on with the sequence).
import { appEnv, exportProg, loader, loadOne, runApp, poke, peek, pressKeys, diskHost, nativeKey, runFrames, ENTER, SPACE } from '../lib/app.mjs';

export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  {
    const r = exportProg(ctx, env, ['INPUT a', 'INPUT n$', 'PRINT n$; " "; a * 2']);
    const k = loadOne(ctx, env, r.file);
    if (k.bank() !== null) bad.push(`INPUT waits with bank ${k.bank()} shown`);
    for (const c of [...Buffer.from('21', 'latin1'), ENTER, ...Buffer.from('ann', 'latin1'), ENTER]) k.key(c);
    if (!k.rows().includes('ann 42')) bad.push(`INPUT: "${k.rows()}"`); else notes.push('INPUT of a number and a string');
    ctx.release(k.m);
  }
  {
    const r = exportProg(ctx, env, ['PAUSE 30', 'PRINT "<"; KEY(3); KEY(7); ">"']);
    for (const [fitted, want] of [[true, '<10>'], [false, '<00>']]) {
      const k = loader(ctx, env, { files: { 'PROG.APP': r.file } });
      if (runApp(k.m, [env.S7('LOADFILE')]).status !== 'HIT') { bad.push('LOADFILE not reached'); continue; }
      if (!fitted) poke(k.m, env.S('NK_PRESENT'), [0]);
      nativeKey(k.m, 3, true);
      k.wait();
      nativeKey(k.m, 3, false);
      if (!k.rows().includes(want)) bad.push(`KEY(), part ${fitted ? 'fitted' : 'not fitted'}: "${k.rows()}", want ${want}`);
      ctx.release(k.m);
    }
    notes.push('KEY() reads the held key with the part fitted, 0 without (the running cell is kept)');
  }
  // ENTER held while the file loads (as after choosing it in the list) is not the program's: its INPUT still waits
  {
    const r = exportProg(ctx, env, ['PRINT "go"', 'INPUT a$', 'PRINT "[";a$;"]"']);
    const k = loader(ctx, env, { disk: diskHost({ slow: 8_000_000 }), files: { 'PROG.APP': r.file } });
    if (runApp(k.m, [env.S7('LOADFILE')]).status !== 'HIT') bad.push('LOADFILE not reached');
    pressKeys(k.m, [[6, 0]], true);
    if (runApp(k.m, [env.S7('COMMIT')], 1_000_000_000).status !== 'HIT') bad.push('COMMIT not reached');
    if (peek(k.m, env.S('KBD_KEYHIT'))[0] === 0) bad.push('held ENTER: no press was pending at the copy: the case proves nothing');
    k.wait(); runFrames(k.m, 60);
    pressKeys(k.m, [[6, 0]], false); runFrames(k.m, 10);
    if (k.rows().trim() !== 'go') bad.push(`ENTER held during the load: "${k.rows()}", want "go" with INPUT waiting`); else notes.push('ENTER held during the load does not answer the INPUT');
    ctx.release(k.m);
  }
  {
    const r = exportProg(ctx, env, ['PRINT RND(60000);" "; RND(60000); " "; RND(60000)']);
    const k = loadOne(ctx, env, r.file);
    const a = k.rows();
    k.key(SPACE);
    const b = k.rows();
    if (a === b || !/^\d+ \d+ \d+$/.test(a) || !/^\d+ \d+ \d+$/.test(b)) bad.push(`RND: "${a}" then "${b}"`); else notes.push(`RND "${a}" then "${b}"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
