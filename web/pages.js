'use strict';
let versions = [
  '26.4.1',
  '26.3',
  '26.2',
  '26.1.2',
  '26.1',
  '1.21.11',
  '1.21.10',
  '1.21.8',
  '1.21.5',
  '1.21.4',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.1',
  '1.19.4',
  '1.19.2',
  '1.18.2',
];
const biomes = {
  plains: 'Pianura',
  forest: 'Foresta',
  desert: 'Deserto',
  jungle: 'Giungla',
  snowy_plains: 'Pianura innevata',
  cherry_grove: 'Ciliegeto · da 1.20',
  taiga: 'Taiga',
  savanna: 'Savana',
  ocean: 'Oceano',
  beach: 'Spiaggia',
  badlands: 'Calanchi',
  swamp: 'Palude',
  mangrove_swamp: 'Mangrovie · da 1.19',
  flower_forest: 'Foresta fiorita',
  dark_forest: 'Foresta oscura',
  meadow: 'Prato',
  mushroom_fields: 'Campi di funghi',
  ice_spikes: 'Guglie di ghiaccio',
  frozen_peaks: 'Cime ghiacciate',
  pale_garden: 'Giardino pallido · da 1.21.4',
};
const categories = {
  mod: 'Mod',
  resourcepack: 'Texture e risorse',
  datapack: 'Datapack / add-on Java',
  modpack: 'Modpack',
  map: 'Mappe',
};
function editor(w, fresh) {
  const lock = !fresh && w.generated;
  const text = (k, title, placeholder = '', attr = '') =>
    `<label>${title}<input name="${k}" placeholder="${placeholder}" value="${esc(w[k])}" ${attr}></label>`;
  const num = (k, title, min, max) =>
    text(k, title, '', `type="number" step="1" min="${min}" max="${max}" required`);
  const sel = (k, title, opts, disabled = false) =>
    `<label>${title}<select name="${k}" ${disabled ? 'disabled' : ''}>${opt(opts, w[k])}</select></label>`;
  const sw = (k, title, desc = '', disabled = false) =>
    `<label class="row switch"><span>${title}${desc ? '<em>' + desc + '</em>' : ''}</span><input type="checkbox" name="${k}" ${w[k] ? 'checked' : ''} ${disabled ? 'disabled' : ''}></label>`;
  const group = (title, ico, content, opened = false) =>
    `<details ${opened ? 'open' : ''}><summary>${icon(ico)}${title}${icon('chevron-down')}</summary><div class="fields">${content}</div></details>`;
  return `<form id="editor" data-fresh="${+fresh}">
 ${!fresh ? `<div class="row intro">${label()}<div class="actions">${btn('backup', 'Backup ZIP', 'archive', 'soft')}${mini('backups', 'Apri backup', 'folder-open')}${btn('archive', 'Archivia', 'archive', 'text')}</div></div>` : ''}
 ${!fresh && !isIdle() ? '<p class="notice">Ferma il server prima di salvare le modifiche.</p>' : ''}
 ${group('Minecraft e server', 'server', text('name', 'Nome del mondo', 'Il mio mondo', 'maxlength="48" required') + sel('version', 'Versione Minecraft', same([...new Set([w.version, ...versions])])) + sel('loader', 'Software server', loaders) + text('loaderVersion', 'Versione loader', 'Automatica · consigliata') + num('ram', 'RAM massima (MB)', 1024, 65536) + num('port', 'Porta di gioco', 1024, 65535) + '<p id="compat" class="full"></p>', true)}
 ${group('Generazione e modalità', 'earth', sel('mode', 'Modalità di gioco', modes) + sel('difficulty', 'Difficoltà', { peaceful: 'Pacifica', easy: 'Facile', normal: 'Normale', hard: 'Difficile' }) + text('seed', 'Seed', 'Vuoto per un seed casuale', lock ? 'disabled' : '') + sel('type', 'Tipo di mondo', { normal: 'Normale', flat: 'Piatto', single: 'Bioma singolo', large_biomes: 'Biomi estesi', amplified: 'Amplificato' }, lock) + sel('biome', 'Bioma · piatto o singolo', biomes, lock) + sw('structures', 'Genera strutture', 'Villaggi, templi e altre strutture', lock) + (lock ? '<p class="full">Terreno già generato. Per cambiare seed o bioma crea un mondo.</p>' : ''), true)}
 ${group('Rete e giocatori', 'users', num('max', 'Giocatori massimi', 1, 1000) + num('spawn', 'Protezione spawn (blocchi)', 0, 10000) + sw('lan', 'Apri in rete', 'Consenti connessioni sulle interfacce del PC') + sw('online', 'Verifica account Microsoft', 'Disattiva per la modalità offline / TLauncher') + '<p class="full notice" id="offline">Senza verifica, chiunque può usare un nome altrui, anche quello di un operatore. Usa solo reti fidate. Gli inventari possono cambiare.</p>' + sw('whitelist', 'Lista consentiti', 'Gestiscila dalla pagina Giocatori') + sw('pvp', 'Danno tra giocatori') + text('motd', 'Messaggio nella lista server', 'Nome del mondo') + num('idle', 'Inattività in minuti (0 = mai)', 0, 1440) + '<p class="full">La protezione spawn richiede almeno un operatore. Per giocare da un altro PC, attiva la rete e condividi l’indirizzo LAN.</p>', true)}
 ${group('Regole di gioco', 'swords', sw('daylight', 'Ciclo giorno / notte') + sw('weather', 'Cambiamenti meteo') + sw('inventory', 'Mantieni inventario') + sw('hardcore', 'Hardcore') + sw('grief', 'Danni dei mob ai blocchi') + sw('mobs', 'Genera creature') + sw('regen', 'Rigenerazione naturale') + sw('commandBlocks', 'Blocchi di comando') + sw('flight', 'Consenti volo') + sw('forceMode', 'Forza modalità all’ingresso') + sw('advances', 'Annuncia progressi') + num('sleep', 'Dormienti necessari (%)', 0, 100) + num('tick', 'Velocità tick casuali', 0, 1000) + num('view', 'Distanza visiva (chunk)', 3, 32) + num('simulation', 'Distanza simulazione (chunk)', 3, 32))}
 ${group('Pacchetto risorse', 'package', text('resource', 'Link HTTPS allo ZIP', 'https://…') + text('hash', 'SHA-1 facoltativo', '40 cifre esadecimali') + sw('requirePack', 'Obbligatorio per entrare'))}
 <div class="actions end sticky">${btn(fresh ? 'cancelNew' : 'home', 'Annulla', '', 'text')}<button class="primary" ${!fresh && !isIdle() ? 'disabled' : ''}>${icon(fresh ? 'plus' : 'save')}${fresh ? 'Crea mondo' : 'Salva modifiche'}</button></div></form>`;
}
function setupEditor() {
  const form = el('editor'),
    f = form.elements;
  function update() {
    const v = f.version.value,
      n = !v.startsWith('1.') ? 25 : v.localeCompare('1.20.5', 'en', { numeric: true }) >= 0 ? 21 : 17;
    let avail = D.runtimes.some((x) => Number(x) >= n);
    el('compat').innerHTML =
      'Minecraft ' +
      esc(v) +
      ' · Java ' +
      n +
      (D.runtimes.includes(String(n))
        ? ' disponibile'
        : avail
          ? ' consigliato · disponibile una versione più recente'
          : ' richiesto · ' + link('https://adoptium.net/temurin/releases/', 'Scarica Java')) +
      ' · <span id="vsource">' +
      (versions.length > 20 ? 'Elenco Mojang' : 'Elenco locale') +
      '</span>';
    f.loaderVersion.disabled = f.loader.value === 'vanilla';
    f.biome.disabled = f.type.disabled || !['single', 'flat'].includes(f.type.value);
    el('offline').hidden = f.online.checked;
  }
  update();
  form.onchange = (ev) => {
    if ([f.version, f.loader].includes(ev.target)) f.loaderVersion.value = '';
    update();
  };
  api('versions')
    .then((v) => {
      if (!v.length || el('editor') !== form) return;
      versions = v;
      const val = f.version.value;
      f.version.innerHTML = opt(same([...new Set([...v, val])]), val);
      update();
    })
    .catch(() => {});
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = {};
    for (let k in D.defaults) {
      const input = f.namedItem(k);
      data[k] =
        input.type === 'checkbox'
          ? input.checked
          : input.type === 'number'
            ? Number(input.value)
            : input.value;
    }
    if (
      !data.online &&
      data.lan &&
      !confirm(
        'Gli altri PC potranno entrare senza verificare il nome. Usare solo con persone fidate. Continuare?',
      )
    )
      return;
    const fresh = form.dataset.fresh === '1';
    if (
      !fresh &&
      W.generated &&
      (data.version !== W.version || data.loader !== W.loader) &&
      !confirm('Kumo farà prima un backup. Cambiare versione o loader può danneggiare la mappa. Continuare?')
    )
      return;
    try {
      const submit = form.querySelector('button.primary');
      submit.disabled = true;
      const result = await api(fresh ? 'create' : 'save', { data });
      if (fresh) id = result.id;
      tab = 'home';
      await sync(true);
      window.scrollTo(0, 0);
      toast(fresh ? 'Mondo creato' : 'Impostazioni salvate');
    } catch (e) {
      toast(e.message, true);
      form.querySelector('button.primary').disabled = false;
    }
  };
}
function create() {
  let port = 25565;
  while (D.worlds.some((w) => w.port === port)) port++;
  tab = 'new';
  sidebar();
  el('head').innerHTML =
    '<div class="actions">' + mini('cancelNew', 'Indietro', 'arrow-left') + '<h1>Nuovo mondo</h1></div>';
  el('page').innerHTML = editor({ ...D.defaults, name: '', port }, true);
  setupEditor();
  window.scrollTo(0, 0);
  el('editor').elements.namedItem('name').focus();
}
function players() {
  return `<section class="panel"><div class="row"><h3>${icon('users')}Giocatori online · ${W.players.length} / ${W.max}</h3>${label()}</div><p>${W.whitelist ? 'Lista consentiti attiva' : 'Lista consentiti disattivata'} · ${W.online ? 'Account verificati' : 'Accesso offline'}</p>
 ${W.players.map((p) => `<div class="row listed"><b>${esc(p)}</b>${btn('player', 'Gestisci', 'settings', 'soft', 'data-player="' + esc(p) + '"')}</div>`).join('') || '<p>Nessun giocatore connesso.</p>'}
 <form class="actions wrap" id="manage"><input required id="player" aria-label="Nome giocatore" pattern="[a-zA-Z0-9_]{1,16}" placeholder="Nome giocatore"><select id="operation" aria-label="Azione">${opt({ 'whitelist add': 'Consenti ingresso', 'whitelist remove': 'Rimuovi dalla lista', op: 'Assegna operatore', deop: 'Revoca operatore', kick: 'Espelli', ban: 'Bandisci', pardon: 'Rimuovi ban' }, 'whitelist add')}</select><button class="primary" ${W.status !== 'on' ? 'disabled' : ''}>Esegui</button></form>
 <p>${W.status !== 'on' ? 'Avvia il server per gestire i giocatori. ' : ''}I risultati compaiono nella console.</p></section>${terminal(false)}`;
}
function phone() {
  const m = D.mobile;
  return `<section class="panel"><h2>${icon('smartphone', 23)} Kumo Remote</h2><p>Installa l’APK sul telefono e collegalo alla stessa rete privata del PC. Potrai scegliere il mondo, avviare o fermare il server, seguire la console e scrivere in chat.</p>
 ${m.address ? `<h3 id="connection"></h3><div class="fields"><label>Indirizzo del PC<input readonly value="${m.address}"></label><label>Impronta del PC<input readonly value="${m.pin}"></label>${m.code ? `<label>Codice monouso · <span id="pairtime"></span><input readonly value="${m.code}"></label>` : ''}</div><p>Il codice vale cinque minuti e ammette cinque tentativi. Un nuovo abbinamento revoca quello precedente.</p>` : ''}
 <div class="actions wrap"><select id="lanip" aria-label="IP del PC">${opt(same(D.ips), m.address)}</select>${btn('pair', m.address ? 'Nuovo codice' : 'Attiva collegamento', 'smartphone', 'primary', D.ips.length ? '' : 'disabled')}${m.address ? btn('unpair', 'Disattiva', 'power', 'stop') : ''}</div><p>${D.ips.length ? 'Connessione HTTPS sulla porta 17436. Se richiesto, consenti l’accesso solo sulla rete privata.' : 'Nessuna rete privata trovata. Verifica Wi-Fi o Ethernet.'} Kumo deve restare aperto sul PC.</p></section>`;
}
function looks() {
  const t = themes[D.theme];
  return `<div class="grid themes">${Object.entries(themes)
    .map(
      ([k, [name, g]]) =>
        `<button class="choice ${k === D.theme ? 'chosen' : ''}" data-do="theme" data-theme="${k}" style="--image:url('${picture(k)}')"><div class="picture"></div><div class="row"><b>${icon(g)} ${name}</b>${k === D.theme ? icon('circle-check') : ''}</div></button>`,
    )
    .join('')}</div>
 <section class="panel"><h3>${icon('image')}Banner · ${t[0]}</h3><p>Personalizza il tema su questo PC con una tua immagine panoramica JPG, PNG o WebP fino a 2 MB. Ogni tema cambia anche pulsanti, icone, pannelli e colori dell’app collegata.</p>
 <div class="actions wrap"><label class="file">${icon('upload')}Scegli immagine<input type="file" id="banner" accept="image/png,image/jpeg,image/webp"></label>${btn('resetPic', 'Ripristina', 'rotate-ccw', 'text')}${link('https://it.pinterest.com/search/pins/?q=' + encodeURIComponent(t[2]), 'Cerca su Pinterest')}</div></section>`;
}
let kind = 'mod',
  source = 'mr',
  q = '',
  items = [],
  files = [],
  mode = 'discover',
  sequence = 0;
function content() {
  return `<div class="row wrap intro"><div class="actions tabs">${btn('discover', 'Esplora', 'compass', mode === 'discover' ? 'active' : 'text')}${btn('installed', 'Installati', 'package', mode === 'installed' ? 'active' : 'text')}</div><span class="muted">${loaders[W.loader]} · ${W.version}</span></div>
 <section class="panel"><div class="actions wrap categories">${Object.entries(categories)
   .map(([k, n]) => btn('category', n, '', kind === k ? 'active' : 'text', 'data-kind="' + k + '"'))
   .join('')}</div>
 ${mode === 'discover' ? `<form class="actions wrap" id="search"><select id="source" aria-label="Catalogo">${opt({ mr: 'Modrinth', cf: 'CurseForge', planet: 'Planet Minecraft', maps: 'Minecraft Maps', bed: 'MCPEDL · Bedrock' }, source)}</select><input id="query" maxlength="100" type="search" aria-label="Cerca contenuti" value="${esc(q)}" placeholder="Cerca ${categories[kind].toLowerCase()}…"><button class="primary">${icon('search')}Cerca</button></form>` : ''}
 <div class="row wrap import"><label class="file">${icon('upload')}Importa ${kind === 'mod' ? '.jar' : kind === 'modpack' ? '.zip / .mrpack' : '.zip'}<input id="upload" type="file" accept="${kind === 'mod' ? '.jar' : kind === 'modpack' ? '.zip,.mrpack' : '.zip'}"></label>${btn('key', D.cf ? 'Chiave CurseForge attiva' : 'Chiave CurseForge', 'key-round', 'text')}</div>
 <p>${{ mod: 'Installa solo mod per server da fonti fidate. Controlla dipendenze, versione e loader.', map: 'Scegli una mappa Java ZIP con level.dat. La mappa attuale verrà salvata prima della sostituzione.', modpack: 'Usa un mondo nuovo con il loader del pacchetto. Preferisci lo ZIP server. I manifest CurseForge richiedono la chiave API.', datapack: 'Gli add-on per Java sono datapack ZIP. I file Bedrock .mcaddon e .mcpack non funzionano sul server Java.', resourcepack: 'Il download dal catalogo configura il pacchetto sul server. Per gli ZIP locali usa Copia nel client.' }[kind]}</p></section>
 <div id="results" class="results" aria-live="polite"></div>`;
}
function external() {
  const term = encodeURIComponent(q),
    slug = {
      mod: 'mc-mods',
      modpack: 'modpacks',
      resourcepack: 'texture-packs',
      map: 'worlds',
      datapack: 'data-packs',
    }[kind];
  return {
    cf:
      'https://www.curseforge.com/minecraft/search?page=1&pageSize=20&sortBy=relevancy&class=' +
      slug +
      '&search=' +
      term,
    planet: 'https://www.planetminecraft.com/projects/?keywords=' + term,
    maps: 'https://www.minecraftmaps.com/search?searchword=' + term,
    bed: 'https://mcpedl.com/?s=' + term,
  }[source];
}
async function refreshLibrary() {
  const r = el('results'),
    request = ++sequence;
  if (!r) return;
  r.innerHTML = '<p>Caricamento…</p>';
  try {
    if (mode === 'installed') {
      files = (await api('installed')).filter((f) => f.kind === kind);
      r.innerHTML =
        files
          .map(
            (f, i) =>
              `<section class="row listed wrap"><b>${esc(f.name)}</b><div class="actions">${kind === 'resourcepack' && !f.name.endsWith('.disabled') ? btn('copyPack', 'Copia nel client', 'copy', 'soft', 'data-i="' + i + '"') : ''}${btn('toggle', f.name.endsWith('.disabled') ? 'Abilita' : 'Disabilita', 'toggle-left', 'text', 'data-i="' + i + '"')}</div></section>`,
          )
          .join('') ||
        '<p>' +
          (kind === 'map'
            ? 'La mappa attiva è nella cartella world.'
            : kind === 'modpack'
              ? 'Le mod dei pacchetti sono elencate nella categoria Mod.'
              : 'Nessun file in questa categoria.') +
          '</p>';
      return;
    }
    if (source === 'mr' && kind === 'map') {
      r.innerHTML = '<p>Scegli CurseForge, Planet Minecraft o Minecraft Maps per cercare mappe.</p>';
      return;
    }
    if (!['cf', 'mr'].includes(source) || (source === 'cf' && !D.cf)) {
      r.innerHTML = `<section class="panel"><h3>${icon('external-link')}Ricerca sul sito</h3><p>${source === 'cf' ? 'Con la chiave API puoi vedere i risultati qui. ' : ''}${source === 'bed' ? 'Gli add-on Bedrock richiedono un server Bedrock.' : 'Scarica un file compatibile e usa Importa.'}</p>${link(external(), 'Apri ' + esc(el('source').selectedOptions[0].text) + ' · ' + esc(q || categories[kind]))}</section>`;
      return;
    }
    const found = await api('search', { kind, source, q });
    if (request !== sequence) return;
    items = found;
    r.innerHTML =
      items
        .map(
          (item, i) =>
            `<section class="result"><img alt="" loading="lazy" src="${esc(item.icon || '/mark.svg')}"><div><h3>${esc(item.title)}</h3><p>${esc(item.desc)}</p><div class="row wrap">${link(item.url, 'Scheda')}<span class="fine muted">${Intl.NumberFormat('it', { notation: 'compact' }).format(item.downloads)} download</span></div></div>${btn('install', item.clientOnly ? 'Solo client' : 'Aggiungi', 'download', 'soft', 'data-i="' + i + '" ' + (item.clientOnly ? 'disabled' : ''))}</section>`,
        )
        .join('') || '<p>Nessun risultato compatibile. Prova un’altra ricerca o versione.</p>';
  } catch (e) {
    r.innerHTML = '<p class="notice">' + esc(e.message) + '</p>';
  }
}
