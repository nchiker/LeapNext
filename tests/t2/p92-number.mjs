// P9.2 t2:p92-number: NETID k (a statement; the word is token 91, opcode 101): the number is taken (the host's own number, a second's listening in real time); a number another machine holds is 51; 0, 65 and 300 are 43 (the part refuses
// them; a value over 255 reaches bank 6 as 255); with the switch off or no part the error is 41. After 51 the handle is closed and the machine keeps its own number; NETID in a program after a link handle is open on another handle works.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { createPretendLan, station, bare, world, runAll, leave, netHandle, rowsOf } from '../lib/p92.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const lan = createPretendLan();
  const a = await station(ctx, lan), b = await station(ctx, lan), off = await station(ctx, lan, { on: false }), none = bare(ctx);
  const w = world(lan, [a, b, off, none]);
  const num = async (k, n, text = String(n)) => { k.program([`NETID ${text}`]); const e = await runAll(w, k); return e; };
  let e = await num(a, 12);
  if (e !== 0 || a.link.number() !== 12) bad.push(`NETID 12: error ${e} number ${a.link.number()}`);
  if (netHandle(a.m, 3).state !== 'closed' || a.own() !== 0 || a.netu() !== 0) bad.push('handle 3 not closed after a good NETID');
  e = await num(b, 12);
  if (e !== 51 || b.link.number() !== 2) bad.push(`NETID 12 on the second machine: error ${e} number ${b.link.number()} (want 51 and its own number 2)`);
  if (netHandle(b.m, 3).state !== 'closed') bad.push('handle 3 not closed after 51');
  notes.push('NETID 12: taken; the second machine asking for 12 gets 51 and keeps number 2');
  for (const n of [0, 65, 300, -1]) { e = await num(b, n); if (e !== 43) bad.push(`NETID ${n}: error ${e} (want 43)`); }
  e = await num(b, 0, '1.5 + 3.4');
  if (e !== 0 || b.link.number() !== 4) bad.push(`NETID with an expression (4.9 is 4): error ${e} number ${b.link.number()}`);
  e = await num(b, 0, '5');
  if (e !== 0 || b.link.number() !== 5) bad.push(`NETID 5 after NETID 4: error ${e} number ${b.link.number()}`);
  notes.push('NETID 0, 65, 300 and -1 give 43; an expression works; a second NETID changes the number again');
  e = await num(off, 3);
  if (e !== 41) bad.push(`NETID with the switch off: ${e} (want 41)`);
  e = await num(none, 3);
  if (e !== 41) bad.push(`NETID without the part: ${e} (want 41)`);
  notes.push('the switch off and no part: 41');
  // with a handle open on another number: the claim uses handle 3, nothing else is touched
  a.program(['h = OPEN("n:5", "w")', 'NETID 20', 'FPRINT h, "x"', 'CLOSE h']);
  e = await runAll(w, a);
  if (e !== 0 || a.link.number() !== 20) bad.push(`NETID with a user handle open: error ${e} number ${a.link.number()}`);
  notes.push('NETID with a user link handle open: it still works');
  leave(a, b, off);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p92-number');
