'use strict';
const { fs, join, root, crypto, check, save, db, ips, find } = require('./base');
const { start, stop, state, command } = require('./server');
const https = require('node:https');
let server,
  code = '',
  address = '',
  token = '',
  expires = 0,
  attempts = 0,
  pin = '';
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
  const creds = JSON.parse(fs.readFileSync(p));
  pin = new crypto.X509Certificate(creds.cert).fingerprint256.replaceAll(':', '').slice(0, 16);
  return creds;
}
function info() {
  return {
    address,
    pin: address ? pin : '',
    code: expires > Date.now() ? code : '',
    connected: !!token,
    expires,
  };
}
function close() {
  server?.close();
  server?.closeAllConnections();
  server = null;
  address = '';
  token = '';
  code = '';
  expires = 0;
}
async function enable(ip) {
  check(ips().includes(ip), 'Seleziona un indirizzo della rete privata');
  close();
  const creds = certificate();
  code = crypto.randomInt(100000, 1000000).toString();
  attempts = 0;
  expires = Date.now() + 300000;
  server = https.createServer(
    { ...creds, minVersion: 'TLSv1.2', requestTimeout: 10000 },
    async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      try {
        check(req.method === 'POST' && !req.headers.origin && req.url === '/mobile', 'Richiesta non valida');
        let data = '';
        for await (const chunk of req) {
          data += chunk;
          check(data.length <= 4000, 'Richiesta troppo grande');
        }
        const b = JSON.parse(data);
        if (b.action === 'pair') {
          check(
            code && expires > Date.now() && ++attempts <= 5 && b.code === code,
            'Codice errato o scaduto. Generane uno dal PC.',
          );
          code = '';
          expires = 0;
          token = crypto.randomBytes(32).toString('hex');
          res.end(JSON.stringify({ token }));
          return;
        }
        check(token && req.headers.authorization === 'Bearer ' + token, 'Ricollega il telefono dal PC.');
        if (b.action !== 'status') {
          const w = find(b.id);
          if (b.action === 'start') start(w);
          else if (b.action === 'stop') stop(w);
          else if (b.action === 'say') command(w, 'say ' + String(b.text).slice(0, 200));
          else throw Error('Azione non disponibile');
        }
        res.end(
          JSON.stringify({
            theme: db.theme,
            worlds: db.worlds.map((w) => {
              const s = state(w);
              return {
                id: w.id,
                name: w.name,
                port: w.port,
                lan: w.lan,
                version: w.version,
                loader: w.loader,
                status: s.status,
                max: w.max,
                players: [...s.players],
                logs: w.id === b.id ? s.logs.slice(-24).map(([time, l]) => time + ' ' + l.slice(0, 350)) : [],
              };
            }),
          }),
        );
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: e.message }));
      }
    },
  );
  try {
    await new Promise((ok, bad) => {
      server.on('error', bad);
      server.listen(17436, ip, ok);
    });
    address = ip;
  } catch (e) {
    close();
    throw e;
  }
  return info();
}
module.exports = { info, enable, close };
