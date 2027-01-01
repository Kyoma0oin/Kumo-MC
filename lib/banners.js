'use strict';
const { fs, join, path, crypto, root, save, ensure, check } = require('./base');
const catalog = require('./banners.json');
const themes = Object.keys(catalog);
const limit = 2 * 1024 ** 2;
const digest = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function mime(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP')
    return 'image/webp';
  throw Error('Scegli un file JPG, PNG o WebP.');
}
async function collect(chunks) {
  const list = [];
  let n = 0;
  for await (const chunk of chunks) {
    n += chunk.length;
    check(n <= limit, 'Immagine oltre 2 MB');
    list.push(chunk);
  }
  const buf = Buffer.concat(list);
  mime(buf);
  return buf;
}
function library(home = root, web = join(__dirname, '..', 'web')) {
  const folder = ensure(join(home, 'banner'));
  const known = {};
  const primary = (k) => join(folder, k + '.jpg');
  const custom = (k) => join(folder, k + '.custom');
  function validate(k) {
    check(themes.includes(k), 'Tema sconosciuto');
  }
  function read(k) {
    validate(k);
    const p = fs.existsSync(custom(k)) ? custom(k) : primary(k);
    if (!fs.existsSync(p)) return null;
    check(fs.statSync(p).size <= limit, 'Immagine troppo grande');
    const buf = fs.readFileSync(p);
    return { type: mime(buf), hash: digest(buf), buf };
  }
  function refresh(k) {
    try {
      const img = read(k);
      known[k] = {
        hash: img?.hash || '',
        custom: fs.existsSync(custom(k)),
        primary: fs.existsSync(primary(k)),
      };
    } catch {
      known[k] = { hash: '', custom: fs.existsSync(custom(k)), primary: false };
    }
  }
  // The launcher extracts each build into a different App directory.
  // Recover only known original banners, never arbitrary files from old builds.
  const source = [web];
  if (path.basename(home).toLowerCase() === 'dati') {
    const apps = join(home, '..', 'App');
    if (fs.existsSync(apps))
      for (const entry of fs.readdirSync(apps))
        if (/^[0-9a-f]{32}$/i.test(entry)) source.push(join(apps, entry, 'web'));
  }
  for (const k of themes) {
    for (const src of [folder, ...source]) {
      try {
        const p = join(src, k + '.jpg');
        if (!fs.existsSync(p) || fs.statSync(p).size > limit) continue;
        const bytes = fs.readFileSync(p);
        if (digest(bytes) !== catalog[k].sha256) continue;
        if (src !== folder) save(primary(k), bytes);
        break;
      } catch {}
    }
    refresh(k);
  }
  function get(k) {
    const img = read(k);
    return img
      ? { hash: img.hash, image: 'data:' + img.type + ';base64,' + img.buf.toString('base64') }
      : null;
  }
  async function put(k, stream) {
    validate(k);
    const data = await collect(stream);
    save(custom(k), data);
    refresh(k);
  }
  function reset(k) {
    validate(k);
    if (fs.existsSync(custom(k))) fs.unlinkSync(custom(k));
    refresh(k);
  }
  async function install() {
    const failed = [];
    for (const k of themes) {
      if (known[k].primary) continue;
      try {
        const { url, sha256 } = catalog[k];
        check(new URL(url).origin === 'https://i.pinimg.com', 'Sito non valido');
        const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
        check(res.ok, 'Banner non disponibile');
        const bytes = await collect(res.body);
        check(digest(bytes) === sha256, 'Immagine diversa dall’originale');
        save(primary(k), bytes);
        refresh(k);
      } catch {
        failed.push(k);
      }
    }
    return { failed };
  }
  return { info: () => known, put, reset, get, install };
}
module.exports = { library, themes };
