'use strict';
const http = require('node:http'),
  os = require('node:os');
const {
  fs,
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
  manifests,
} = require('./lib/base');
const s = require('./lib/server'),
  c = require('./lib/content'),
  mobile = require('./lib/mobile');
const tailnet = require('./lib/tailnet');
const operators = require('./lib/operators');
const trash = require('./lib/trash');
const updater = require('./lib/update');
const internet = require('./lib/playit').manager(s);
const privateGame = require('./lib/private-game').manager(s);
s.events.on('stopped', (w) => privateGame.stop(w));
s.events.on('stopped', internet.stopped);
mobile.connectGame(internet, privateGame);
process.once('exit', () => internet.end());
const token = crypto.randomBytes(32).toString('hex'),
  port = Number(process.env.KUMO_PORT || 17435),
  host = '127.0.0.1:' + port,
  web = join(__dirname, 'web');
const { themes, library } = require('./lib/banners');
const banners = library(root, web);
mobile.connectBanners(banners);
const total = os.totalmem(),
  history = [];
const cpu = () =>
  os
    .cpus()
    .reduce(
      ([idle, all], x) => [idle + x.times.idle, all + Object.values(x.times).reduce((a, b) => a + b, 0)],
      [0, 0],
    );
let last = cpu();
setInterval(() => {
  const now = cpu(),
    usage = 100 * (1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]));
  last = now;
  history.push([Math.min(100, Math.max(0, Math.round(usage))), Math.round(100 * (1 - os.freemem() / total))]);
  if (history.length > 60) history.shift();
}, 1000).unref();
const runtimes = Object.keys(s.javas()),
  launchers = Object.entries(s.launchers())
    .filter(([, v]) => v)
    .map(([k]) => k);
function view(id) {
  return {
    theme: db.theme,
    version: updater.version,
    canUpdate: updater.enabled(),
    art: banners.info(),
    eula: db.eula,
    sound: db.sound,
    cf: c.hasKey(),
    ips: ips(),
    tailnet: tailnet.addresses(),
    internet: internet.info(),
    history,
    total,
    defaults,
    launchers,
    runtimes,
    mobile: mobile.info(),
    trash: trash.list(),
    worlds: db.worlds.map((w) => {
      const st = s.state(w);
      return {
        ...w,
        ...operators.view(w),
        remove: trash.choices(w),
        privateAddress: privateGame.address(w),
        generated: generated(w),
        java: s.major(w.version),
        status: st.status,
        players: [...st.players],
        since: st.since,
        logs: w.id === id ? st.logs.slice(-350) : st.logs.slice(-5),
      };
    }),
  };
}
function notifyOpen() {
  process.stdout.write(JSON.stringify({ event: 'open', url: 'http://' + host + '/#' + token }) + '\n');
}
async function action(b, req) {
  if (updater.busy()) check(b.action === 'state', 'Attendi la fine dell’aggiornamento.');
  switch (b.action) {
    case 'checkUpdate': {
      const info = await updater.latest();
      return info ? { tag: info.tag, size: info.size } : null;
    }
    case 'installUpdate':
      return updater.install(
        b.tag,
        () =>
          !trash.busy() &&
          db.worlds.every((w) => ['off', 'error'].includes(s.state(w).status)) &&
          !internet.info().world,
        () => {
          mobile.close(false);
          setTimeout(() => process.exit(0), 450);
        },
      );
    case 'state':
      return view(b.id);
    case 'remove':
      return trash.remove(b.id, b.kind, b.confirmation);
    case 'restore':
      return trash.restore(b.key);
    case 'purge':
      return trash.purge(b.key, b.name);
    case 'getBanner':
      return banners.get(b.theme);
    case 'resetBanner':
      return banners.reset(b.theme);
    case 'installBanners':
      return banners.install();
    case 'create': {
      const desired = operators.names(b.operators ?? []);
      const w = make(b.data);
      if (desired.length) operators.configure(w, desired);
      return w;
    }
    case 'versions':
      return (await manifests()).map((x) => x.id);
    case 'accept':
      check(b.agree === true, 'Accettazione richiesta');
      db.eula = true;
      persist();
      return;
    case 'theme':
      check(themes.includes(b.theme), 'Tema non valido');
      db.theme = b.theme;
      persist();
      return;
    case 'sound':
      db.sound = !!b.sound;
      persist();
      return;
    case 'apiKey':
      c.setKey(b.key);
      return;
    case 'pair':
      return mobile.enable(b.ip, {
        remember: b.remember,
        share: b.share,
        privateGame: b.privateGame,
        remove: b.remove,
      });
    case 'playitLink':
      return internet.begin(null, { manual: b.manual === true });
    case 'playitOff':
      return internet.end();
    case 'playitForget':
      return internet.forget();
    case 'refreshNetwork':
      tailnet.refresh();
      return mobile.restore();
    case 'unpair':
      mobile.close();
      return;
    case 'quit':
      check(
        !trash.busy() && db.worlds.every((w) => ['off', 'error'].includes(s.state(w).status)),
        'Arresta prima tutti i server e attendi le operazioni in corso.',
      );
      setTimeout(() => process.exit(0), 200);
      return;
  }
  const w = find(b.id);
  switch (b.action) {
    case 'playitOn':
      return internet.begin(w, { offline: b.offline === true, manual: b.manual === true });
    case 'privateOn':
      return privateGame.start(w, { ip: b.ip, offline: b.offline === true });
    case 'privateOff':
      return privateGame.stop(w);
    case 'save': {
      s.idle(w);
      const edited = validate(b.data);
      if (generated(w))
        for (const k of ['seed', 'type', 'biome', 'structures'])
          check(w[k] === edited[k], 'Il terreno esiste già. Crea un nuovo mondo.');
      if (generated(w) && (edited.version !== w.version || edited.loader !== w.loader))
        await s.edit(w, () => c.backup(w));
      if (b.operators !== undefined) operators.configure(w, b.operators, b.previousOperators);
      Object.assign(w, edited);
      persist();
      return;
    }
    case 'archive':
      s.idle(w);
      check(
        !trash.list().some((item) => item.id === w.id),
        'Prima ripristina o elimina le mappe di questo server nel cestino.',
      );
      ensure(join(root, 'archivio'));
      save(join(dir(w.id), 'profilo.json'), w);
      fs.renameSync(dir(w.id), join(root, 'archivio', w.id));
      db.worlds = db.worlds.filter((x) => x.id !== w.id);
      persist();
      return;
    case 'backup':
      return s.edit(w, () => c.backup(w));
    case 'folder':
      return s.openProgram('explorer.exe', [b.backup ? ensure(join(root, 'backup', w.id)) : dir(w.id)]);
    case 'start':
      return s.start(w);
    case 'stop':
      return s.stop(w);
    case 'command':
      return s.command(w, b.cmd);
    case 'operator':
      return operators.change(w, b.player, b.enable, s);
    case 'launch':
      return s.launch(w, b);
    case 'search':
      return c.search(w, b);
    case 'install':
    case 'upload':
      return s.edit(w, () => c.install(w, b, b.action === 'upload' ? req : null));
    case 'installed':
      return c.installed(w);
    case 'toggle':
    case 'copy':
      s.idle(w);
      return c.fileAction(w, b);
    default:
      throw Error('Operazione sconosciuta');
  }
}
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  png: 'image/png',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};
const server = http.createServer({ requestTimeout: 6 * 3600000, headersTimeout: 60000 }, async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://cdn.modrinth.com https://*.forgecdn.net; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  try {
    check(req.headers.host === host, 'Host non valido');
    const url = new URL(req.url, 'http://' + host);
    if (req.method === 'GET') {
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1),
        ext = name.split('.').pop();
      if (
        !/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(name) ||
        !Object.hasOwn(types, ext) ||
        !fs.existsSync(join(web, name))
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader('Content-Type', types[ext]);
      res.setHeader(
        'Cache-Control',
        ext === 'woff2' || ext === 'jpg' ? 'private, max-age=86400' : 'no-cache',
      );
      fs.createReadStream(join(web, name)).pipe(res);
      return;
    }
    check(
      req.method === 'POST' &&
        (!req.headers.origin || req.headers.origin === 'http://' + host) &&
        req.headers.authorization === 'Bearer ' + token,
      'Sessione scaduta. Riapri Kumo dalla barra di Windows.',
    );
    let b;
    if (url.pathname === '/banner') {
      await banners.put(url.searchParams.get('theme'), req);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ value: true }));
      return;
    }
    if (url.pathname === '/upload') b = { ...Object.fromEntries(url.searchParams), action: 'upload' };
    else {
      check(url.pathname === '/api', 'Percorso non valido');
      let buf = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        buf += chunk;
        check(buf.length < 32768, 'Richiesta troppo grande');
      }
      b = JSON.parse(buf);
    }
    const value = await action(b, req);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ value: value === undefined ? true : value }));
  } catch (e) {
    if (!res.headersSent) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
  }
});
server.on('error', (e) => {
  console.error(e.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  notifyOpen();
  tailnet.refresh();
  mobile.restore();
  setInterval(() => {
    if (mobile.info().saved || privateGame.any()) {
      tailnet.refresh();
      mobile.restore();
    }
  }, 15000).unref();
  setInterval(privateGame.checkNetwork, 2500).unref();
});
if (process.env.KUMO_TRAY)
  require('node:readline')
    .createInterface({ input: process.stdin })
    .on('line', (line) => {
      if (line === 'open') notifyOpen();
      if (line === 'exit') {
        if (
          !updater.busy() &&
          !trash.busy() &&
          db.worlds.every((w) => ['off', 'error'].includes(s.state(w).status))
        )
          process.exit(0);
        else process.stdout.write(JSON.stringify({ event: 'busy' }) + '\n');
      }
    });
