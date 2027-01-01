'use strict';
const {
  fs,
  path,
  join,
  root,
  crypto,
  ensure,
  dir,
  check,
  save,
  db,
  persist,
  generated,
  validate,
  json,
  download,
} = require('./base');
const { log, mc } = require('./server');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl'),
  yazl = require('yazl');
const classes = { mod: 6, modpack: 4471, resourcepack: 12, datapack: 6945, map: 17 };
const folders = { mod: 'mods', datapack: 'world/datapacks', resourcepack: 'resourcepacks' };
const query = (o) => new URLSearchParams(o).toString();
let key = process.env.CURSEFORGE_API_KEY || '';
function setKey(k) {
  check(typeof k === 'string' && k.length < 512 && !/[\r\n]/.test(k), 'Chiave non valida');
  key = k.trim();
}
async function cf(p) {
  check(key, 'Configura la chiave API CurseForge o apri il sito');
  return (await json('https://api.curseforge.com/v1/' + p, { 'x-api-key': key })).data;
}
const mod = 'https://api.modrinth.com/v2/';
async function search(w, { kind, q, source }) {
  check(Object.hasOwn(classes, kind) && typeof q === 'string' && q.length <= 100, 'Ricerca non valida');
  if (source === 'cf') {
    const data = await cf(
      'mods/search?' +
        query({
          gameId: 432,
          classId: classes[kind],
          searchFilter: q,
          pageSize: 24,
          gameVersion: w.version,
          ...(kind === 'mod' && w.loader !== 'vanilla'
            ? { modLoaderType: { forge: 1, fabric: 4, neoforge: 6 }[w.loader] }
            : {}),
        }),
    );
    return data.map((r) => ({
      id: r.id,
      title: r.name,
      desc: r.summary,
      icon: r.logo?.thumbnailUrl,
      downloads: r.downloadCount,
      url: r.links?.websiteUrl,
    }));
  }
  check(kind !== 'map', 'Per le mappe usa CurseForge o Planet Minecraft');
  const facets = [['versions:' + w.version], ['project_type:' + (kind === 'datapack' ? 'mod' : kind)]];
  if (kind === 'datapack') facets.push(['categories:datapack']);
  if (kind === 'mod' && w.loader !== 'vanilla') facets.push(['categories:' + w.loader]);
  const data = await json(mod + 'search?' + query({ query: q, limit: 24, facets: JSON.stringify(facets) }));
  return data.hits.map((r) => ({
    id: r.project_id,
    title: r.title,
    desc: r.description,
    icon: r.icon_url,
    downloads: r.downloads,
    url: 'https://modrinth.com/' + kind + '/' + r.slug,
    clientOnly: r.server_side === 'unsupported' && kind === 'mod',
  }));
}
function safe(rel) {
  check(
    typeof rel === 'string' &&
      rel.length < 220 &&
      rel
        .split('/')
        .every(
          (s) =>
            s &&
            s !== '.' &&
            s !== '..' &&
            !/[. ]$|[\\<>:"|?*\x00-\x1f]|^(?:con|nul|aux|prn|com\d|lpt\d)(?:\.|$)/i.test(s),
        ),
    'Percorso non sicuro in un file',
  );
  return rel;
}
const baseName = (name) => {
  check(safe(name) && !name.includes('/'), 'Nome file non valido');
  return name;
};
async function cfFile(id, fileId, w, kind) {
  check(/^\d+$/.test(String(id)), 'Progetto non valido');
  let f = fileId
    ? await cf('mods/' + id + '/files/' + fileId)
    : (
        await cf(
          'mods/' +
            id +
            '/files?' +
            query({
              gameVersion: w.version,
              pageSize: 20,
              ...(kind === 'mod'
                ? { modLoaderType: { forge: 1, fabric: 4, neoforge: 6 }[w.loader] || 0 }
                : {}),
            }),
        )
      )[0];
  check(f, 'Nessuna versione compatibile');
  if (kind === 'modpack' && f.serverPackFileId) f = await cf('mods/' + id + '/files/' + f.serverPackFileId);
  const url = f.downloadUrl || (await cf('mods/' + id + '/files/' + f.id + '/download-url'));
  check(url, 'Download automatico non consentito dall’autore. Apri il sito.');
  const hash = f.hashes?.find((x) => x.algo === 1)?.value;
  return { name: baseName(f.fileName), url, hash, algo: 'sha1' };
}
async function resolve(w, { source, project, kind }) {
  check(Object.hasOwn(classes, kind) && /^[a-zA-Z0-9]+$/.test(String(project)), 'ID progetto non valido');
  check(
    kind !== 'mod' || w.loader !== 'vanilla',
    'Seleziona un loader nelle impostazioni prima di aggiungere mod',
  );
  if (source === 'cf') return cfFile(project, null, w, kind);
  const params = { game_versions: JSON.stringify([w.version]) };
  if (['datapack', 'mod'].includes(kind)) params.loaders = JSON.stringify([kind === 'mod' ? w.loader : kind]);
  const versions = await json(mod + 'project/' + project + '/version?' + query(params));
  const v = versions.find((x) => x.version_type === 'release') || versions[0];
  check(v, 'Nessuna versione per questo loader e Minecraft');
  if (kind === 'mod')
    check(
      !['client_only', 'client_only_server_optional', 'singleplayer_only'].includes(v.environment),
      'Questa mod è destinata al client.',
    );
  const f = v.files.find((x) => x.primary) || v.files[0];
  return {
    name: baseName(f.filename),
    url: f.url,
    hash: f.hashes.sha512,
    algo: 'sha512',
    deps: v.dependencies
      .filter((d) => d.dependency_type === 'required' && d.project_id)
      .map((d) => d.project_id),
  };
}
const GB = 1024 ** 3;
const PACK_LIMIT = 10 * GB;
const uploadLimit = (kind) => (kind === 'modpack' ? PACK_LIMIT : GB);
function checkSize(actual, limit) {
  check(
    Number.isSafeInteger(actual) && actual >= 0 && actual <= limit,
    'Limite di ' + limit / GB + ' GB superato',
  );
}
async function unzip(src, stage, limit) {
  const z = await new Promise((ok, bad) =>
    yauzl.open(src, { lazyEntries: true, strictFileNames: true }, (e, z) => (e ? bad(e) : ok(z))),
  );
  let size = 0,
    count = 0;
  try {
    await new Promise((ok, bad) => {
      z.on('error', bad)
        .on('end', ok)
        .on('entry', (entry) => {
          (async () => {
            check(++count < 50000, 'Archivio con troppi file');
            if (!entry.fileName.endsWith('/')) {
              size += entry.uncompressedSize;
              checkSize(size, limit);
              const p = join(stage, safe(entry.fileName));
              ensure(path.dirname(p));
              const stream = await new Promise((res, rej) =>
                z.openReadStream(entry, (err, s) => (err ? rej(err) : res(s))),
              );
              await pipeline(stream, fs.createWriteStream(p, { flags: 'wx' }));
            }
            z.readEntry();
          })().catch(bad);
        });
      z.readEntry();
    });
  } finally {
    z.close();
  }
  return size;
}
function tree(folder, pre = '') {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((d) => {
    if (d.isSymbolicLink()) return [];
    return d.isDirectory() ? tree(join(folder, d.name), pre + d.name + '/') : [pre + d.name];
  });
}
async function backup(w) {
  const folder = dir(w.id),
    dest = ensure(join(root, 'backup', w.id)),
    name = new Date().toISOString().replaceAll(':', '-') + '.zip';
  const zip = new yazl.ZipFile();
  const done = pipeline(zip.outputStream, fs.createWriteStream(join(dest, name + '.part'), { flags: 'wx' }));
  zip.addBuffer(Buffer.from(JSON.stringify(w, null, 2)), 'profilo.json');
  for (const f of tree(folder))
    if (
      !/^(logs|libraries|versions|cache|\.fabric|\.cache|crash-reports)\/|^(server|installer|fabric-server-launch)\.jar$|^kumo-runtime\.json$/.test(
        f,
      )
    )
      zip.addFile(join(folder, f), f);
  zip.end();
  await done;
  fs.renameSync(join(dest, name + '.part'), join(dest, name));
  log(w, 'Backup salvato • ' + name);
  return name;
}
const allowed = (f) =>
  /^(mods|config|defaultconfigs|kubejs|scripts|resourcepacks|global_packs|world\/datapacks)\//.test(f) &&
  !/\.(bat|cmd|ps1|exe|dll|vbs|lnk|com|msi|scr|reg|url|hta|sh)$/i.test(f);
function readManifest(file) {
  check(fs.statSync(file).size <= 16 * 1024 ** 2, 'Manifest del modpack troppo grande');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
async function pack(w, stage, ready, total) {
  let a = join(stage, 'modrinth.index.json'),
    c = join(stage, 'manifest.json'),
    tasks = [],
    v,
    loader,
    build,
    skipped = 0;
  if (fs.existsSync(a)) {
    const index = readManifest(a);
    v = index.dependencies.minecraft;
    for (const [k, l] of [
      ['forge', 'forge'],
      ['fabric-loader', 'fabric'],
      ['neoforge', 'neoforge'],
    ])
      if (index.dependencies[k]) {
        loader = l;
        build = index.dependencies[k];
      }
    for (const f of index.files) {
      if (f.env?.server === 'unsupported' || !allowed(safe(f.path))) {
        skipped++;
        continue;
      }
      const url = f.downloads.find((s) => new URL(s).hostname === 'cdn.modrinth.com');
      check(
        url && f.hashes.sha512,
        'File esterno non supportato • ' + f.path + '. Prova il pacchetto server ZIP.',
      );
      tasks.push(async (remaining) =>
        download(url, join(ready, f.path), f.hashes.sha512, 'sha512', remaining, true),
      );
    }
  } else if (fs.existsSync(c)) {
    const manifest = readManifest(c);
    v = manifest.minecraft.version;
    const ml = manifest.minecraft.modLoaders.find((l) => l.primary) || manifest.minecraft.modLoaders[0];
    if (ml) {
      const mat = /^(fabric|neoforge|forge)-(.+)$/.exec(ml.id);
      check(mat, 'Loader non supportato');
      [, loader, build] = mat;
    }
    for (const f of manifest.files.filter((f) => f.required !== false)) {
      check(Number.isInteger(f.projectID) && Number.isInteger(f.fileID), 'ID CurseForge non valido');
      tasks.push(async (remaining) => {
        let file = await cfFile(f.projectID, f.fileID, w, 'mod');
        check(file.name.endsWith('.jar'), 'File CurseForge diverso da una mod. Usa il pacchetto server ZIP.');
        return download(file.url, join(ready, 'mods', file.name), file.hash, 'sha1', remaining, true);
      });
    }
  } else {
    const first = tree(stage).find((f) => /(^|\/)mods\/[^/]+\.jar$/i.test(f));
    check(first, 'Serve un archivio server con cartella mods, un .mrpack o un manifest CurseForge.');
    stage = join(stage, first.slice(0, first.lastIndexOf('mods/')));
  }
  if (v) check(v === w.version, 'Il pacchetto richiede Minecraft ' + v);
  if (loader) check(loader === w.loader, 'Il pacchetto richiede ' + loader);
  check(w.loader !== 'vanilla', 'Seleziona il loader del pacchetto prima di importarlo');
  if (build) validate({ ...w, loaderVersion: build });
  check(tasks.length <= 1500, 'Il pacchetto ha troppi componenti');
  for (const [i, t] of tasks.entries()) {
    log(w, 'Modpack • ' + (i + 1) + ' di ' + tasks.length);
    total += await t(PACK_LIMIT - total);
    checkSize(total, PACK_LIMIT);
  }
  for (const folder of [stage, join(stage, 'overrides'), join(stage, 'server-overrides')]) {
    for (const f of tree(folder))
      if (allowed(f)) {
        const p = join(ready, safe(f));
        ensure(path.dirname(p));
        fs.renameSync(join(folder, f), p);
      }
  }
  const files = tree(ready);
  check(files.length, 'Il pacchetto non contiene file server compatibili');
  await backup(w);
  for (const f of files) {
    let p = join(dir(w.id), f);
    ensure(path.dirname(p));
    fs.renameSync(join(ready, f), p);
  }
  if (build) {
    w.loaderVersion = build;
    persist();
  }
  return (
    files.length +
    ' file importati. ' +
    skipped +
    ' esclusi. Controlla eventuali mod solo client e dipendenze.'
  );
}
async function install(w, b, stream) {
  const tmp = fs.mkdtempSync(join(root, 'temp-')),
    kind = b.kind;
  try {
    check(Object.hasOwn(classes, kind), 'Categoria non valida');
    const src = join(tmp, 'input'),
      stage = ensure(join(tmp, 'unpacked'));
    let name = b.name,
      info;
    if (stream) {
      baseName(name);
      const length = Number(stream.headers['content-length']);
      const limit = uploadLimit(kind);
      checkSize(length, limit);
      let actual = 0;
      await pipeline(
        stream,
        async function* (chunks) {
          for await (const chunk of chunks) {
            actual += chunk.length;
            checkSize(actual, limit);
            check(actual <= length, 'Dimensione file non valida');
            yield chunk;
          }
        },
        fs.createWriteStream(src),
      );
      check(actual === length, 'Trasferimento incompleto');
    } else {
      info = await resolve(w, b);
      name = info.name;
      log(w, 'Scarico ' + name);
      await download(info.url, src, info.hash, info.algo, uploadLimit(kind), kind === 'modpack');
    }
    check(
      name.toLowerCase().endsWith(kind === 'mod' ? '.jar' : '.zip') ||
        (kind === 'modpack' && name.endsWith('.mrpack')),
      'Formato non valido per la categoria',
    );
    const fd = fs.openSync(src, 'r'),
      magic = Buffer.alloc(4);
    fs.readSync(fd, magic);
    fs.closeSync(fd);
    check(magic.readUInt32LE() === 0x04034b50, 'File JAR/ZIP non riconosciuto');
    let msg;
    if (kind === 'map' || kind === 'modpack') {
      log(w, 'Estrazione di ' + name);
      const extracted = await unzip(src, stage, kind === 'modpack' ? PACK_LIMIT : 4 * GB);
      fs.unlinkSync(src);
      if (kind === 'map') {
        const maps = tree(stage)
          .filter((p) => /(^|\/)level\.dat$/.test(p))
          .sort((a, b) => a.length - b.length);
        check(maps.length, 'Nessun level.dat nella mappa Java');
        const folder = join(dir(w.id), 'world');
        if (fs.existsSync(folder)) {
          await backup(w);
          fs.renameSync(folder, join(dir(w.id), 'mappa-precedente-' + Date.now()));
        }
        fs.renameSync(path.dirname(join(stage, maps[0])), folder);
        msg = 'Mappa importata. Mantieni la versione di gioco originale.';
      } else msg = await pack(w, stage, ensure(join(tmp, 'ready')), extracted);
    } else {
      check(kind !== 'mod' || w.loader !== 'vanilla', 'Serve Fabric, Forge o NeoForge');
      const dest = join(ensure(join(dir(w.id), folders[kind])), baseName(name));
      check(!fs.existsSync(dest), 'File già presente');
      fs.renameSync(src, dest);
      if (kind === 'resourcepack' && info) {
        w.resource = info.url;
        w.hash = crypto.createHash('sha1').update(fs.readFileSync(dest)).digest('hex');
        persist();
      }
      msg =
        kind === 'resourcepack'
          ? info
            ? 'Pacchetto impostato per i giocatori.'
            : 'Pacchetto salvato. Copialo nel client dalla scheda Installati.'
          : name + ' aggiunto.';
      if (info?.deps?.length)
        msg += ' Controlla le dipendenze richieste su Modrinth: ' + info.deps.join(', ');
    }
    log(w, msg);
    return msg;
  } finally {
    fs.rmSync(tmp, { force: true, recursive: true });
  }
}
function installed(w) {
  return Object.entries(folders).flatMap(([kind, sub]) => {
    const folder = join(dir(w.id), sub);
    if (!fs.existsSync(folder)) return [];
    return fs
      .readdirSync(folder, { withFileTypes: true })
      .filter((x) => x.isFile() && /\.(jar|zip)(\.disabled)?$/i.test(x.name))
      .map((x) => ({ kind, name: x.name }));
  });
}
function fileAction(w, b) {
  check(
    installed(w).some((f) => f.kind === b.kind && f.name === b.name),
    'File non trovato',
  );
  const p = join(dir(w.id), folders[b.kind], baseName(b.name));
  if (b.action === 'copy') {
    check(b.kind === 'resourcepack' && b.name.endsWith('.zip'), 'Seleziona un pacchetto risorse attivo');
    fs.copyFileSync(p, join(ensure(join(mc, 'resourcepacks')), b.name), fs.constants.COPYFILE_EXCL);
    return;
  }
  const next = p.endsWith('.disabled') ? p.slice(0, -9) : p + '.disabled';
  check(!fs.existsSync(next), 'Destinazione occupata');
  fs.renameSync(p, next);
  if (
    b.kind === 'resourcepack' &&
    w.hash &&
    crypto.createHash('sha1').update(fs.readFileSync(next)).digest('hex') === w.hash
  ) {
    w.resource = '';
    w.hash = '';
    w.requirePack = false;
    persist();
  }
}
module.exports = {
  uploadLimit,
  checkSize,
  setKey,
  hasKey: () => !!key,
  search,
  resolve,
  install,
  backup,
  installed,
  fileAction,
  safe,
};
