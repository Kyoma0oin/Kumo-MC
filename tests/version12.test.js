'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto');
const { Readable } = require('node:stream');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kumo-12-'));
process.env.KUMO_HOME = home;
const base = require('../lib/base'),
  ops = require('../lib/operators'),
  content = require('../lib/content'),
  updates = require('../lib/update'),
  art = require('../lib/banners');
test.after(() => fs.rmSync(home, { recursive: true, force: true }));
test('I permessi seguono il singolo mondo, si attivano una sola volta e rispettano la revoca', () => {
  const w = base.make({ name: 'Comandi' });
  const calls = [];
  const game = {
    state: () => ({ status: 'on', players: new Set(['Alex']) }),
    command: (w, cmd) => calls.push(cmd),
  };
  for (const name of ['@a', 'player 2', 'x\nstop', '../Alex', '01234567890123456', ''])
    assert.throws(() => ops.change(w, name, true, game));
  ops.configure(w, ['Alex', 'alex', 'Steve']);
  assert.equal(ops.view(w).operators.length, 2);
  assert.equal(ops.view(base.db.worlds[0]).operators.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(home, 'kumo.json'))).worlds.at(-1).pendingOps.length, 2);
  ops.joined(w, 'NotAlex', (cmd) => calls.push(cmd));
  ops.joined(w, 'Alex', (cmd) => calls.push(cmd));
  ops.joined(w, 'Alex', (cmd) => calls.push(cmd));
  assert.deepEqual(calls, ['op Alex']);
  ops.change(w, 'Steve', false, game);
  ops.joined(w, 'Steve', (cmd) => calls.push(cmd));
  assert.deepEqual(calls, ['op Alex']);
  const file = path.join(base.dir(w.id), 'ops.json');
  const op = { name: 'Alex', level: 4, uuid: crypto.randomUUID(), bypassesPlayerLimit: false };
  const keep = { ...op, name: 'Duke', uuid: crypto.randomUUID(), level: 2 };
  base.save(file, [op, keep]);
  ops.change(w, 'alex', false, game);
  assert.equal(calls.at(-1), 'deop Alex');
  assert.throws(() => ops.configure(w, [], []), /cambiati/);
  ops.configure(w, ['duke'], ops.view(w).operators);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), [keep]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file + '.kumo.bak')), [op, keep]);
  base.save(file, 'invalid');
  assert.ok(ops.view(w).operatorError);
  assert.throws(() => ops.configure(w, []));
  assert.equal(fs.readFileSync(file, 'utf8'), 'invalid');
});
const GB = 1024 ** 3;
async function input(files) {
  const z = new (require('yazl').ZipFile)();
  for (const [name, bytes] of Object.entries(files))
    z.addBuffer(Buffer.from(bytes), name, { forceZip64Format: true });
  z.end({ forceZip64Format: true });
  const parts = [];
  for await (const chunk of z.outputStream) parts.push(chunk);
  const bytes = Buffer.concat(parts),
    stream = Readable.from(bytes);
  stream.headers = { 'content-length': bytes.length };
  return stream;
}
test('Modpack ZIP64, limite inclusivo a 10 GB, altre categorie e flusso troncato', async () => {
  const cap = content.uploadLimit('modpack');
  assert.equal(cap, 10 * GB);
  content.checkSize(cap, cap);
  assert.throws(() => content.checkSize(cap + 1, cap), /10 GB/);
  for (const k of ['mod', 'resourcepack', 'map', 'datapack']) assert.equal(content.uploadLimit(k), GB);
  const w = base.make({ loader: 'fabric', name: 'ZIP64' }),
    info = { name: 'server.zip', kind: 'modpack' };
  const payload = { 'server/mods/prova.jar': 'mock', 'server/config/mod.toml': 'example' };
  for (const length of [cap + 1, NaN]) {
    const stream = await input(payload);
    stream.headers['content-length'] = length;
    await assert.rejects(content.install(w, info, stream), /10 GB/);
  }
  const broken = await input(payload);
  broken.headers['content-length'] = cap;
  await assert.rejects(content.install(w, info, broken), /incompleto/);
  await content.install(w, info, await input(payload));
  assert.equal(fs.readFileSync(path.join(base.dir(w.id), 'mods', 'prova.jar'), 'utf8'), 'mock');
  assert.deepEqual(
    fs.readdirSync(home).filter((k) => k.startsWith('temp-')),
    [],
  );
});
test('Download Modrinth e CurseForge, verifica limiti durante lo streaming', async (t) => {
  const w = base.make({ loader: 'fabric', name: 'Manifest' }),
    jar = Buffer.from('contenuto della mod');
  const manifest = {
    dependencies: { minecraft: w.version, 'fabric-loader': '0.16.0' },
    files: [
      {
        path: 'mods/ok.jar',
        downloads: ['https://cdn.modrinth.com/x'],
        hashes: { sha512: crypto.createHash('sha512').update(jar).digest('hex') },
      },
    ],
  };
  const info = { kind: 'modpack', name: 'test.mrpack' };
  const pack = () =>
    input({ 'modrinth.index.json': JSON.stringify(manifest), 'overrides/config/settings.txt': 'override' });
  let size = 10 * GB;
  t.mock.method(
    global,
    'fetch',
    async () => new Response(jar, { headers: { 'content-length': String(size) } }),
  );
  await assert.rejects(content.install(w, info, await pack()), /10 GB/);
  size = jar.length;
  await content.install(w, info, await pack());
  assert.deepEqual(fs.readFileSync(path.join(base.dir(w.id), 'mods', 'ok.jar')), jar);
  const dest = path.join(home, 'other.jar');
  size = 2;
  await assert.rejects(base.download('https://edge.forgecdn.net/file', dest, '', 'sha1', 3, true), /10 GB/);
  assert.equal(fs.existsSync(dest), false);
});
test('I banner personalizzati restano dopo il riavvio anche senza risorse incluse', async () => {
  const data = path.join(home, 'Dati'),
    none = path.join(home, 'empty');
  const library = art.library(data, none);
  const img = Buffer.from('89504e470d0a1a0a00000000', 'hex');
  await library.put('miku', Readable.from(img));
  assert.equal(art.library(data, none).get('miku').image, 'data:image/png;base64,' + img.toString('base64'));
  await assert.rejects(library.put('../miku', Readable.from(img)));
  await assert.rejects(library.put('miku', Readable.from(Buffer.from('not-an-image'))));
  await assert.rejects(library.put('miku', Readable.from(Buffer.alloc(2 * 1024 ** 2 + 1))));
  assert.equal(library.info().miku.custom, true);
  library.reset('miku');
  assert.equal(art.library(data, none).get('miku'), null);
});
test('Aggiornamenti solo dal repository ufficiale, senza downgrade e con verifica SHA-256', async (t) => {
  assert.equal(updates.newer('v1.10.0', '1.9.9'), true);
  assert.equal(updates.newer('v1.1.0'), false);
  assert.equal(updates.newer('v' + updates.version), false);
  assert.throws(() => updates.newer('v1.2.0/../'));
  const bytes = Buffer.from('MZtest'),
    digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const a = {
    name: 'Kumo.exe',
    browser_download_url: 'https://github.com/Kyoma0oin/Kumo-MC/releases/download/v99.2.0/Kumo.exe',
    size: bytes.length,
    digest: 'sha256:' + digest,
  };
  const release = { tag_name: 'v99.2.0', assets: [a] };
  assert.throws(() => updates.asset({ ...release, draft: true }));
  assert.throws(() => updates.asset({ ...release, assets: [{ ...a, digest: '' }] }));
  assert.throws(() =>
    updates.asset({
      ...release,
      assets: [{ ...a, browser_download_url: 'https://elsewhere.test/Kumo.exe' }],
    }),
  );
  const info = updates.asset(release);
  t.mock.method(global, 'fetch', async () => new Response(bytes));
  await assert.rejects(updates.download({ ...info, hash: 'invalid' }));
  assert.deepEqual(await updates.download(info), bytes);
  const old = path.join(home, 'Kumo.exe'),
    next = path.join(home, 'Kumo.tmp');
  fs.writeFileSync(old, 'old');
  fs.writeFileSync(next, bytes);
  assert.throws(() => updates.replace(old, next, 'wrong'));
  assert.equal(fs.readFileSync(old, 'utf8'), 'old');
  const backup = updates.replace(old, next, digest);
  assert.equal(fs.readFileSync(backup, 'utf8'), 'old');
  assert.deepEqual(fs.readFileSync(old), bytes);
});
