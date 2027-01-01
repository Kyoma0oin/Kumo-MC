'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const { join } = require('node:path');
const fs = require('node:fs');
const root = fs.mkdtempSync(join(os.tmpdir(), 'kumo-trash-'));
process.env.KUMO_HOME = root;
const { db, find, make, ensure, dir, generated, persist } = require('../lib/base');
const game = require('../lib/server');
const trash = require('../lib/trash');
const disk = () => JSON.parse(fs.readFileSync(join(root, 'kumo.json'), 'utf8'));
const remove = (w, kind) => trash.remove(w.id, kind, trash.choices(w)[kind]);
const save = (w, text) => {
  const world = ensure(join(dir(w.id), 'world'));
  fs.writeFileSync(join(world, 'level.dat'), text);
  fs.writeFileSync(join(ensure(join(world, 'playerdata')), 'user.dat'), text);
};
test.after(() => fs.rmSync(root, { recursive: true, force: true }));
test('Ultimo server eliminato, cestino persistente e ripristino senza perdere il profilo', () => {
  const w = db.worlds[0];
  assert.equal(trash.choices(w).world, undefined);
  const key = remove(w, 'server');
  assert.equal(db.worlds.length, 0);
  assert.equal(disk().trash[0].key, key);
  assert.equal(fs.existsSync(dir(w.id)), false);
  assert.equal(trash.restore(key), w.id);
  assert.deepEqual(find(w.id), w);
  assert.deepEqual(disk().trash, []);
});
test('Mondo e server separati, ripristino senza sovrascrittura e backup conservati', async () => {
  const w = make({ name: 'Bosco', seed: '19', loader: 'fabric' });
  const other = make({ name: 'Bosco', port: 25572 });
  save(w, 'prima');
  save(other, 'vicino');
  const mod = join(ensure(join(dir(w.id), 'mods')), 'test.jar');
  const zip = join(ensure(join(root, 'backup', w.id)), 'test.zip');
  fs.writeFileSync(mod, 'mod');
  fs.writeFileSync(zip, 'backup');
  const old = trash.choices(w).world;
  const map = remove(w, 'world');
  assert.ok(!generated(w));
  assert.equal(fs.readFileSync(mod, 'utf8'), 'mod');
  w.seed = '20';
  save(w, 'seconda');
  assert.throws(() => trash.remove(w.id, 'world', old), /cambiata/);
  assert.throws(() => trash.restore(map), /già una mappa/);
  const second = remove(w, 'world');
  const server = remove(w, 'server');
  assert.throws(() => trash.restore(map), /prima il server/);
  await assert.rejects(trash.purge(server, w.name), /mappe/);
  assert.equal(trash.restore(server), w.id);
  trash.restore(map);
  assert.equal(find(w.id).seed, '19');
  assert.equal(fs.readFileSync(join(dir(w.id), 'world', 'playerdata', 'user.dat'), 'utf8'), 'prima');
  await trash.purge(second, w.name);
  const key = remove(w, 'server');
  await assert.rejects(trash.purge(key, 'nome errato'), /nome esatto/);
  await trash.purge(key, w.name);
  assert.ok(!fs.existsSync(join(root, 'cestino', key)));
  assert.equal(fs.readFileSync(zip, 'utf8'), 'backup');
  assert.equal(fs.readFileSync(join(dir(other.id), 'world', 'level.dat'), 'utf8'), 'vicino');
  assert.throws(() => trash.restore(key));
});
test('Blocca accessi fuori dal cestino, server in uso e richieste senza conferma', async () => {
  const w = make({ name: 'Nord' });
  save(w, 'valle');
  for (const status of ['busy', 'starting', 'on', 'stopping']) {
    game.state(w).status = status;
    for (const kind of ['server', 'world']) assert.throws(() => remove(w, kind), /arresta/);
  }
  game.state(w).status = 'off';
  assert.throws(() => trash.remove(w.id, 'world', trash.choices(w).server));
  assert.throws(() => trash.remove(w.id, 'server'));
  assert.throws(() => remove(w, '../../backup'));
  assert.throws(() => trash.restore('../mondi'));
  await assert.rejects(trash.purge('../mondi', w.name));
  assert.ok(generated(w));
  const key = remove(w, 'world');
  game.state(w).status = 'on';
  assert.throws(() => trash.restore(key), /arresta/);
  game.state(w).status = 'off';
  trash.restore(key);
});
test('Un errore di scrittura annulla lo spostamento del server', () => {
  const w = make({ name: 'Salvato' });
  save(w, 'intatto');
  const rename = fs.renameSync;
  fs.renameSync = (a, b) => {
    if (b === join(root, 'kumo.json')) throw Error('errore simulato');
    return rename(a, b);
  };
  try {
    assert.throws(() => remove(w, 'server'), /simulato/);
  } finally {
    fs.renameSync = rename;
  }
  assert.ok(generated(w));
  assert.equal(find(w.id), w);
  assert.equal(trash.list().length, 0);
  persist();
});
test('Una cartella collegata non viene spostata e i file esterni restano intatti', async () => {
  const w = make({ name: 'Collegamento' });
  const other = ensure(join(root, 'fuori'));
  fs.writeFileSync(join(other, 'prova.txt'), 'ok');
  fs.symlinkSync(other, join(dir(w.id), 'world'), 'junction');
  assert.ok(!trash.choices(w).world);
  assert.throws(() => remove(w, 'world'));
  const key = remove(w, 'server');
  await trash.purge(key, w.name);
  assert.equal(fs.readFileSync(join(other, 'prova.txt'), 'utf8'), 'ok');
});
