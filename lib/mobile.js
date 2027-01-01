'use strict';
const { fs, join, root, crypto, check, save, db, ips, find } = require('./base');
const { start, stop, state, command } = require('./server');
const tailnet = require('./tailnet');
const trash = require('./trash');
const https = require('node:https');
const deviceFile = join(root, 'remote-device.json');
let listener,
  gameLink,
  session,
  restoring = false;
function certificate() {
  const p = join(root, 'mobile.json');
  if (!fs.existsSync(p)) {
    const forge = require('node-forge'),
      pki = forge.pki;
    const keys = pki.rsa.generateKeyPair(2048),
      cert = pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01' + crypto.randomBytes(12).toString('hex');
    cert.validity.notBefore = new Date(Date.now() - 86400000);
    cert.validity.notAfter = new Date(Date.now() + 86400000 * 3650);
    const a = [{ name: 'commonName', value: 'Kumo Remote' }];
    cert.setSubject(a);
    cert.setIssuer(a);
    cert.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
    ]);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    save(p, { key: pki.privateKeyToPem(keys.privateKey), cert: pki.certificateToPem(cert) });
  }
  return JSON.parse(fs.readFileSync(p));
}
const digest = (token) => crypto.createHash('sha256').update(token).digest('hex');
function info() {
  const s = session;
  return {
    address: s?.ip || '',
    pin: s?.pin || '',
    code: s?.expires > Date.now() && s.attempts < 5 ? s.code : '',
    connected: !!s?.hash,
    expires: s?.expires || 0,
    via: s?.via || '',
    share: !!s?.share,
    privateGame: !!s?.privateGame,
    remove: !!s?.remove,
    remember: !!s?.remember,
    saved: fs.existsSync(deviceFile),
  };
}
function close(revoke = true) {
  const old = listener;
  session = null;
  listener = null;
  old?.close();
  old?.closeAllConnections();
  if (revoke && fs.existsSync(deviceFile)) fs.unlinkSync(deviceFile);
}
let banners;
function connectBanners(library) {
  banners = library;
}
let privateGame;
function connectGame(manager, privateManager) {
  gameLink = manager;
  privateGame = privateManager;
}
function response(s, b) {
  const link = gameLink?.info();
  return {
    theme: db.theme,
    bannerHash: banners?.info()[db.theme]?.hash || '',
    via: s.via,
    canShare: !!(s.share && link?.linked),
    canPrivate: !!(s.privateGame && privateGame),
    tailnetReady: tailnet.addresses().length > 0,
    worlds: db.worlds.map((w) => {
      const st = state(w),
        mine = link?.world === w.id;
      return {
        id: w.id,
        name: w.name,
        port: w.port,
        lan: w.lan,
        online: w.online,
        version: w.version,
        loader: w.loader,
        status: st.status,
        remove: s.remove ? trash.choices(w) : undefined,
        max: w.max,
        players: [...st.players],
        publicAddress: mine ? link.address : '',
        privateAddress: privateGame?.address(w) || '',
        sharing: mine,
        otherShared: !!link?.world && !mine,
        shareError: link?.lastWorld === w.id ? link.error : '',
        logs: w.id === b.id ? st.logs.slice(-24).map(([time, l]) => time + ' ' + l.slice(0, 350)) : [],
      };
    }),
  };
}
async function handle(s, req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  try {
    check(req.method === 'POST' && !req.headers.origin && req.url === '/mobile', 'Richiesta non valida');
    if (s.via === 'tailscale')
      check(tailnet.inRange(req.socket.remoteAddress), 'Dispositivo esterno alla rete privata');
    let data = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      data += chunk;
      check(data.length <= 4000, 'Richiesta troppo grande');
    }
    check(s === session, 'Ricollega il telefono dal PC.');
    const b = JSON.parse(data);
    if (b.action === 'pair') {
      check(
        s.code && s.expires > Date.now() && ++s.attempts <= 5 && b.code === s.code,
        'Codice errato o scaduto. Generane uno dal PC.',
      );
      const token = crypto.randomBytes(32).toString('hex'),
        hash = digest(token);
      if (s.remember)
        save(deviceFile, { ip: s.ip, hash, share: s.share, privateGame: s.privateGame, remove: s.remove });
      s.code = '';
      s.expires = 0;
      s.hash = hash;
      res.end(JSON.stringify({ token }));
      return;
    }
    const supplied = /^Bearer ([\da-f]{64})$/.exec(req.headers.authorization || '')?.[1];
    check(
      s.hash && supplied && crypto.timingSafeEqual(Buffer.from(s.hash), Buffer.from(digest(supplied))),
      'Ricollega il telefono dal PC.',
    );
    if (b.action === 'banner') {
      res.end(JSON.stringify(banners?.get(db.theme) || {}));
      return;
    }
    if (b.action === 'disconnect') {
      if (fs.existsSync(deviceFile)) fs.unlinkSync(deviceFile);
      s.hash = '';
      s.remember = false;
      res.setHeader('Connection', 'close');
      res.once('finish', () => {
        if (session === s) {
          session = null;
          listener?.close();
          listener = null;
        }
      });
      res.end(JSON.stringify({ disconnected: true }));
      return;
    }
    if (b.action !== 'status') {
      const w = find(b.id);
      if (b.action === 'start') start(w);
      else if (['removeServer', 'removeWorld'].includes(b.action)) {
        check(s.remove, 'Autorizza lo spostamento nel cestino dal PC.');
        trash.remove(w.id, b.action === 'removeServer' ? 'server' : 'world', b.text);
      } else if (b.action === 'stop') stop(w);
      else if (b.action === 'say') command(w, 'say ' + String(b.text).slice(0, 200));
      else if (b.action === 'privateOn' || b.action === 'privateOff') {
        check(s.privateGame && privateGame, 'Autorizza il multiplayer Tailscale sul PC.');
        if (b.action === 'privateOn') await privateGame.start(w);
        else privateGame.stop(w);
      } else if (b.action === 'share') {
        check(s.share && gameLink?.info().linked, 'Autorizza la condivisione dal PC.');
        check(w.online, 'Per condividere da Android attiva la verifica account sul PC.');
        gameLink.begin(w);
      } else if (b.action === 'unshare') {
        check(s.share && gameLink?.info().world === w.id, 'Condivisione non attiva per questo mondo.');
        gameLink.end();
      } else throw Error('Azione non disponibile');
    }
    res.end(JSON.stringify(response(s, b)));
  } catch (e) {
    if (!res.headersSent) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
  }
}
async function enable(ip, options = {}, savedHash = '') {
  const remote = tailnet.addresses().includes(ip);
  check(remote || ips().includes(ip), 'Seleziona un indirizzo LAN o Tailscale attivo sul PC.');
  check(!savedHash || remote, 'Il ripristino richiede Tailscale.');
  close(!savedHash);
  const creds = certificate();
  const s = (session = {
    ip,
    via: remote ? 'tailscale' : 'lan',
    remember: remote && options.remember === true,
    share: options.share === true,
    privateGame: options.privateGame === true,
    remove: options.remove === true,
    hash: savedHash,
    attempts: 0,
    code: savedHash ? '' : crypto.randomInt(100000, 1000000).toString(),
    expires: savedHash ? 0 : Date.now() + 300000,
    pin: new crypto.X509Certificate(creds.cert).fingerprint256.replaceAll(':', '').slice(0, 16),
  });
  const host = (listener = https.createServer(
    { ...creds, minVersion: 'TLSv1.2', requestTimeout: 10000 },
    (req, res) => handle(s, req, res),
  ));
  try {
    await new Promise((ok, bad) => {
      host.on('error', bad);
      host.listen(17436, ip, ok);
    });
    return info();
  } catch (e) {
    if (session === s) close(false);
    throw e;
  }
}
async function restore() {
  if (restoring) return;
  if (session) {
    if (session.via === 'tailscale' && !tailnet.addresses().includes(session.ip)) close(false);
    return;
  }
  if (!fs.existsSync(deviceFile)) return;
  restoring = true;
  try {
    const d = JSON.parse(fs.readFileSync(deviceFile, 'utf8'));
    if (tailnet.addresses().includes(d.ip) && /^[a-f0-9]{64}$/.test(d.hash))
      await enable(
        d.ip,
        { share: d.share, privateGame: d.privateGame, remove: d.remove, remember: true },
        d.hash,
      );
  } catch {
    /* Keep the saved association while the adapter is reconnecting. */
  } finally {
    restoring = false;
  }
}
module.exports = { info, enable, close, connectGame, connectBanners, restore };
