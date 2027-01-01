'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  net = require('node:net');
const { once } = require('node:events');
const temp = (process.env.KUMO_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'kumo-private-')));
const { manager } = require('../lib/private-game');
const host = '127.0.0.2',
  local = '127.0.0.1';
test('LAN e Tailscale usano la porta di gioco esistente solo se il mondo è online', () => {
  let status = 'off',
    ip = '100.90.10.2';
  const service = manager({ state: () => ({ status }) }, { addresses: () => (ip ? [ip] : []) });
  const w = { lan: true, port: 25568, id: 'server' };
  assert.equal(service.address(w), '');
  status = 'on';
  assert.equal(service.address(w), ip + ':25568');
  assert.equal(service.any(), false);
  assert.equal(service.address({ ...w, lan: false }), '');
  ip = '';
  assert.equal(service.address(w), '');
});
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
test('Il multiplayer Tailscale inoltra soltanto il gioco e revoca tutte le connessioni alla perdita della rete', async (t) => {
  const server = net.createServer((sock) => {
    sock.on('error', () => {});
    sock.pipe(sock);
  });
  server.listen(0, local);
  await once(server, 'listening');
  t.after(() => server.close());
  const w = { id: 'w', port: server.address().port, lan: false, online: true, max: 10 };
  let connected = true,
    allowed = false,
    status = 'off';
  const game = manager(
    { state: () => ({ status }), log: () => {} },
    { addresses: () => (connected ? [host] : []), inRange: () => allowed },
  );
  t.after(() => game.stop(w));
  await assert.rejects(game.start(w), /Avvia/);
  status = 'on';
  await assert.rejects(game.start({ ...w, lan: true }), /Apri in rete/);
  await assert.rejects(game.start({ ...w, online: false }), /Conferma/);
  await assert.rejects(game.start(w, { ip: '0.0.0.0' }), /Tailscale/);
  await assert.rejects(game.start({ ...w, port: 17436 }), /Porta/);
  await game.start(w);
  assert.equal(game.address(w), host + ':' + w.port);
  await assert.rejects(game.start(w), /già attiva/);
  function client() {
    const c = net.connect(w.port, host);
    c.on('error', () => {});
    return c;
  }
  const denied = client();
  await new Promise((ok) => denied.once('close', ok));
  allowed = true;
  const c = client();
  c.write('Minecraft Java');
  assert.equal((await once(c, 'data'))[0].toString(), 'Minecraft Java');
  const closed = new Promise((ok) => c.once('close', ok));
  connected = false;
  game.checkNetwork();
  await closed;
  assert.equal(game.address(w), '');
  assert.equal(game.any(), false);
  assert.equal((await once(client(), 'error'))[0].code, 'ECONNREFUSED');
  connected = true;
  await game.start(w);
  game.stop(w);
  assert.equal(game.address(w), '');
});
