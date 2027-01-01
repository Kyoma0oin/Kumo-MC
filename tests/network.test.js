'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const net = require('node:net'),
  https = require('node:https');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kumo-network-'));
process.env.KUMO_HOME = root;
const b = require('../lib/base'),
  p = require('../lib/playit'),
  vpn = require('../lib/tailnet'),
  mobile = require('../lib/mobile');
const w = b.db.worlds[0],
  local = '127.0.0.1';
test.after(() => {
  mobile.close();
  fs.rmSync(root, { recursive: true, force: true });
});

test('Il solo IP CGNAT non identifica un adattatore Tailscale', () => {
  const entry = (address) => ({ address, internal: false, family: 'IPv4' });
  assert.deepEqual(
    vpn.addresses({
      Ethernet: [entry('100.73.2.1')],
      Tailscale: [entry('100.89.99.111'), entry('100.100.100.100'), entry('100.128.0.2')],
    }),
    ['100.89.99.111'],
  );
  for (const ip of ['100.63.255.255', '100.128.0.0', '192.168.10.1', '100.80.400.1', undefined])
    assert.equal(vpn.inRange(ip), false);
  for (const ip of ['100.64.0.1', '100.127.255.254']) assert.equal(vpn.inRange(ip), true);
});
const request = p.tunnelRequest('agent-id');
const tunnel = {
  id: 'one',
  tunnel_type: 'minecraft-java',
  port_type: 'tcp',
  port_count: 1,
  agent_config: request.origin.data.config,
  display_address: 'example.test:31001',
};
const routes = {
  agent_id: 'agent-id',
  tunnels: [tunnel],
  pending: [],
  permissions: { is_self_managed: true },
};
test('Playit ammette un solo tunnel TCP Java verso la porta di gioco riservata', () => {
  assert.equal(p.inspect(routes), routes);
  assert.deepEqual(request.origin.data.config.fields, [
    { name: 'local_ip', value: local },
    { name: 'local_port', value: '17437' },
  ]);
  for (const alt of [
    { port_type: 'udp' },
    { tunnel_type: 'minecraft-bedrock' },
    { port_count: 2 },
    { disabled_reason: 'test' },
    {
      agent_config: {
        fields: [
          { name: 'local_ip', value: local },
          { name: 'local_port', value: '17436' },
        ],
      },
    },
  ]) {
    assert.throws(() => p.inspect({ ...routes, tunnels: [{ ...tunnel, ...alt }] }));
  }
  assert.throws(() => p.inspect({ ...routes, pending: [tunnel] }));
  for (const port of [17435, 17436, 17437]) {
    assert.throws(() => b.validate({ ...w, port }));
    assert.throws(() => p.gate({ world: { ...w, port } }, () => true, 0));
  }
  assert.ok(p.validAddress(tunnel.display_address));
  assert.ok(p.validAddress('mine.example.test'));
  for (const name of [
    'http://example.test/',
    '<a>',
    'example.test:70000',
    'example.test:0',
    'bad\nname.test',
  ])
    assert.equal(p.validAddress(name), false);
  assert.throws(() => p.verify(Buffer.from('test')), /SHA-256/);
});
test('Il relay inoltra al server locale e chiude le connessioni esistenti alla revoca', async (t) => {
  const server = net.createServer((sock) => {
    sock.on('error', () => {});
    sock.pipe(sock);
  });
  server.listen(0, local);
  await once(server, 'listening');
  t.after(() => server.close());
  const s = { world: { ...w, port: server.address().port }, phase: 'connect' };
  const gate = await p.gate(s, () => true, 0);
  t.after(() => gate.close());
  const connect = () => {
    const c = net.connect(gate.port, local);
    c.on('error', () => {});
    return c;
  };
  const before = connect();
  await new Promise((ok) => before.once('close', ok));
  s.phase = 'open';
  const client = connect();
  client.write('minecraft');
  assert.equal((await once(client, 'data'))[0].toString(), 'minecraft');
  const closed = new Promise((ok) => client.once('close', ok));
  gate.close();
  await closed;
  const refused = await once(connect(), 'error');
  assert.equal(refused[0].code, 'ECONNREFUSED');
});
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await wait(15);
  }
  assert.fail('Timeout');
}
test('Associazione Playit simulata, creazione, conferma indirizzo, arresto e revoca', async (t) => {
  const secret = 'ab'.repeat(32);
  let accept = false,
    created = false,
    update,
    signal;
  const game = { state: () => ({ status: 'on' }), log: () => {} };
  const manager = p.manager(game, {
    prepare: async () => {
      b.ensure(path.join(root, 'playit'));
      return 'mock';
    },
    wait: () => wait(25),
    port: 0,
    post: async (route, body, key) => {
      if (route === '/claim/setup') return accept ? 'UserAccepted' : 'WaitingForUserVisit';
      if (route === '/claim/exchange') return { secret_key: secret };
      assert.equal(key, secret);
      if (route === '/v1/agents/rundata') return created ? routes : { ...routes, tunnels: [] };
      if (route === '/v1/tunnels/create') {
        assert.deepEqual(body, request);
        created = true;
        return {};
      }
      throw Error('Richiesta inattesa');
    },
    launch: (binary, file, abort, callback) => {
      signal = abort;
      update = callback;
    },
  });
  t.after(() => manager.forget());
  assert.throws(() => manager.begin({ ...w, online: false }), /Conferma/);
  manager.begin(w);
  await until(() => manager.info().phase === 'claim');
  assert.match(manager.info().url, /^https:\/\/playit.gg\/claim\/[a-f0-9]{10}$/);
  assert.throws(() => manager.begin(w));
  accept = true;
  await until(() => update);
  const status = (tunnels) =>
    update({ state: 'running', data: { tunnels, agent_id: routes.agent_id, pending_tunnels: [] } });
  await status([]);
  assert.equal(created, true);
  assert.equal(manager.info().address, '');
  await status([{ id: tunnel.id, destination: '127.0.0.1:17437', display_address: tunnel.display_address }]);
  assert.equal(manager.info().address, tunnel.display_address);
  assert.ok(!JSON.stringify(manager.info()).includes(secret));
  manager.stopped(w);
  assert.equal(signal.aborted, true);
  assert.equal(manager.info().phase, 'off');
  assert.equal(manager.info().linked, true);
  manager.forget();
  assert.equal(manager.info().linked, false);
});
test('Android via HTTPS con adattatore simulato, accesso privato, persistenza e permessi Playit', async (t) => {
  const host = '100.83.1.1',
    peer = '100.85.1.1';
  const create = https.createServer;
  let source = '192.168.1.10',
    active = true,
    port,
    shared = false;
  t.mock.method(vpn, 'addresses', () => (active ? [host] : []));
  t.mock.method(https, 'createServer', (options, handler) => {
    const srv = create(options, (req, res) => {
      Object.defineProperty(req.socket, 'remoteAddress', { value: source, configurable: true });
      return handler(req, res);
    });
    const listen = srv.listen.bind(srv);
    srv.listen = (n, ip, done) => {
      assert.equal(ip, host);
      assert.equal(n, 17436);
      return listen(0, local, () => {
        port = srv.address().port;
        done();
      });
    };
    return srv;
  });
  let playing = false;
  mobile.connectGame(
    {
      info: () => ({ linked: true, world: shared ? w.id : '', address: shared ? 'example.test' : '' }),
      begin: () => {
        shared = true;
      },
      end: () => {
        shared = false;
      },
    },
    {
      address: () => (playing ? host + ':25565' : ''),
      start: async () => {
        playing = true;
      },
      stop: () => {
        playing = false;
      },
    },
  );
  t.after(() => mobile.close());
  let pairing = await mobile.enable(host, { share: false, remember: false });
  const ca = JSON.parse(fs.readFileSync(path.join(root, 'mobile.json'))).cert;
  const post = (body, token = '') =>
    new Promise((ok, bad) => {
      const req = https.request(
        {
          hostname: local,
          port,
          agent: false,
          path: '/mobile',
          method: 'POST',
          ca,
          checkServerIdentity: (hostname, cert) =>
            cert.fingerprint256.replaceAll(':', '').startsWith(pairing.pin) ? undefined : Error('PIN'),
          headers: { Authorization: 'Bearer ' + token },
        },
        (res) => {
          let buf = '';
          res.on('data', (d) => (buf += d));
          res.on('end', () => ok(JSON.parse(buf)));
        },
      );
      req.on('error', bad);
      req.end(JSON.stringify({ id: w.id, ...body }));
    });
  const pair = () => post({ action: 'pair', code: pairing.code });
  assert.match((await pair()).error, /esterno/);
  source = peer;
  const first = (await pair()).token;
  assert.ok(first);
  assert.ok((await post({ action: 'share' }, first)).error);
  assert.ok((await post({ action: 'privateOn' }, first)).error);
  assert.equal(playing, false);
  assert.equal(shared, false);
  pairing = await mobile.enable(host, { share: true, remember: true, privateGame: true });
  const second = (await pair()).token;
  assert.ok(second);
  assert.ok((await pair()).error);
  const saved = fs.readFileSync(path.join(root, 'remote-device.json'), 'utf8');
  assert.equal(saved.includes(second), false);
  mobile.close(false);
  await mobile.restore();
  assert.equal(mobile.info().connected, true);
  assert.equal(mobile.info().code, '');
  assert.ok((await post({ action: 'status' }, first)).error);
  assert.ok((await post({ action: 'status' })).error);
  const game = await post({ action: 'privateOn' }, second);
  assert.equal(game.canPrivate, true);
  assert.equal(game.worlds[0].privateAddress, host + ':25565');
  await post({ action: 'privateOff' }, second);
  assert.equal(playing, false);
  w.online = false;
  assert.ok((await post({ action: 'share' }, second)).error);
  w.online = true;
  const status = await post({ action: 'share' }, second);
  assert.equal(status.worlds[0].publicAddress, 'example.test');
  assert.equal(status.via, 'tailscale');
  await post({ action: 'unshare' }, second);
  assert.equal(shared, false);
  active = false;
  await mobile.restore();
  assert.equal(mobile.info().connected, false);
  active = true;
  await mobile.restore();
  assert.equal(mobile.info().connected, true);
  await post({ action: 'disconnect' }, second);
  assert.equal(mobile.info().saved, false);
  assert.equal(mobile.info().address, '');
  await assert.rejects(post({ action: 'status' }, second), /ECONNREFUSED/);
  mobile.close();
  await mobile.restore();
  assert.equal(mobile.info().address, '');
});
