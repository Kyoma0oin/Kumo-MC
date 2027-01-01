'use strict';
const { check } = require('./base');
const tailnet = require('./tailnet');
const { gate } = require('./playit');

// Each listener is bound to the PC's verified Tailscale IP. The Minecraft
// process keeps its loopback binding, with no change to LAN or router settings.
function manager(game, network = tailnet) {
  const sharing = new Map();
  function address(w) {
    // In LAN mode Minecraft already listens on the VPN adapter. Reuse that
    // socket instead of trying to open a second listener on the same port.
    if (w.lan) {
      const ip = game.state(w).status === 'on' && network.addresses()[0];
      return ip ? ip + ':' + w.port : '';
    }
    const s = sharing.get(w.id);
    return s?.phase === 'open' ? s.ip + ':' + w.port : '';
  }
  function stop(w, reason = 'Partita Tailscale chiusa.') {
    const s = sharing.get(w.id);
    if (!s) return;
    sharing.delete(w.id);
    s.phase = 'off';
    s.gate?.close();
    game.log(w, reason);
  }
  async function start(world, { ip = network.addresses()[0], offline = false } = {}) {
    check(game.state(world).status === 'on', 'Avvia il mondo e attendi che sia online.');
    check(!world.lan, 'Disattiva Apri in rete e riavvia il mondo per isolare il collegamento Tailscale.');
    check(world.online || offline === true, 'Conferma dal PC i rischi della modalità offline.');
    check(!sharing.has(world.id), 'Partita Tailscale già attiva.');
    check(ip && network.addresses().includes(ip), 'Connetti Tailscale e premi Rileva rete.');
    const s = { world, ip, phase: 'starting' };
    sharing.set(world.id, s);
    const active = () =>
      sharing.get(world.id) === s && game.state(world).status === 'on' && network.addresses().includes(ip);
    try {
      s.gate = await gate(s, active, world.port, { host: ip, accept: network.inRange });
      if (!active()) {
        s.gate.close();
        throw Error('Condivisione annullata.');
      }
      s.phase = 'open';
      game.log(world, 'Multiplayer Tailscale attivo sulla porta ' + world.port + '.');
    } catch (e) {
      if (sharing.get(world.id) === s) sharing.delete(world.id);
      throw e;
    }
  }
  function checkNetwork() {
    if (!sharing.size) return;
    const ips = network.addresses();
    for (const s of sharing.values())
      if (!ips.includes(s.ip))
        stop(s.world, 'Tailscale disconnesso. Riattiva la partita privata quando la rete torna disponibile.');
  }
  return { start, stop, address, checkNetwork, any: () => sharing.size > 0 };
}
module.exports = { manager };
