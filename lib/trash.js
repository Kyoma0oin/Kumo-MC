'use strict';
const { fs, join, crypto, root, db, find, dir, check, persist } = require('./base');
const server = require('./server');
const bin = join(root, 'cestino');
const worlds = join(root, 'mondi');
const pending = new Set();
const uuid = (id) => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false, bigint: true });
function folder(p, create = false) {
  if (create && !stat(p)) fs.mkdirSync(p);
  const st = stat(p);
  check(st?.isDirectory() && !st.isSymbolicLink(), 'Cartella mancante o collegamento non consentito.');
  return st;
}
function target(w, kind) {
  check(uuid(w.id) && ['world', 'server'].includes(kind), 'Elemento non valido.');
  folder(worlds);
  folder(dir(w.id));
  return kind === 'world' ? join(dir(w.id), 'world') : dir(w.id);
}
// Tie confirmation to the selected profile and map, even with multiple clients.
function stamp(w, kind) {
  const st = folder(target(w, kind));
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        kind,
        w.id,
        w.name,
        w.port,
        w.version,
        w.loader,
        String(st.ino),
        String(st.birthtimeNs),
      ]),
    )
    .digest('hex');
}
function choices(w) {
  const result = {};
  for (const kind of ['server', 'world']) {
    try {
      result[kind] = stamp(w, kind);
    } catch {
      /* Missing or linked folder. */
    }
  }
  return result;
}
const items = () => db.trash || [];
function list() {
  return items().map(({ key, kind, at, profile: w, discarding }) => ({
    key,
    kind,
    at,
    id: w.id,
    name: w.name,
    port: w.port,
    version: w.version,
    loader: w.loader,
    discarding: !!discarding,
    busy: pending.has(key),
  }));
}
function entry(key) {
  const item = items().find((i) => i.key === key);
  check(
    uuid(key) && item && uuid(item.profile.id) && ['server', 'world'].includes(item.kind),
    'Elemento non trovato nel cestino.',
  );
  check(!pending.has(key), 'Eliminazione già in corso.');
  folder(bin);
  return item;
}
// The rename and the catalog update run in the same event-loop turn.
// If the atomic database write fails, put both the folder and the list back.
function move(from, to, profiles, trash) {
  check(!stat(to), 'La destinazione contiene già dei file. Nessun dato è stato sovrascritto.');
  const before = { worlds: db.worlds, trash: db.trash };
  fs.renameSync(from, to);
  db.worlds = profiles;
  db.trash = trash;
  try {
    persist();
  } catch (err) {
    Object.assign(db, before);
    fs.renameSync(to, from);
    throw err;
  }
}
function remove(id, kind, confirmation) {
  check(!require('./update').busy(), 'Aggiornamento in corso.');
  const w = find(id);
  server.idle(w);
  check(confirmation === stamp(w, kind), 'Selezione cambiata. Riapri la conferma.');
  folder(bin, true);
  const key = crypto.randomUUID();
  const item = { key, kind, at: Date.now(), profile: { ...w } };
  const profiles = kind === 'server' ? db.worlds.filter((x) => x.id !== w.id) : db.worlds;
  move(target(w, kind), join(bin, key), profiles, [item, ...items()]);
  server.forget(w);
  return key;
}
function restore(key) {
  const item = entry(key);
  check(!item.discarding, 'Eliminazione definitiva già avviata. Riprova a eliminare questo elemento.');
  const w = item.profile,
    owner = db.worlds.find((x) => x.id === w.id);
  const from = join(bin, key);
  folder(from);
  folder(worlds, true);
  let to = dir(w.id),
    profiles = db.worlds;
  if (item.kind === 'server') {
    check(!owner, 'Esiste già un server con questo identificativo.');
    profiles = [...profiles, w];
  } else {
    check(owner, 'Ripristina prima il server corrispondente.');
    server.idle(owner);
    to = target(owner, 'world');
    check(!stat(to), 'Il server ha già una mappa. Spostala nel cestino prima di ripristinare questa.');
    check(
      w.version === owner.version && w.loader === owner.loader,
      'Prima reimposta la versione e il software del server indicati nel cestino.',
    );
    profiles = profiles.map((x) =>
      x === owner ? { ...owner, seed: w.seed, biome: w.biome, type: w.type, structures: w.structures } : x,
    );
  }
  move(
    from,
    to,
    profiles,
    items().filter((x) => x !== item),
  );
  server.forget(w);
  return w.id;
}
async function purge(key, name) {
  const item = entry(key);
  check(name === item.profile.name, 'Scrivi il nome esatto per confermare.');
  if (item.kind === 'server')
    check(
      !items().some((x) => x.kind === 'world' && x.profile.id === item.profile.id),
      'Nel cestino ci sono anche mappe di questo server. Ripristina il server o elimina prima quelle mappe.',
    );
  const path = join(bin, key);
  const exists = stat(path);
  if (exists) folder(path);
  else check(item.discarding, 'Cartella non trovata.');
  // Never offer a half-erased tree for recovery, including after a restart.
  if (!item.discarding) {
    item.discarding = true;
    try {
      persist();
    } catch (err) {
      delete item.discarding;
      throw err;
    }
  }
  pending.add(key);
  try {
    if (exists) await fs.promises.rm(path, { recursive: true, maxRetries: 2 });
    const old = db.trash;
    db.trash = old.filter((x) => x !== item);
    try {
      persist();
    } catch (err) {
      db.trash = old;
      throw err;
    }
  } finally {
    pending.delete(key);
  }
}
module.exports = { choices, list, remove, restore, purge, busy: () => pending.size > 0 };
