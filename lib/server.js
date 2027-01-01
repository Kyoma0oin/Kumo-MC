'use strict';
const {
  fs,
  join,
  path,
  root,
  crypto,
  ensure,
  dir,
  check,
  save,
  db,
  persist,
  generated,
  properties,
  rules,
  json,
  request,
  manifests,
  download,
} = require('./base');
const { spawn } = require('node:child_process'),
  os = require('node:os'),
  readline = require('node:readline'),
  net = require('node:net');
const mc = process.env.KUMO_CLIENT || join(process.env.APPDATA || os.homedir(), '.minecraft');
const states = new Map();
const events = new (require('node:events').EventEmitter)();
const operators = require('./operators');
function state(w) {
  if (!states.has(w.id))
    states.set(w.id, { status: 'off', logs: [], players: new Set(), since: 0, child: null });
  return states.get(w.id);
}
function log(w, message) {
  let lines = state(w).logs;
  lines.push([new Date().toTimeString().slice(0, 8), String(message).slice(0, 4000)]);
  if (lines.length > 500) lines.shift();
}
function idle(w) {
  check(
    ['off', 'error'].includes(state(w).status),
    'Prima arresta il server o attendi la fine dell’operazione',
  );
}
async function edit(w, fn) {
  idle(w);
  const s = state(w);
  s.status = 'busy';
  try {
    return await fn();
  } catch (e) {
    log(w, 'Errore • ' + e.message);
    throw e;
  } finally {
    s.status = 'off';
  }
}
const dirs = (p) => {
  try {
    return fs
      .readdirSync(p, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => join(p, d.name));
  } catch {
    return [];
  }
};
function javas() {
  let paths = [
    process.env.JAVA_HOME,
    ...(process.env.PATH || '').split(path.delimiter).map((p) => path.dirname(p)),
  ];
  for (const p of ['Eclipse Adoptium', 'Java', 'Microsoft', 'Zulu', 'BellSoft'])
    paths.push(...dirs(join(process.env.ProgramFiles || 'C:\\Program Files', p)));
  for (const a of dirs(join(mc, 'runtime'))) for (const b of dirs(a)) paths.push(b, ...dirs(b));
  paths.push('C:\\Program Files\\Android\\Android Studio\\jbr');
  const result = {};
  for (let p of paths.filter(Boolean)) {
    try {
      let exe = join(p, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (!fs.existsSync(exe)) continue;
      let v = /^JAVA_VERSION="(?:1\.)?(\d+)/m.exec(fs.readFileSync(join(p, 'release'), 'utf8'))?.[1];
      if (v && +v >= 17) result[v] ??= exe;
    } catch {}
  }
  return result;
}
function major(v) {
  return !v.startsWith('1.') ? 25 : v.localeCompare('1.20.5', 'en', { numeric: true }) >= 0 ? 21 : 17;
}
function resolveJava(w) {
  let map = javas(),
    n = major(w.version);
  let j = map[n] || map[Object.keys(map).find((v) => +v >= n)];
  check(j, 'Installa Java ' + n + ' (Temurin x64), poi riapri Kumo.');
  return j;
}
function childEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(KUMO_|CURSEFORGE)/i.test(k)) delete env[k];
  return env;
}
function run(w, args, install = false) {
  const s = state(w),
    exe = resolveJava(w);
  log(w, (install ? 'Installazione' : 'Avvio') + ' • ' + exe);
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      cwd: dir(w.id),
      windowsHide: true,
      env: childEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    s.child = child;
    child.stdin.on('error', (e) => log(w, e.message));
    child.once('error', reject);
    child.once('close', (code) => {
      s.child = null;
      code === 0
        ? resolve()
        : reject(Error('Java terminato con codice ' + code + '. Controlla la console e logs/latest.log.'));
    });
    for (const stream of [child.stdout, child.stderr]) {
      readline.createInterface({ input: stream, crlfDelay: Infinity }).on('line', (line) => {
        line = line.replace(/\x1b\[[\d;]*m/g, '');
        log(w, line);
        if (install) return;
        if (/(?:^|:\s*)Done \([\d.,]+s\)!/.test(line) && s.status === 'starting') {
          s.status = 'on';
          s.since = Date.now();
          for (const command of rules(w)) child.stdin.write(command + '\n');
          process.stdout.write(JSON.stringify({ event: 'ready', name: w.name, sound: db.sound }) + '\n');
        }
        const joiner = line.match(
            /^\[[^\r\n<>]*?\/INFO\](?: \[[^\]]+\])?:\s+([a-zA-Z0-9_]{1,16}) joined the game$/,
          ),
          left = line.match(/:\s+([a-zA-Z0-9_]{1,16}) left the game$/);
        if (joiner) {
          s.players.add(joiner[1]);
          if (s.status === 'on') {
            try {
              operators.joined(w, joiner[1], (cmd) => command(w, cmd));
            } catch (err) {
              log(w, 'Permessi • ' + err.message);
            }
          }
        }
        if (left) s.players.delete(left[1]);
      });
    }
  });
}
async function prepare(w) {
  const v = w.version,
    folder = dir(w.id),
    loader = w.loader,
    key = [loader, v, w.loaderVersion || 'auto'].join('-');
  const meta = join(folder, 'kumo-runtime.json');
  if (fs.existsSync(meta)) {
    const cached = JSON.parse(fs.readFileSync(meta, 'utf8'));
    if (cached.key === key && fs.existsSync(join(folder, cached.target))) return cached.args;
  }
  log(w, 'Preparo Minecraft ' + v + ' • ' + loader + '. Il primo avvio può richiedere diversi minuti.');
  let args, target;
  if (loader === 'vanilla' || loader === 'fabric') {
    const release = (await manifests()).find((x) => x.id === v);
    check(release, 'Versione Minecraft non disponibile');
    const { downloads } = await json(release.url);
    check(downloads?.server, 'Nessun JAR server per questa versione');
    log(w, 'Download del server Mojang e controllo SHA-1…');
    target = 'server.jar';
    await download(downloads.server.url, join(folder, target), downloads.server.sha1);
    if (loader === 'fabric') {
      const base = 'https://meta.fabricmc.net/v2/versions/';
      const l =
        w.loaderVersion || (await json(base + 'loader/' + v)).find((x) => x.loader.stable)?.loader.version;
      const i = (await json(base + 'installer')).find((x) => x.stable)?.version;
      check(l && i, 'Fabric non disponibile per ' + v);
      log(w, 'Scarico Fabric Loader ' + l);
      target = 'fabric-server-launch.jar';
      await download(base + 'loader/' + v + '/' + l + '/' + i + '/server/jar', join(folder, target));
    }
    args = ['-jar', target];
  } else {
    let build = w.loaderVersion,
      base,
      coord;
    if (loader === 'forge') {
      if (!build) {
        let { promos } = await json(
          'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json',
        );
        build = promos[v + '-recommended'] || promos[v + '-latest'];
      }
      check(build, 'Forge non disponibile per ' + v);
      build = v + '-' + build;
      coord = 'net/minecraftforge/forge';
      base = 'https://maven.minecraftforge.net/';
    } else {
      if (!build) {
        const prefix = (v.startsWith('1.') ? v.slice(2) : v).split('.');
        if (prefix.length < 2) prefix.push('0');
        let xml = await (
          await request('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml')
        ).text();
        let builds = [...xml.matchAll(/<version>([\w.-]+)<\/version>/g)]
          .map((m) => m[1])
          .filter((x) => x.startsWith(prefix.join('.') + '.'))
          .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        build = builds.filter((x) => !x.includes('-')).at(-1) || builds.at(-1);
      }
      check(build, 'NeoForge non disponibile per ' + v);
      coord = 'net/neoforged/neoforge';
      base = 'https://maven.neoforged.net/releases/';
    }
    check(/^[\w.-]+$/.test(build), 'Versione non valida');
    const url = base + coord + '/' + build + '/' + loader + '-' + build + '-installer.jar';
    const sha = (await (await request(url + '.sha1')).text()).trim().split(/\s/)[0];
    log(w, 'Installazione ' + loader + ' ' + build);
    await download(url, join(folder, 'installer.jar'), sha);
    await run(w, ['-jar', 'installer.jar', '--installServer'], true);
    target = 'libraries/' + coord + '/' + build + '/win_args.txt';
    check(fs.existsSync(join(folder, target)), 'Installazione incompleta. Verifica il registro di Forge.');
    args = ['@' + target];
  }
  save(meta, { key, target, args });
  return args;
}
function portCheck(w) {
  return new Promise((resolve, reject) => {
    const tcp = net.createServer();
    tcp.once('error', () => reject(Error('Porta ' + w.port + ' occupata. Cambiala nelle impostazioni.')));
    tcp.listen(w.port, w.lan ? '0.0.0.0' : '127.0.0.1', () => tcp.close(resolve));
  });
}
function start(w) {
  check(!require('./update').busy(), 'Aggiornamento in corso. Riprova dopo il riavvio di Kumo.');
  idle(w);
  check(db.eula, 'Accetta prima la licenza Minecraft dal PC');
  check(
    !db.worlds.some(
      (x) => x.id !== w.id && x.port === w.port && ['starting', 'on', 'stopping'].includes(state(x).status),
    ),
    'Un altro mondo sta già usando la porta ' + w.port,
  );
  const s = state(w);
  s.status = 'starting';
  s.players.clear();
  s.since = 0;
  s.cancel = false;
  log(w, 'Preparazione di ' + w.name + '…');
  (async () => {
    resolveJava(w);
    await portCheck(w);
    const args = await prepare(w);
    if (s.cancel) return;
    properties(w);
    save(join(dir(w.id), 'eula.txt'), 'eula=true\n');
    await run(w, ['-Xms512M', '-Xmx' + w.ram + 'M', ...args, 'nogui']);
    check(s.since || s.cancel, 'Avvio interrotto. Verifica i messaggi precedenti.');
  })()
    .then(
      () => {
        s.status = 'off';
        log(w, 'Server fermo.');
      },
      (e) => {
        s.status = 'error';
        log(w, 'Errore • ' + e.message);
      },
    )
    .finally(() => {
      events.emit('stopped', w);
      s.since = 0;
      s.players.clear();
      s.child = null;
    });
}
function command(w, cmd) {
  const s = state(w);
  check(s.status === 'on' && s.child, 'Server non ancora pronto');
  check(
    typeof cmd === 'string' && cmd.trim() && !/[\r\n\x00]/.test(cmd) && cmd.length <= 1000,
    'Inserisci un solo comando',
  );
  cmd = cmd.trim().replace(/^\//, '');
  s.child.stdin.write(cmd + '\n');
  log(w, '> ' + cmd);
}
function stop(w) {
  const s = state(w);
  check(['on', 'starting'].includes(s.status), 'Server già fermo o in arresto');
  s.cancel = true;
  s.status = 'stopping';
  events.emit('stopped', w);
  s.child?.stdin.write('stop\n');
  log(w, 'Arresto richiesto. Attendo la chiusura di Java…');
}
const launchers = () => {
  const app = process.env.LOCALAPPDATA || '',
    pf = process.env.ProgramFiles || '',
    px = process.env['ProgramFiles(x86)'] || '';
  const official = [
    join(pf, 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    join(px, 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    join(app, 'Programs', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
  ].find((x) => fs.existsSync(x));
  const store = fs.existsSync(join(app, 'Packages', 'Microsoft.4297127D64EC6_8wekyb3d8bbwe'));
  const tl = [join(mc, 'TLauncher.exe'), join(app, 'Programs', 'TLauncher', 'TLauncher.exe')].find((x) =>
    fs.existsSync(x),
  );
  return { official: official || (store ? 'store' : null), tl };
};
function addServer(w, client = mc) {
  const nbt = require('prismarine-nbt'),
    p = join(ensure(client), 'servers.dat'),
    exists = fs.existsSync(p);
  const obj = exists
    ? nbt.parseUncompressed(fs.readFileSync(p))
    : {
        type: 'compound',
        name: '',
        value: { servers: { type: 'list', value: { type: 'compound', value: [] } } },
      };
  const list = obj.value.servers?.value;
  check(
    list && Array.isArray(list.value),
    'Formato servers.dat non riconosciuto. Aggiungi manualmente il server.',
  );
  if (!list.value.length) list.type = 'compound';
  check(list.type === 'compound', 'Formato lista server non supportato');
  const address = '127.0.0.1:' + w.port;
  const item = list.value.find((x) => x.ip?.value === address);
  if (item) {
    item.name = nbt.string(w.name);
    delete item.hidden;
  } else list.value.push({ ip: nbt.string(address), name: nbt.string(w.name) });
  const buf = nbt.writeUncompressed(obj);
  if (exists) fs.copyFileSync(p, p + '.kumo-' + Date.now() + '.bak', fs.constants.COPYFILE_EXCL);
  save(p, buf);
}
async function openProgram(exe, args = []) {
  await new Promise((resolve, reject) => {
    const cp = spawn(exe, args, { detached: true, stdio: 'ignore', env: childEnv() });
    cp.once('error', reject);
    cp.once('spawn', () => {
      cp.unref();
      resolve();
    });
  });
}
async function launch(w, b) {
  const exe = launchers()[b.which];
  check(
    ['official', 'tl', 'none'].includes(b.which) && (b.which === 'none' || exe),
    'Launcher non trovato. Copia l’indirizzo manualmente.',
  );
  if (b.add) addServer(w);
  if (b.which === 'none') return;
  if (exe === 'store')
    return openProgram('explorer.exe', ['shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft']);
  return openProgram(exe);
}
module.exports = {
  events,
  forget: (w) => states.delete(w.id),
  state,
  log,
  idle,
  edit,
  javas,
  major,
  start,
  stop,
  command,
  launchers,
  addServer,
  launch,
  openProgram,
  mc,
  prepare,
};
