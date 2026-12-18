// P9.1 t2:p91-refused: HW's own web host (tests/lib/hw-net/app/web-host.js, over a pretend fetch) refuses every class of address with the part's error 3 (43), and the fetch is never called: a port, user@, an IPv6
// literal, a %-written name, a dot at the end, a name with no dot, a home-network name (.local, .lan, .home.arpa, localhost), a private or loopback or link-local IPv4 address ("127.1" too), a space, a backslash, a byte
// over 127. A public name is asked for (the fetch is called with the https address). The switch off is 41. Names go in by OPEN and by typed LOAD.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, createWebHost } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], asked = [];
  const host = createWebHost({ fetch: async (url) => { asked.push(url); return new Response('PRINT 5\n', { status: 200 }); } });
  host.setOn(true);
  const k = kit(ctx, { net: host });
  const refused = ['example.com:8080/x', 'user@example.com/x', '[::1]/x', 'exa%6dple.com/x', 'example.com./x', 'localhost/x', 'printer.local/x', 'nas.lan/x', 'x.home.arpa/x', 'server.internal/x', 'intranet.corp/x',
    '10.0.0.1/x', '192.168.1.1/x', '127.0.0.1/x', '127.1/x', '169.254.1.1/x', '172.16.0.9/x', '100.64.0.1/x', 'a b.com/x', 'a\\b.com/x', 'caf\xE9.com/x', '0.0.0.0/x', '224.0.0.1/x', 'nodot/x'];
  const oneOpen = async (name) => { k.program([`h = OPEN("w:${name}", "r")`]); await k.arun(); return k.err(); };
  for (const name of refused) {
    const e = await oneOpen(name);
    if (e !== 43) bad.push(`"${name}": error ${e}`);
    if (k.user() !== 0 || k.netu() !== 0 || k.own() !== 0) bad.push(`"${name}": FS_USER ${k.user()} FS_NETU ${k.netu()} FS_OWN ${k.own()}`);
  }
  if (asked.length) bad.push(`the fetch was called for a refused name: ${asked.join(' ')}`);
  notes.push(`${refused.length} refused names (port, user@, IPv6, %, dot at the end, no dot, home names, private addresses, space, backslash, byte over 127): 43 each, no fetch`);
  // typed LOAD of a refused name
  k.type('NEW'); k.type('PRINT 1'); await k.atype('LOAD "w:localhost/x"');
  if (!/RUNTIME ERROR 43/.test(k.text().join('|'))) bad.push(`typed LOAD of a refused name: ${k.text().join('|')}`);
  k.key([32]); k.wait();
  // a public name is asked for
  let e = await oneOpen('Example.COM/Path?q=1');
  if (e !== 0 || asked.length !== 1 || asked[0] !== 'https://example.com/Path?q=1') bad.push(`a public name: error ${e}, asked ${asked.join(' ')}`);
  notes.push(`a public name is asked for as ${asked[0]}`);
  // "w:" and nothing: 23
  e = await oneOpen('');
  if (e !== 23) bad.push(`"w:" alone: ${e}`);
  // the switch off
  host.setOn(false);
  e = await oneOpen('example.com/x');
  if (e !== 41) bad.push(`switch off: ${e}`);
  k.type('NEW'); await k.atype('LOAD "w:example.com/x"');
  if (!/RUNTIME ERROR 41/.test(k.text().join('|'))) bad.push(`typed LOAD with the switch off: ${k.text().join('|')}`);
  notes.push('"w:" alone 23; the switch off 41 (OPEN and typed LOAD)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-refused');
