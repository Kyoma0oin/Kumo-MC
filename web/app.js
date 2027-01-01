'use strict';
const $ = (s) => document.querySelector(s),
  el = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[c],
  );
function icon(k, size = 18) {
  const nodes = ICONS[k] || ICONS.box;
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${nodes
    .map(
      ([tag, o]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(o)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('')}</svg>`;
}
const btn = (event, title, ico, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-do="${event}" ${attrs}>${ico ? icon(ico) : ''}${title}</button>`;
const mini = (event, title, ico, more = '') =>
  btn(event, '', ico, 'mini', `title="${esc(title)}" aria-label="${esc(title)}" ${more}`);
const link = (url, title) =>
  `<a href="${esc(/^https:\/\//.test(url) ? url : '#')}" rel="noreferrer" target="_blank">${title} ${icon('external-link', 14)}</a>`;
const opt = (options, v) =>
  Object.entries(options)
    .map(
      ([key, title]) => `<option value="${esc(key)}" ${v === key ? 'selected' : ''}>${esc(title)}</option>`,
    )
    .join('');
const same = (xs) => Object.fromEntries(xs.map((x) => [x, x]));
const modes = {
    survival: 'Sopravvivenza',
    creative: 'Creativa',
    adventure: 'Avventura',
    spectator: 'Spettatore',
  },
  loaders = { vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge' };
const themes = {
  miku: ['Miku', 'headphones', 'Hatsune Miku banner', '01'],
  natsuki: ['Natsuki', 'cake-slice', 'Natsuki DDLC banner', '♡'],
  teto: ['Teto', 'audio-lines', 'Kasane Teto banner', '04'],
  neru: ['Neru', 'zap', 'Akita Neru banner', '⚡'],
  soul: ['Femme Soul', 'moon', 'Femme Soul', '✧'],
  classic: ['Classico', 'trees', 'Minecraft landscape banner', '◆'],
};
const statuses = {
  off: 'Spento',
  on: 'Online',
  starting: 'Avvio in corso',
  stopping: 'Arresto',
  error: 'Errore',
  busy: 'Operazione in corso',
};
const nav = {
  home: ['Panoramica', 'layout-dashboard'],
  worlds: ['I miei mondi', 'layers'],
  content: ['Contenuti', 'puzzle'],
  players: ['Giocatori', 'users'],
  internet: ['Internet', 'globe'],
  console: ['Console', 'square-terminal'],
  settings: ['Impostazioni', 'settings-2'],
  themes: ['Aspetto', 'palette'],
  mobile: ['App Android', 'smartphone'],
};
const token = location.hash.slice(1) || sessionStorage.token;
if (token) sessionStorage.token = token;
history.replaceState(null, '', '/');
let D,
  W,
  id = localStorage.world,
  tab = 'home',
  lastStatus = '',
  timer,
  serial = 0,
  filter = '',
  lastLogs = '',
  activeTheme = '',
  customURL = '';
const net = async (url, body) => {
  const response = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body });
  const data = await response.json();
  if (data.error) throw Error(data.error);
  return data.value;
};
const api = (action, params = {}) => net('/api', JSON.stringify({ action, id, ...params }));
function toast(msg, bad = false) {
  if (el('modal').open) {
    let note = el('feedback');
    if (!note) {
      note = document.createElement('p');
      note.id = 'feedback';
      note.setAttribute('role', 'status');
      el('modal').append(note);
    }
    note.className = bad ? 'err' : 'ok';
    note.textContent = msg;
    return;
  }
  el('toast').textContent = msg;
  el('toast').className = bad ? 'show bad' : 'show';
  clearTimeout(timer);
  timer = setTimeout(() => (el('toast').className = ''), bad ? 8500 : 4500);
}
function modal(title, content, bottom = '') {
  const d = el('modal');
  d.innerHTML = `<div class="row"><h2>${title}</h2>${mini('close', 'Chiudi', 'x')}</div>${content}<div class="actions end">${bottom}</div>`;
  if (!d.open) d.showModal();
}
const closeModal = () => el('modal').close();
const isIdle = () => ['off', 'error'].includes(W?.status);
const address = () => (W?.lan && D.ips.length ? D.ips[0] + ':' + W.port : '127.0.0.1:' + W.port);
const label = (w = W) => `<span class="status ${w.status}"><i></i>${statuses[w.status]}</span>`;
const meta = (w) =>
  `<div class="chips"><span>${icon('box', 16)}${w.version}</span><span>${icon('layers', 16)}${loaders[w.loader]}</span><span>${icon('pickaxe', 16)}${modes[w.mode]}</span></div>`;
const controller = () =>
  isIdle()
    ? btn('start', 'Avvia server', 'play', 'primary start')
    : btn(
        'stop',
        W.status === 'starting' ? 'Annulla avvio' : 'Arresta server',
        'square',
        'stop',
        W.status === 'stopping' || W.status === 'busy' ? 'disabled' : '',
      );
const pictures = {};
function picture(k) {
  return pictures[k]?.image || '/mark.svg';
}
let syncingPictures;
async function loadPictures(art) {
  if (syncingPictures) await syncingPictures;
  syncingPictures = (async () => {
    for (const [k, meta] of Object.entries(art)) {
      const key = 'pic-' + k,
        old = localStorage.getItem(key);
      if (old && !meta.custom && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(old)) {
        try {
          const blob = Uint8Array.from(atob(old.split(',')[1]), (c) => c.charCodeAt(0));
          await net('/banner?theme=' + k, blob);
          localStorage.removeItem(key);
          meta.custom = true;
          meta.hash = 'migrated';
        } catch {
          pictures[k] = { image: old };
          continue;
        }
      }
      if (!meta.hash) delete pictures[k];
      else if (pictures[k]?.hash !== meta.hash) {
        try {
          pictures[k] = await api('getBanner', { theme: k });
          meta.hash = pictures[k]?.hash || '';
        } catch {
          delete pictures[k];
        }
      }
    }
  })();
  try {
    await syncingPictures;
  } finally {
    syncingPictures = null;
  }
}
function theme() {
  const t = D.theme;
  document.body.dataset.theme = t;
  document.body.classList.toggle('noart', picture(t) === '/mark.svg');
  document.documentElement.style.setProperty('--image', 'url("' + picture(t) + '")');
  activeTheme = t;
}
function sidebar() {
  const t = themes[D.theme];
  let items = Object.entries(nav)
    .map(
      ([k, [name, g]]) =>
        (k === 'home' ? '<small>Server</small>' : k === 'themes' ? '<small>Preferenze</small>' : '') +
        btn(
          'nav',
          name,
          g,
          'nav ' + (tab === k ? 'current' : ''),
          'data-tab="' + k + '" ' + (tab === k ? 'aria-current="page"' : ''),
        ),
    )
    .join('');
  el('side').innerHTML =
    `<div class="brand"><img src="/mark.svg" alt="">Kumo<span>MC</span>${btn('menu', '', 'x', 'compact')}</div>
 ${W ? `<button class="switcher" data-do="switch"><span class="thumb">${icon('box', 20)}</span><span class="cut"><b>${esc(W.name)}</b><em>${loaders[W.loader]} · ${W.version}</em></span>${icon('chevrons-up-down', 16)}</button>` : ''}
 <nav>${items}</nav><div class="push"></div>
 <button class="persona" data-do="nav" data-tab="themes"><span class="avatar"></span><span><em>Tema attivo</em><b>${t[0]}</b></span>${icon(t[1], 20)}</button>
 <div class="row bottom">${btn('update', 'Aggiorna · ' + esc(D.version), 'download', 'updateLink', 'title="Controlla aggiornamenti"')}${mini('quit', 'Esci da Kumo', 'power')}</div>`;
}
function head() {
  el('head').innerHTML =
    `<div class="actions">${btn('menu', '', 'menu', 'compact', 'aria-label="Menu"')}<h1>${nav[tab][0]}</h1></div><div class="actions"><span id="hostStatus" role="status" class="local"></span>${mini('sound', D.sound ? 'Disattiva suono' : 'Attiva suono', D.sound ? 'volume-2' : 'volume-x')}${btn('create', '<span>Nuovo mondo</span>', 'plus', 'new', 'aria-label="Nuovo mondo"')}</div>`;
}
function go(next) {
  if (next === 'mobile' || next === 'internet') api('refreshNetwork').catch(() => {});
  tab = next;
  filter = '';
  document.body.classList.remove('drawer');
  closeModal();
  render();
  window.scrollTo(0, 0);
}
function render() {
  if (activeTheme !== D.theme) theme();
  sidebar();
  head();
  el('page').innerHTML =
    !W && !['mobile', 'themes', 'worlds'].includes(tab)
      ? emptyWorlds()
      : {
          home,
          worlds,
          content,
          players,
          console: consolePage,
          settings: () => editor(W, false),
          internet: internetPage,
          mobile: phone,
          themes: looks,
        }[tab]();
  lastLogs = '';
  live();
  if (tab === 'settings' && W) setupEditor();
  if (tab === 'content' && W) refreshLibrary();
}
function emptyWorlds() {
  return `<section class="empty">${icon('boxes', 44)}<h2>Nessun mondo attivo</h2>${btn('create', 'Crea il primo mondo', 'plus', 'primary')}${trashButton()}</section>`;
}
function worlds() {
  if (!D.worlds.length) return emptyWorlds();
  const cards = D.worlds
    .map(
      (w) => `<section><div class="picture">${label(w)}</div>
    <div class="inside"><h2>${esc(w.name)}</h2><em>Porta ${w.port}${w.remove.world ? '' : ' · Mappa da generare'}</em>${meta(w)}
    <div class="row wrap">${removeButton(w)}${btn('select', 'Apri', 'arrow-right', 'soft', 'data-id="' + w.id + '"')}</div></div></section>`,
    )
    .join('');
  return `<div class="row intro wrap"><p>${D.worlds.length} ${D.worlds.length === 1 ? 'server salvato' : 'server salvati'} sul PC · ${D.worlds.filter((w) => w.status === 'on').length} online</p>${trashButton()}</div><div class="grid worlds">${cards}</div>`;
}
function home() {
  return `<section class="hero"><div class="heroArt"></div><div class="heroBody"><div class="row left">${label()}<span class="uptime" id="uptime"></span></div>
 <h2>${esc(W.name)}</h2>${meta(W)}
 <div class="actions">${controller()}${btn('join', 'Gioca', 'gamepad-2', 'glass')}${mini('folder', 'Apri la cartella del mondo', 'folder-open')}</div></div>
 <button class="credit" data-do="nav" data-tab="themes">${icon(themes[D.theme][1], 15)} ${themes[D.theme][0]}</button></section>
 ${shareStrip()}
 <div class="stats">
 <section class="panel"><div class="row"><h3>${icon('activity')}Risorse del PC</h3><span class="muted fine">Ultimi 60 s</span></div>
 <div class="meters"><div> <span class="dot"></span> CPU <strong id="cpu">—</strong></div><div><span class="dot alt"></span> RAM <strong id="ram">—</strong></div></div>
 <svg id="plot" role="img" aria-label="Carico CPU e RAM del PC negli ultimi 60 secondi" viewBox="0 0 600 108" preserveAspectRatio="none"></svg>
 </section>
 <section class="panel details"><div class="row"><h3>${icon('server')}Server</h3>${mini('settings', 'Configura server', 'settings')}</div>
 <div class="row"><span>${icon('users', 16)} Giocatori</span><b id="numPlayers"></b></div>
 <div class="row"><span>${icon('memory-stick', 16)} RAM assegnata</span><b>${+(W.ram / 1024).toFixed(1)} GB</b></div>
 <div class="row"><span>${icon(W.lan ? 'wifi' : 'monitor', 16)} ${W.lan ? 'Rete locale' : 'Solo PC'}</span><button class="text ip" data-do="copyIP">${address()}${icon('copy', 15)}</button></div></section>
 </div>${terminal(false)}`;
}
function terminal(big) {
  return `<section class="panel term ${big ? 'big' : ''}"><div class="row"><h3>${icon('square-terminal')}Console</h3><div class="actions">${big ? btn('download', 'Esporta', 'download', 'text') : btn('nav', 'Espandi', 'maximize-2', 'text', 'data-tab="console"')}</div></div>
 <div class="logs" id="logs" aria-label="Registro del server" tabindex="0"></div><form id="command">${icon('chevron-right')}<input id="cmd" aria-label="Comando Minecraft" placeholder="${W.status === 'on' ? 'Scrivi un comando…' : 'Avvia il server per inviare comandi'}" autocomplete="off" ${W.status !== 'on' ? 'disabled' : ''}><button aria-label="Invia" class="mini" ${W.status !== 'on' ? 'disabled' : ''}>${icon('send', 16)}</button></form></section>`;
}
function consolePage() {
  return `<div class="row intro">${label()}<div class="actions">${mini('folder', 'File del mondo', 'folder-open')}${controller()}</div></div>
 <div class="actions searchbox">${icon('search')}<input id="filter" type="search" placeholder="Filtra il registro, ad esempio ERROR o WARN" aria-label="Filtra il registro" value="${esc(filter)}"></div>${terminal(true)}`;
}
function graph() {
  const pts = D.history;
  if (!el('plot') || !pts.length) return;
  let last = pts.at(-1);
  el('cpu').textContent = last[0] + '%';
  el('ram').textContent = (((D.total / 1073741824) * last[1]) / 100).toFixed(1) + ' GB';
  let out = [8, 38, 68, 98]
    .map((y) => `<path d="M0 ${y}H600" stroke="var(--line)" stroke-dasharray="4 5"/>`)
    .join('');
  for (const k of [1, 0]) {
    const color = k ? 'var(--second)' : 'var(--accent)',
      x = (i) => 600 - (pts.length - 1 - i) * 10.15,
      y = (i) => 101 - pts[i][k] * 0.96;
    let d = 'M' + x(0) + ' ' + y(0);
    for (let i = 1; i < pts.length; i++) d += ` C${x(i) - 5} ${y(i - 1)},${x(i) - 5} ${y(i)},${x(i)} ${y(i)}`;
    out += `<defs><linearGradient id="a${k}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} V108 H${x(0)}Z" fill="url(#a${k})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" vector-effect="non-scaling-stroke"/><circle cx="598" cy="${y(pts.length - 1)}" r="3" fill="${color}"/>`;
  }
  el('plot').innerHTML = out;
}
function live() {
  const flag = el('hostStatus');
  const publicId = D.internet.address ? D.internet.world : D.worlds.find((w) => w.privateAddress)?.id || '';
  if (flag && flag.dataset.world !== publicId + D.internet.address) {
    const shared = D.worlds.find((w) => w.id === publicId);
    flag.dataset.world = publicId + D.internet.address;
    flag.classList.toggle('publicHost', !!shared);
    flag.title = shared ? 'Condivisione Internet · ' + shared.name : 'Server ospitato su questo PC';
    flag.innerHTML = shared
      ? icon('globe', 16) +
        (D.internet.address ? '<span>Playit attivo</span>' : '<span>Tailscale attivo</span>')
      : icon('monitor', 16) + ' Host locale';
  }
  if (el('playitTime'))
    el('playitTime').textContent = Math.max(0, Math.ceil((D.internet.expires - Date.now()) / 1000)) + ' s';
  if (el('connection'))
    el('connection').textContent = D.mobile.connected
      ? 'Telefono collegato'
      : D.mobile.code
        ? 'In attesa del telefono'
        : 'Codice scaduto';
  if (el('pairtime'))
    el('pairtime').textContent = Math.max(0, Math.ceil((D.mobile.expires - Date.now()) / 1000)) + ' s';
  if (!W) return;
  graph();
  if (el('numPlayers')) el('numPlayers').textContent = W.players.length + ' / ' + W.max;
  if (el('uptime') && W.since) {
    const sec = Math.floor((Date.now() - W.since) / 1000);
    el('uptime').textContent =
      'Attivo da ' +
      Math.floor(sec / 3600) +
      ' h ' +
      (Math.floor(sec / 60) % 60) +
      ' min ' +
      (sec % 60) +
      ' s';
  }
  const l = el('logs');
  if (!l) return;
  const key = JSON.stringify(W.logs) + filter;
  if (key === lastLogs) return;
  lastLogs = key;
  let bottom = l.scrollHeight - l.scrollTop - l.clientHeight < 32;
  let messages = W.logs.length
    ? W.logs
    : [
        ['Kumo', 'Profilo pronto · ' + loaders[W.loader] + ' ' + W.version + ' · Java ' + W.java],
        [
          'Kumo',
          D.runtimes.some((n) => +n >= W.java)
            ? 'In attesa dell’avvio del server.'
            : 'Installa Java ' + W.java + ' prima di iniziare.',
        ],
      ];
  l.innerHTML =
    messages
      .filter(([, m]) => m.toLowerCase().includes(filter.toLowerCase()))
      .map(
        ([time, m]) =>
          `<div class="line"><time>${time}</time><span class="${/ERROR|Errore|Exception/.test(m) ? 'err' : /WARN/.test(m) ? 'warn' : /Done \(|Profilo pronto|^>/.test(m) ? 'ok' : ''}">${esc(m)}</span></div>`,
      )
      .join('') || '<p>Nessun messaggio corrispondente.</p>';
  if (bottom || tab === 'home') l.scrollTop = l.scrollHeight;
}
async function sync(force = false) {
  const current = ++serial,
    old = D;
  let data = await api('state');
  if (!old || JSON.stringify(old.art) !== JSON.stringify(data.art)) {
    await loadPictures(data.art);
    activeTheme = '';
    force = true;
  }
  if (current !== serial) return;
  D = data;
  W = D.worlds.find((w) => w.id === id) || D.worlds[0];
  if (
    old &&
    ((W?.id || '') !== id || old.worlds.find((w) => w.id === id)?.remove.world !== W?.remove.world) &&
    tab !== 'new'
  ) {
    closeModal();
    force = true;
  }
  id = W?.id || '';
  localStorage.world = id;
  if (
    tab === 'mobile' &&
    old &&
    (old.mobile.connected !== D.mobile.connected ||
      !!old.mobile.code !== !!D.mobile.code ||
      old.mobile.address !== D.mobile.address ||
      old.tailnet.join() !== D.tailnet.join() ||
      old.ips.join() !== D.ips.join() ||
      old.internet.linked !== D.internet.linked)
  )
    force = true;
  const status =
    D.worlds
      .map((w) => w.id + w.status + w.privateAddress + w.players.join(',') + JSON.stringify(w.operators))
      .join('/') +
    JSON.stringify(D.trash) +
    JSON.stringify(D.internet) +
    D.tailnet.join(',');
  if (old)
    for (let w of D.worlds) {
      const prev = old.worlds.find((x) => x.id === w.id)?.status;
      if (prev && prev !== w.status && w.status === 'on') toast(w.name + ' è online!');
      if (prev && prev !== w.status && w.status === 'error')
        toast(w.logs.at(-1)?.[1] || 'Errore all’avvio', true);
    }
  if (old && old.internet.address !== D.internet.address && D.internet.address)
    toast('Indirizzo pubblico pronto. Puoi copiarlo in Internet.');
  if (
    force ||
    !old ||
    (lastStatus !== status && ['home', 'console', 'players', 'worlds', 'internet'].includes(tab))
  )
    render();
  else live();
  lastStatus = status;
}
