// P9.2 (docs/parts/P9.1.md 5): the kit of the p92 units: two or three full machines in one harness, each with its own storage disk and a NETWORK host made of HW's own link host (app/link-host.js) and web host
// (copied in hw-net/) over a pretend network. Two networks: HW's createPretendLan (blocks arrive on the next turn of the event loop; lose(packet, from) says which are lost) and gatedLan below (a block arrives a
// set number of FRAMES after it was sent, so a bound counted in frames can be proved; the hosts' own retry timers run in real time and are made too long to matter there).
// Pacing: as HW's tests/link.mjs, each pass runs every machine that has a command running for a slice of a frame, then the event loop turns (sleep), so the hosts' real-time timers advance with the frames.
// A machine that has no network part is a kit with net: null (the part's $D0 reads 0). The synchronous pretend link host at the end serves the unit that injects interrupts (t4:p92-sel-isr).
import { runUntil, runFrames } from '../../tools/machine.mjs';
import { kit, diskHost, createPretendWeb, netHandle, netStatus, rowsOf, latin, str, PENDING, NET_ERROR } from './p91.mjs';
import { createLinkHost, createNetHost, TYPE } from './hw-net/app/link-host.js';
import { createWebHost } from './hw-net/app/web-host.js';
import { createPretendLan } from './hw-net/tests/net-lib.mjs';

export { kit, diskHost, createPretendWeb, createPretendLan, netHandle, netStatus, rowsOf, latin, str, PENDING, NET_ERROR, TYPE, runFrames };
export const TIMES = { retryMs: 40, tries: 5, fullMs: 15, listMs: 40, claimMs: 15 };
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A network in which a block arrives `delay` frames after it was sent (the world's clock, see world()). lose(packet, port) = true drops it; sent keeps every block.
export function gatedLan({ delay = 0 } = {}) {
  const ports = new Set(), queue = [];
  const lan = {
    now: 0, delay, lose: () => false, sent: [], gated: false,
    gate() { lan.gated = true; },                        // until then a block arrives on the next turn of the event loop (the numbers are claimed that way)
    transport() {
      let deliver = () => {};
      const port = {
        post(packet) {
          const copy = packet.slice();
          lan.sent.push(copy);
          for (const other of ports) {
            if (other === port || lan.lose(copy, port)) continue;
            if (lan.gated) queue.push({ due: lan.now + lan.delay, other, copy: copy.slice() });
            else setImmediate(() => other.arrive(copy.slice()));
          }
        },
        listen(fn) { deliver = fn; },
        arrive(packet) { deliver(packet); },
        leave() { ports.delete(port); },
      };
      ports.add(port);
      return port;
    },
    advance(now) {
      lan.now = now;
      for (let i = 0; i < queue.length;) {
        if (queue[i].due <= now) { const q = queue.splice(i, 1)[0]; q.other.arrive(q.copy); } else i++;
      }
    },
  };
  return lan;
}
// the types of the blocks sent so far
export const kinds = (lan) => lan.sent.map((p) => p[3]);

// One machine on the network. times: the link host's retry times; on false the switch stays off (the part answers 41).
export async function station(ctx, lan, { times = TIMES, disk = diskHost(), on = true, webBody = '' } = {}) {
  const port = lan.transport();
  const link = createLinkHost({ transport: port, ...times });
  const host = createNetHost(createWebHost({ fetch: async () => new Response(webBody, { status: webBody ? 200 : 404 }) }), link);
  const k = kit(ctx, { disk, net: host });
  host.setOn(on);
  if (on) await sleep(times.claimMs * 4);
  Object.assign(k, { link, port, host, disk, idle: true, iok: k.S('IO_READ_KEY') });
  return k;
}
// A machine whose part is missing ($D0 reads 0).
export function bare(ctx, { disk = diskHost() } = {}) {
  const k = kit(ctx, { disk, net: null });
  Object.assign(k, { idle: true, iok: k.S('IO_READ_KEY'), disk });
  return k;
}
export const leave = (...ks) => { for (const k of ks) { k.link?.close(); k.port?.leave(); } };

// Start a typed line (or RUN) on an idle machine: its keys are taken, the command runs when the world is pumped.
export function start(k, line) { if (k.ran) k.clear(); k.key([...Buffer.from(line, 'latin1'), 13]); k.idle = false; }
export const startRun = (k) => { if (k.ran) k.clear(); k.key([...Buffer.from('RUN', 'latin1'), 13]); k.idle = false; k.ran = true; };

// The world: the machines and their network. step(): every machine with a command running goes a slice (a fifth of a frame or so), the network's clock follows the frames of the fastest, the event loop turns.
export function world(lan, ks, { slice = 20000, pace = 1 } = {}) {
  const w = { lan, ks, now: 0, passes: 0 };
  w.step = async () => {
    let ran = 0;
    for (const k of ks) {
      if (k.idle) continue;
      const f0 = k.frames();
      if (runUntil(k.m, [k.iok], { maxInstr: slice }).status === 'HIT') k.idle = true;
      ran = Math.max(ran, (k.frames() - f0) & 0xFFFF);
    }
    w.now += ran || 0.25;
    lan.advance?.(Math.floor(w.now));
    w.passes++;
    await sleep(pace);
  };
  // pump until cond() (or every machine is idle when cond is omitted); returns the passes it took, or -1 at the limit
  w.until = async (cond = () => ks.every((k) => k.idle), max = 40000) => { for (let i = 0; i < max; i++) { if (cond()) return i; await w.step(); } return -1; };
  // the frames of k that pass while the pump runs until cond
  w.timed = async (k, cond, max) => { const f0 = k.frames(); const n = await w.until(cond, max); return { n, frames: (k.frames() - f0) & 0xFFFF }; };
  w.idleAll = (max) => w.until(() => ks.every((k) => k.idle), max);
  return w;
}
// RUN on k and wait for every machine in the world to be idle again. Returns the VM error.
export async function runAll(w, k, max) { startRun(k); if ((await w.until(() => k.idle, max)) < 0) throw new Error('the program did not finish'); runFrames(k.m, 2); return k.err(); }
export async function typed(w, k, line, max) { start(k, line); if ((await w.until(() => k.idle, max)) < 0) throw new Error('the typed line did not finish: ' + line); runFrames(k.m, 1); k.ran = true; return k.text().join('|'); }
// k's program lines (NEW first, typed at once: nothing is open)
export const setProgram = (k, lines) => { k.program(lines); };

// ---- a synchronous pretend link host, for the interrupt proof (t4:p92-sel-isr): it answers at once, so the part's own timing is the only variable. ----
// inbox: the pieces a RECEIVE brings, in order (a Uint8Array, or null for an end mark). log: what was pushed, sent, finished, dropped, claimed.
export function createPretendLink({ number = 1, inbox = [], claimFails = false } = {}) {
  const web = createPretendWeb({});
  const log = { opened: [], pushed: [], sent: 0, finished: 0, dropped: 0, claimed: [], received: 0 };
  const host = {
    ...web, log, inbox,
    link(n, file) { log.opened.push([n, file]); return { number: n, file, out: [], size: 0 }; },
    push(l, b) { l.out.push(b); l.size++; log.pushed.push(b); return true; },
    send(l) { log.sent++; l.pending = 2; },
    finish(l) { log.finished++; l.pending = 2; },
    owes: () => true,
    sent(l) { if (l.pending > 0) { l.pending--; return PENDING; } return true; },
    waiting: () => false,
    drop() { log.dropped++; },
    receive(l, n) { if (!inbox.length) return PENDING; const x = inbox.shift(); log.received++; return x === null ? null : x.slice(0, n); },
    number: () => number,
    list() { return { result: Uint8Array.from([number]) }; },
    claim(n) { log.claimed.push(n); return { result: claimFails ? { error: NET_ERROR.taken } : true }; },
  };
  return host;
}
