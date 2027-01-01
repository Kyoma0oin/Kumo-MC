'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto');
const { join } = path;
const root = process.env.KUMO_HOME || join(process.env.LOCALAPPDATA || os.homedir(), 'Kumo', 'Dati');
const ensure = (p) => (fs.mkdirSync(p, { recursive: true }), p);
const dir = (id) => join(root, 'mondi', id);
const file = join(ensure(root), 'kumo.json');
function check(ok, msg) {
  if (!ok) throw new Error(msg);
}
function save(p, value) {
  const tmp = p + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(
    tmp,
    typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 2),
  );
  fs.renameSync(tmp, p);
}
const defaults = {
  name: 'Baia di Luna',
  version: '1.21.1',
  loader: 'vanilla',
  loaderVersion: '',
  ram: 3072,
  port: 25565,
  max: 10,
  seed: '',
  type: 'normal',
  biome: 'plains',
  mode: 'survival',
  difficulty: 'normal',
  spawn: 16,
  view: 10,
  simulation: 8,
  lan: false,
  online: true,
  pvp: true,
  whitelist: false,
  hardcore: false,
  flight: false,
  forceMode: false,
  commandBlocks: false,
  structures: true,
  daylight: true,
  weather: true,
  inventory: false,
  grief: true,
  mobs: true,
  regen: true,
  advances: true,
  sleep: 100,
  tick: 3,
  idle: 0,
  motd: '',
  resource: '',
  hash: '',
  requirePack: false,
};
const ranges = {
  ram: [1024, 65536],
  port: [1024, 65535],
  max: [1, 1000],
  spawn: [0, 10000],
  view: [3, 32],
  simulation: [3, 32],
  sleep: [0, 100],
  tick: [0, 1000],
  idle: [0, 1440],
};
const enums = {
  loader: ['vanilla', 'fabric', 'forge', 'neoforge'],
  type: ['normal', 'flat', 'large_biomes', 'amplified', 'single'],
  mode: ['survival', 'creative', 'adventure', 'spectator'],
  difficulty: ['peaceful', 'easy', 'normal', 'hard'],
};
const versions = /^(1\.(?:18|19|20|21)|2[6-9]\.\d{1,2})(?:\.\d{1,2})?$/;
function validate(input) {
  let w = {};
  for (let [k, d] of Object.entries(defaults)) {
    let v = input[k] ?? d;
    check(typeof v === typeof d, 'Valore non valido per ' + k);
    if (typeof d === 'string') {
      v = v.trim();
      check(
        !/[\x00-\x1f]/.test(v) && v.length <= (k === 'resource' ? 1024 : k === 'name' ? 48 : 128),
        'Controlla ' + k,
      );
    }
    if (ranges[k])
      check(
        Number.isInteger(v) && v >= ranges[k][0] && v <= ranges[k][1],
        k + ' deve essere tra ' + ranges[k].join(' e '),
      );
    if (enums[k]) check(enums[k].includes(v), 'Scelta non valida per ' + k);
    w[k] = v;
  }
  check(w.name, 'Scegli un nome per il mondo');
  check(versions.test(w.version), 'Scegli una versione stabile da Minecraft 1.18');
  check(/^[a-z0-9_]{2,64}$/.test(w.biome), 'Bioma non valido');
  if (['single', 'flat'].includes(w.type)) {
    const since = { mangrove_swamp: '1.19', cherry_grove: '1.20', pale_garden: '1.21.4' }[w.biome];
    if (typeof since === 'string')
      check(
        w.version.localeCompare(since, 'en', { numeric: true }) >= 0,
        'Questo bioma richiede Minecraft ' + since + ' o successivo',
      );
  }
  check(
    !w.loaderVersion || /^\d+(?:[.-][\w]+){1,6}$/.test(w.loaderVersion),
    'Versione del loader non valida',
  );
  check(
    w.loader !== 'neoforge' || !/^1\.(18|19|20(?:\.1)?)$/.test(w.version),
    'Per NeoForge scegli 1.20.2 o successiva',
  );
  check(!w.resource || /^https:\/\/[^\s]+$/i.test(w.resource), 'Serve un link HTTPS diretto al pacchetto');
  check(!w.hash || /^[a-f0-9]{40}$/i.test(w.hash), 'Il codice SHA-1 deve contenere 40 cifre esadecimali');
  check(!w.requirePack || w.resource, 'Inserisci il link del pacchetto obbligatorio');
  check(![17435, 17436, 17437].includes(w.port), 'Porta riservata a Kumo');
  return w;
}
const db = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, 'utf8'))
  : { worlds: [], theme: 'miku', eula: false, sound: true };
function persist() {
  save(file, db);
}
function make(input) {
  const w = { ...validate(input), id: crypto.randomUUID() };
  ensure(dir(w.id));
  db.worlds.push(w);
  persist();
  return w;
}
if (!fs.existsSync(file)) make(defaults);
function ips() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter(
      (i) =>
        i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
    )
    .map((i) => i.address);
}
function find(id) {
  let w = db.worlds.find((w) => w.id === id);
  check(w, 'Mondo non trovato');
  return w;
}
function generated(w) {
  return fs.existsSync(join(dir(w.id), 'world', 'level.dat'));
}
const modern = (v) => v.localeCompare('1.21.11', 'en', { numeric: true }) >= 0;
function settings(w) {
  const flat = {
    biome: 'minecraft:' + w.biome,
    layers: [
      { block: 'minecraft:bedrock', height: 1 },
      { block: 'minecraft:dirt', height: 2 },
      { block: 'minecraft:grass_block', height: 1 },
    ],
  };
  return {
    'server-ip': w.lan ? '' : '127.0.0.1',
    'server-port': w.port,
    'level-name': 'world',
    'level-seed': w.seed,
    'level-type': 'minecraft:' + (w.type === 'single' ? 'normal' : w.type),
    'generator-settings': w.type === 'flat' ? JSON.stringify(flat) : '{}',
    'generate-structures': w.structures,
    'online-mode': w.online,
    'enforce-secure-profile': w.online,
    'max-players': w.max,
    'spawn-protection': w.spawn,
    'white-list': w.whitelist,
    'enforce-whitelist': w.whitelist,
    'view-distance': w.view,
    'simulation-distance': w.simulation,
    'player-idle-timeout': w.idle,
    motd: w.motd || w.name,
    gamemode: w.mode,
    difficulty: w.difficulty,
    hardcore: w.hardcore,
    'force-gamemode': w.forceMode,
    'allow-flight': w.flight,
    pvp: w.pvp,
    'enable-command-block': w.commandBlocks,
    'enable-rcon': false,
    'enable-query': false,
    'resource-pack': w.resource,
    'resource-pack-sha1': w.hash,
    'require-resource-pack': w.requirePack,
  };
}
function properties(w) {
  const p = join(dir(w.id), 'server.properties'),
    props = settings(w);
  const rest = fs.existsSync(p)
    ? fs
        .readFileSync(p, 'utf8')
        .split(/\r?\n/)
        .filter((s) => s.trim() && !s.startsWith('#') && !Object.hasOwn(props, s.split(/[=:]/)[0].trim()))
    : [];
  const esc = (x) =>
    String(x)
      .replace(/\\/g, '\\\\')
      .replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  save(p, [...rest, ...Object.entries(props).map(([k, v]) => k + '=' + esc(v))].join('\n') + '\n');
  if (!generated(w)) {
    const pack = join(dir(w.id), 'world', 'datapacks', 'kumo_biome');
    if (w.type === 'single') {
      const v = w.version,
        fmt = v.startsWith('1.18')
          ? v === '1.18.2'
            ? 9
            : 8
          : v.startsWith('1.19')
            ? 10
            : v.startsWith('1.20')
              ? 15
              : 48;
      const c = {
        pack_format: fmt,
        description: 'Kumo • ' + w.biome,
        supported_formats: [fmt, 999],
        min_format: fmt,
        max_format: 999,
      };
      const dim = ensure(join(pack, 'data', 'minecraft', 'dimension'));
      save(join(pack, 'pack.mcmeta'), { pack: c });
      save(join(dim, 'overworld.json'), {
        type: 'minecraft:overworld',
        generator: {
          type: 'minecraft:noise',
          settings: 'minecraft:overworld',
          biome_source: { type: 'minecraft:fixed', biome: 'minecraft:' + w.biome },
        },
      });
      const preset = ensure(join(pack, 'data', 'minecraft', 'worldgen', 'world_preset'));
      if (!v.startsWith('1.18'))
        save(join(preset, 'normal.json'), {
          dimensions: {
            'minecraft:overworld': JSON.parse(fs.readFileSync(join(dim, 'overworld.json'))),
            'minecraft:the_nether': {
              type: 'minecraft:the_nether',
              generator: {
                type: 'minecraft:noise',
                settings: 'minecraft:nether',
                biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:nether' },
              },
            },
            'minecraft:the_end': {
              type: 'minecraft:the_end',
              generator: {
                type: 'minecraft:noise',
                settings: 'minecraft:end',
                biome_source: { type: 'minecraft:the_end' },
              },
            },
          },
        });
    } else if (fs.existsSync(pack)) fs.rmSync(pack, { recursive: true });
  }
}
function rules(w) {
  const keys = {
    daylight: ['doDaylightCycle', 'advance_time'],
    weather: ['doWeatherCycle', 'advance_weather'],
    inventory: ['keepInventory', 'keep_inventory'],
    grief: ['mobGriefing', 'mob_griefing'],
    mobs: ['doMobSpawning', 'spawn_mobs'],
    regen: ['naturalRegeneration', 'natural_health_regeneration'],
    advances: ['announceAdvancements', 'show_advancement_messages'],
    sleep: ['playersSleepingPercentage', 'players_sleeping_percentage'],
    tick: ['randomTickSpeed', 'random_tick_speed'],
  };
  const newer = modern(w.version);
  if (newer) Object.assign(keys, { pvp: ['', 'pvp'], commandBlocks: ['', 'command_blocks_work'] });
  return Object.entries(keys).map(
    ([k, n]) => 'gamerule ' + (newer ? 'minecraft:' + n[1] : n[0]) + ' ' + w[k],
  );
}
const domains = [
  'piston-meta.mojang.com',
  'piston-data.mojang.com',
  'launcher.mojang.com',
  'api.modrinth.com',
  'cdn.modrinth.com',
  'api.curseforge.com',
  'edge.forgecdn.net',
  'media.forgecdn.net',
  'mediafilez.forgecdn.net',
  'mediafiles.forgecdn.net',
  'meta.fabricmc.net',
  'files.minecraftforge.net',
  'maven.minecraftforge.net',
  'maven.neoforged.net',
];
async function request(url, headers = {}, timeout = 180000) {
  for (let i = 0; i < 6; i++) {
    const u = new URL(url);
    check(
      u.protocol === 'https:' && domains.includes(u.hostname) && !u.port,
      'Sito non autorizzato per il download automatico',
    );
    let r;
    try {
      r = await fetch(u, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeout),
        headers: {
          'User-Agent': 'KumoDesktop/1.2.1 (Minecraft local server manager)',
          ...(u.hostname === 'api.curseforge.com' ? headers : {}),
        },
      });
    } catch (e) {
      throw Error('Connessione a ' + u.hostname + ' fallita. ' + (e.cause?.message || e.message));
    }
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      url = new URL(r.headers.get('location'), url);
      await r.body?.cancel();
      continue;
    }
    check(
      r.ok,
      u.hostname +
        ' • HTTP ' +
        r.status +
        (r.status === 403 ? ' • Verifica la chiave o scarica dal sito.' : ''),
    );
    return r;
  }
  throw Error('Troppi reindirizzamenti');
}
async function json(url, h) {
  return (await request(url, h)).json();
}
const manifests = async () =>
  (await json('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')).versions.filter(
    (v) => v.type === 'release' && versions.test(v.id),
  );
async function download(url, to, hash = '', algorithm = 'sha1', limit = 1024 ** 3, pack = false) {
  const tooLarge = pack ? 'Modpack oltre il limite di 10 GB' : 'Download troppo grande';
  check(limit > 0, tooLarge);
  const r = await request(url, {}, pack ? 6 * 3600000 : 180000),
    tmp = to + '.' + crypto.randomUUID() + '.part',
    digest = crypto.createHash(algorithm);
  ensure(path.dirname(to));
  let n = 0;
  if (Number(r.headers.get('content-length')) > limit) {
    await r.body?.cancel();
    throw Error(tooLarge);
  }
  try {
    const { pipeline } = require('node:stream/promises');
    await pipeline(
      r.body,
      async function* (chunks) {
        for await (const chunk of chunks) {
          n += chunk.length;
          check(n <= limit, tooLarge);
          digest.update(chunk);
          yield chunk;
        }
      },
      fs.createWriteStream(tmp, { flags: 'wx' }),
    );
    check(
      n > 0 && (!hash || digest.digest('hex') === hash.toLowerCase()),
      'File incompleto o controllo di integrità fallito',
    );
    fs.renameSync(tmp, to);
    return n;
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
module.exports = {
  fs,
  path,
  join,
  root,
  crypto,
  ensure,
  dir,
  check,
  save,
  defaults,
  validate,
  db,
  persist,
  make,
  ips,
  find,
  generated,
  properties,
  rules,
  json,
  request,
  manifests,
  download,
};
