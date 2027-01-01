'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  os = require('node:os'),
  fs = require('node:fs'),
  path = require('node:path');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kumo-test-'));
process.env.KUMO_HOME = root;
process.env.KUMO_CLIENT = path.join(root, 'sandbox-client');
const b = require('../lib/base'),
  s = require('../lib/server'),
  c = require('../lib/content');
const w = b.db.worlds[0];
test.after(() => fs.rmSync(root, { recursive: true, force: true }));
test('profilo locale e protezioni', () => {
  assert.equal(w.online, true);
  assert.equal(w.lan, false);
  assert.equal(w.spawn, 16);
  for (const values of [
    { name: '' },
    { seed: 'test\nop bad' },
    { max: -1 },
    { port: 17435 },
    { version: '1/../../' },
    { loaderVersion: '..' },
  ])
    assert.throws(() => b.validate(values));
  assert.throws(() => s.start(w), /licenza/);
  assert.equal(s.major('1.20.1'), 17);
  assert.equal(s.major('1.21.1'), 21);
  assert.equal(s.major('26.1'), 25);
});
test('cartelle isolate, proprietà e regole', () => {
  const next = b.make({
    ...w,
    port: 25566,
    seed: '12345',
    type: 'single',
    biome: 'desert',
    mode: 'creative',
    online: false,
    daylight: false,
  });
  assert.notEqual(w.id, next.id);
  b.properties(next);
  const props = fs.readFileSync(path.join(b.dir(next.id), 'server.properties'), 'utf8');
  for (const line of [
    'server-ip=127.0.0.1',
    'online-mode=false',
    'enforce-secure-profile=false',
    'gamemode=creative',
    'level-seed=12345',
    'server-port=25566',
  ])
    assert.ok(props.includes(line));
  const file = path.join(
    b.dir(next.id),
    'world/datapacks/kumo_biome/data/minecraft/dimension/overworld.json',
  );
  assert.equal(JSON.parse(fs.readFileSync(file)).generator.biome_source.biome, 'minecraft:desert');
  assert.ok(b.rules(next).includes('gamerule doDaylightCycle false'));
  assert.ok(b.rules({ ...next, version: '1.21.11' }).includes('gamerule minecraft:advance_time false'));
});
test('scrittura e aggiornamento lista multiplayer con backup', () => {
  const nbt = require('prismarine-nbt');
  s.addServer(w);
  s.addServer({ ...w, port: 25566 });
  s.addServer({ ...w, name: 'Nuvola' });
  const obj = nbt.simplify(nbt.parseUncompressed(fs.readFileSync(path.join(s.mc, 'servers.dat'))));
  assert.equal(obj.servers.length, 2);
  assert.equal(obj.servers[0].name, 'Nuvola');
  assert.equal(obj.servers[1].ip, '127.0.0.1:25566');
  assert.ok(fs.readdirSync(s.mc).some((n) => n.endsWith('.bak')));
});
test('percorsi delle mappe e dei pacchetti', () => {
  for (const bad of [
    '../file',
    'C:/file',
    '/abc',
    'a//b',
    'a\\..\\b',
    'con.txt',
    'data/aux.json',
    'dir/evil:ads',
  ])
    assert.throws(() => c.safe(bad));
  assert.equal(c.safe('mods/example.jar'), 'mods/example.jar');
});
test('importazione mappa, backup e disattivazione ZIP', async () => {
  const yazl = require('yazl');
  async function send(kind, name, filename) {
    const z = new yazl.ZipFile();
    z.addBuffer(Buffer.from('test'), filename);
    z.end();
    const array = [];
    for await (const chunk of z.outputStream) array.push(chunk);
    const input = Buffer.concat(array),
      stream = require('stream').Readable.from(input);
    stream.headers = { 'content-length': input.length };
    return c.install(w, { kind, name }, stream);
  }
  await send('map', 'test.zip', 'Folder/level.dat');
  assert.equal(b.generated(w), true);
  await send('datapack', 'example.zip', 'pack.mcmeta');
  assert.equal(c.installed(w).length, 1);
  c.fileAction(w, c.installed(w)[0]);
  assert.equal(c.installed(w)[0].name, 'example.zip.disabled');
  const backup = await c.backup(w);
  assert.ok(fs.statSync(path.join(root, 'backup', w.id, backup)).size > 100);
});
test('HTTPS locale, autenticazione, revoca e codice monouso', async () => {
  const orig = os.networkInterfaces;
  os.networkInterfaces = () => ({ test: [{ family: 'IPv4', internal: false, address: '192.168.22.1' }] });
  const https = require('https'),
    create = https.createServer;
  https.createServer = (...args) => {
    const srv = create(...args);
    const listen = srv.listen.bind(srv);
    srv.listen = (port, ip, done) => listen(port, '127.0.0.1', done);
    return srv;
  };
  const mobile = require('../lib/mobile');
  try {
    const { pin, code } = await mobile.enable('192.168.22.1');
    const cert = JSON.parse(fs.readFileSync(path.join(root, 'mobile.json'))).cert;
    const post = (body, token) =>
      new Promise((resolve, reject) => {
        const req = https.request(
          {
            hostname: '127.0.0.1',
            port: 17436,
            method: 'POST',
            path: '/mobile',
            ca: cert,
            checkServerIdentity: (hostname, cert) =>
              cert.fingerprint256.replaceAll(':', '').startsWith(pin) ? undefined : Error('Impronta errata'),
            headers: { Authorization: 'Bearer ' + token },
          },
          (r) => {
            let buf = '';
            r.on('data', (d) => (buf += d));
            r.on('end', () => resolve(JSON.parse(buf)));
          },
        );
        req.on('error', reject);
        req.end(JSON.stringify(body));
      });
    assert.ok((await post({ action: 'status' })).error);
    const { token } = await post({ action: 'pair', code });
    assert.ok(token);
    assert.ok((await post({ action: 'pair', code })).error);
    const res = await post({ action: 'status' }, token);
    assert.ok(res.worlds.some((x) => x.id === w.id));
    assert.ok((await post({ action: 'command', id: w.id }, token)).error);
    const trash = require('../lib/trash');
    const tmp = b.make({ name: 'Da telefono' });
    const remove = { action: 'removeServer', id: tmp.id, text: trash.choices(tmp).server };
    assert.ok((await post(remove, token)).error);
    assert.equal(b.find(tmp.id), tmp);
    const second = await mobile.enable('192.168.22.1', { remove: true });
    const paired = await post({ action: 'pair', code: second.code });
    const next = await post(remove, paired.token);
    assert.ok(!next.worlds.some((x) => x.id === tmp.id));
    const key = trash.list()[0].key;
    assert.ok((await post({ action: 'purge', id: w.id, key, name: tmp.name }, paired.token)).error);
    assert.equal(trash.restore(key), tmp.id);
    mobile.close();
    assert.equal(mobile.info().connected, false);
  } finally {
    mobile.close();
    os.networkInterfaces = orig;
    https.createServer = create;
  }
});
