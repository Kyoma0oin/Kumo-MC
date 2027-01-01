'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const { version } = require('../package.json');
const repo = 'Kyoma0oin/Kumo-MC';
const url = 'https://api.github.com/repos/' + repo + '/releases/latest';
const maximum = 160 * 1024 ** 2;
function check(value, msg) {
  if (!value) throw Error(msg);
}
function newer(tag, current = version) {
  check(/^v\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(tag), 'Versione GitHub non valida.');
  const a = tag.slice(1).split('.').map(Number),
    b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
function asset(data) {
  const tag = data.tag_name;
  check(!data.draft && !data.prerelease && newer(tag), 'Nessuna nuova versione stabile disponibile.');
  const exe = data.assets.find((a) => a.name === 'Kumo.exe');
  const direct = 'https://github.com/' + repo + '/releases/download/' + tag + '/Kumo.exe';
  check(
    exe?.browser_download_url === direct &&
      /^sha256:[0-9a-f]{64}$/.test(exe.digest) &&
      exe.size > 0 &&
      exe.size <= maximum,
    'Il pacchetto ufficiale non ha superato i controlli.',
  );
  return { tag, size: exe.size, hash: exe.digest.slice(7), direct };
}
async function latest() {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Kumo-MC/' + version, Accept: 'application/vnd.github+json' },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  check(res.ok, 'GitHub non raggiungibile. Riprova più tardi.');
  const data = await res.json();
  return newer(data.tag_name) ? asset(data) : null;
}
const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
async function download(info) {
  let link = info.direct;
  const signal = AbortSignal.timeout(600000);
  for (let i = 0; i < 5; i++) {
    const u = new URL(link);
    check(
      u.protocol === 'https:' &&
        !u.port &&
        ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(
          u.hostname,
        ),
      'Origine del pacchetto non valida.',
    );
    const res = await fetch(u, { redirect: 'manual', signal });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel();
      link = new URL(res.headers.get('location'), link).href;
      continue;
    }
    check(res.ok, 'Download non riuscito.');
    const chunks = [];
    let n = 0;
    for await (const buf of res.body) {
      n += buf.length;
      check(n <= info.size, 'Pacchetto troppo grande.');
      chunks.push(buf);
    }
    const data = Buffer.concat(chunks);
    check(
      n === info.size && data.toString('ascii', 0, 2) === 'MZ' && hash(data) === info.hash,
      'Impronta SHA-256 o formato del pacchetto non valido.',
    );
    return data;
  }
  throw Error('Troppi reindirizzamenti durante il download.');
}
function replace(exe, file, expected) {
  check(hash(fs.readFileSync(file)) === expected, 'Aggiornamento danneggiato.');
  const previous = exe + '.' + crypto.randomUUID() + '.bak';
  fs.renameSync(exe, previous);
  try {
    fs.renameSync(file, exe);
  } catch (err) {
    fs.renameSync(previous, exe);
    throw err;
  }
  return previous;
}
function launch(exe) {
  const child = spawn(exe, [], {
    cwd: path.dirname(exe),
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  return new Promise((ok, bad) => {
    child.once('error', bad);
    child.once('spawn', () => {
      child.unref();
      ok();
    });
  });
}
async function apply(exe, file, expected, pid) {
  check(
    path.dirname(file) === path.dirname(exe) &&
      file.startsWith(exe + '.') &&
      file.endsWith('.tmp') &&
      /\.exe$/i.test(exe) &&
      Number(pid) > 0,
    'Destinazione non valida.',
  );
  for (let i = 0; i < 120; i++) {
    try {
      process.kill(Number(pid), 0);
    } catch (e) {
      if (e.code === 'ESRCH') break;
      throw e;
    }
    if (i === 119) throw Error('Kumo è ancora aperto.');
    await wait(500);
  }
  let previous;
  for (let i = 0; i < 12; i++) {
    try {
      previous = replace(exe, file, expected);
      break;
    } catch (e) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(e.code) || i === 11) throw e;
      await wait(700);
    }
  }
  try {
    await launch(exe);
  } catch (err) {
    fs.renameSync(exe, file);
    fs.renameSync(previous, exe);
    await launch(exe);
    throw err;
  }
}
if (require.main === module && process.argv[2] === '--apply') {
  apply(...process.argv.slice(3)).catch((e) => {
    console.error(e.message);
    if (process.env.KUMO_HOME)
      fs.writeFileSync(path.join(process.env.KUMO_HOME, 'errore-aggiornamento.txt'), e.message);
    process.exitCode = 1;
  });
}
const enabled = () => !!(process.env.KUMO_TRAY === '1' && process.env.KUMO_EXE && process.env.KUMO_PARENT);
let busy = false;
async function install(tag, canQuit, exit) {
  check(enabled(), 'Per aggiornare apri la versione Windows di Kumo.');
  check(!busy, 'Aggiornamento già in corso.');
  busy = true;
  let file;
  try {
    check(canQuit(), 'Arresta i mondi prima di aggiornare.');
    const info = await latest();
    check(info && tag === info.tag, 'La release è cambiata. Ripeti il controllo.');
    const bytes = await download(info);
    check(canQuit(), 'Un mondo è in uso. Riprova dopo averlo spento.');
    const exe = process.env.KUMO_EXE;
    file = exe + '.' + crypto.randomUUID() + '.tmp';
    fs.writeFileSync(file, bytes, { flag: 'wx' });
    const helper = spawn(
      process.execPath,
      [__filename, '--apply', exe, file, info.hash, process.env.KUMO_PARENT],
      { stdio: 'ignore', windowsHide: true, detached: true },
    );
    await new Promise((ok, bad) => {
      helper.once('spawn', ok);
      helper.once('error', bad);
    });
    helper.unref();
    exit();
  } catch (err) {
    busy = false;
    if (file && fs.existsSync(file)) fs.unlinkSync(file);
    throw err;
  }
}
module.exports = { version, enabled, newer, asset, latest, download, replace, install, busy: () => busy };
