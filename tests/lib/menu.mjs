// docs/parts/menu.md: the pinned core has no register $0A (it reads 0), so this wraps the port pair of one machine with a small model of it, after Hardware-IDE
// core/hwregs.js: a read of $0A gives `version`; $42 then $BD written to it with no other write to $27 or $2F between is the menu request.
export function menuModel(m, { version = 1, onMenu = null } = {}) {
  const cb = m.bus.cpuBus, out = cb.out, inp = cb.in;
  const model = { asked: 0, writes: [], at: null };
  let selected = 0, armed = false;
  cb.out = (port, value, ...rest) => {
    const p = port & 0xFF;
    if (p === 0x27 || p === 0x2F) {
      const was = armed;
      armed = false;
      if (p === 0x27) selected = value;
      model.writes.push([p, value, m.cpu.state.iff1 ? 1 : 0]);
      if (model.writes.length > 64) model.writes.shift();
      if (p === 0x2F && selected === 0x0A) {
        if (value === 0x42) armed = true;
        else if (value === 0xBD && was) { model.asked++; model.at = { writes: model.writes.slice(-3), state: onMenu ? onMenu() : null }; }
      }
    }
    return out(port, value, ...rest);
  };
  cb.in = (port, ...rest) => {
    const v = inp(port, ...rest);
    return (port & 0xFF) === 0x2F && selected === 0x0A ? version : v;
  };
  return model;
}
// The three writes, interrupts off at each, nothing between them (the log holds every write to the pair).
export const WANT_WRITES = JSON.stringify([[0x27, 0x0A, 0], [0x2F, 0x42, 0], [0x2F, 0xBD, 0]]);
