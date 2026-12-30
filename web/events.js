'use strict';
function joinDialog() {
  const opts = {};
  if (D.launchers.includes('official')) opts.official = 'Minecraft Launcher';
  if (D.launchers.includes('tl')) opts.tl = 'TLauncher';
  opts.none = 'Solo aggiunta manuale';
  modal(
    'Gioca su ' + esc(W.name),
    `<p>Usa Minecraft ${W.version} · ${loaders[W.loader]}. Chiudi il gioco prima di aggiornare la lista multiplayer.</p>
 <label>Su questo PC<input readonly value="127.0.0.1:${W.port}"></label>
 ${W.lan ? '<label>Altri giocatori nella rete locale<input readonly value="' + D.ips.map((ip) => ip + ':' + W.port).join(' · ') + '"></label>' : '<p>Per invitare altri giocatori abilita “Apri in rete” nelle impostazioni.</p>'}
 <label>Launcher<select id="launcher">${opt(opts, Object.keys(opts)[0])}</select></label>
 <label class="row switch">Salva nome e IP in .minecraft/servers.dat<input type="checkbox" id="addServer" checked></label><p>Kumo crea una copia della lista prima di modificarla. Se usi una cartella di gioco diversa, aggiungi il server manualmente.</p>`,
    btn('copyIP', 'Copia IP', 'copy', 'soft') + btn('launch', 'Continua', 'gamepad-2', 'primary'),
  );
}
function switcher() {
  modal(
    'Scegli un mondo',
    D.worlds
      .map(
        (w) =>
          `<button class="listed row" data-do="select" data-id="${w.id}"><span>${esc(w.name)}</span>${label(w)}</button>`,
      )
      .join(''),
    btn('create', 'Nuovo mondo', 'plus', 'primary'),
  );
}
async function startServer() {
  if (!D.eula) {
    modal(
      'Primo avvio',
      `<p>Per scaricare ed eseguire il server ufficiale leggi la ${link('https://aka.ms/MinecraftEULA', 'licenza Minecraft')} e l’${link('https://privacy.microsoft.com/privacystatement', 'informativa privacy')}.</p><label class="row switch">Ho letto e accetto l’EULA Minecraft<input type="checkbox" id="agree"></label>`,
      btn('close', 'Annulla', '', 'text') + btn('agree', 'Accetta e avvia', 'play', 'primary'),
    );
    return;
  }
  await api('start');
  await sync(true);
}
async function transfer(b, file) {
  if (!isIdle()) throw Error('Ferma il server prima di installare contenuti.');
  if (
    !confirm(
      (kind === 'map'
        ? 'Sostituire la mappa attiva dopo il backup?'
        : kind === 'modpack'
          ? 'Importare il modpack? I file di configurazione possono essere sovrascritti.'
          : 'Aggiungere il contenuto?') +
        '\nInstalla solo file di provenienza fidata. Le mod possono eseguire codice sul PC.',
    )
  )
    return;
  toast('Importazione in corso. Puoi seguirla dalla console.');
  const msg = file
    ? await net('/upload?' + new URLSearchParams({ id, kind, name: file.name }), file)
    : await api('install', b);
  toast(msg);
  await sync();
}
async function handle(a, d) {
  switch (a) {
    case 'nav':
      return go(d.tab);
    case 'menu':
      document.body.classList.toggle('drawer');
      return;
    case 'home':
    case 'cancelNew':
      return go('home');
    case 'switch':
      return switcher();
    case 'select':
      closeModal();
      id = d.id;
      tab = 'home';
      await sync(true);
      document.body.classList.remove('drawer');
      window.scrollTo(0, 0);
      return;
    case 'create':
      closeModal();
      document.body.classList.remove('drawer');
      return create();
    case 'settings':
      return go('settings');
    case 'close':
      return closeModal();
    case 'join':
      return joinDialog();
    case 'copyIP':
      await navigator.clipboard.writeText(address());
      return toast('Copiato · ' + address());
    case 'launch': {
      const add = el('addServer').checked,
        which = el('launcher').value;
      if (!add && which === 'none') return closeModal();
      await api('launch', { which, add });
      closeModal();
      return toast(add ? 'Lista server aggiornata' : 'Launcher aperto');
    }
    case 'start':
      return startServer();
    case 'agree':
      if (!el('agree').checked) throw Error('Leggi e accetta la licenza prima di continuare.');
      await api('accept', { agree: true });
      D.eula = true;
      closeModal();
      return startServer();
    case 'stop':
      await api('stop');
      break;
    case 'sound':
      await api('sound', { sound: !D.sound });
      D.sound = !D.sound;
      if (tab !== 'new') head();
      return toast(D.sound ? 'Suono attivo' : 'Suono disattivato');
    case 'folder':
    case 'backups':
      return api('folder', { backup: a === 'backups' });
    case 'backup':
      toast('Creazione del backup…');
      await api('backup');
      return toast('Backup ZIP completato');
    case 'archive':
      if (!confirm('Archiviare ' + W.name + '? I file saranno conservati nella cartella archivio di Kumo.'))
        return;
      await api('archive');
      id = '';
      tab = 'worlds';
      break;
    case 'quit':
      if (confirm('Chiudere Kumo e disconnettere il telefono?')) {
        await api('quit');
        document.body.innerHTML = '<main><h1>Kumo è chiuso</h1><p>Ora puoi chiudere la finestra.</p></main>';
        clearInterval(poll);
        window.close();
      }
      return;
    case 'download': {
      const url = URL.createObjectURL(
        new Blob([W.logs.map((l) => l.join(' ')).join('\n')], { type: 'text/plain' }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kumo-console.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return;
    }
    case 'theme':
      await api('theme', { theme: d.theme });
      break;
    case 'resetPic':
      localStorage.removeItem('pic-' + D.theme);
      theme();
      return render();
    case 'pair':
      await api('pair', { ip: el('lanip').value });
      break;
    case 'unpair':
      await api('unpair');
      break;
    case 'player':
      el('player').value = d.player;
      el('operation').focus();
      return;
    case 'discover':
    case 'installed':
      mode = a;
      return render();
    case 'category':
      kind = d.kind;
      if (kind === 'map' && source === 'mr') source = 'cf';
      q = '';
      return render();
    case 'install':
      return transfer({ kind, source, project: items[d.i].id });
    case 'copyPack':
      await api('copy', files[d.i]);
      return toast('Copiato in .minecraft/resourcepacks. Attivalo nel gioco.');
    case 'toggle':
      await api('toggle', files[d.i]);
      return refreshLibrary();
    case 'key':
      return modal(
        'CurseForge',
        `<p>Incolla la tua chiave ${link('https://console.curseforge.com/', 'CurseForge Core')}. Resta in memoria solo durante questa sessione. Senza chiave puoi cercare sul sito e importare i file.</p><label>Chiave API<input id="cfkey" type="password" autocomplete="off"></label>`,
        btn('clearKey', 'Rimuovi', '', 'text') + btn('saveKey', 'Usa chiave', 'key-round', 'primary'),
      );
    case 'saveKey':
    case 'clearKey':
      await api('apiKey', { key: a === 'clearKey' ? '' : el('cfkey').value });
      closeModal();
      break;
  }
  await sync(true);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-do],#veil');
  if (!b || b.disabled) return;
  try {
    b.disabled = true;
    await handle(b.dataset.do, b.dataset);
  } catch (e) {
    toast(e.message, true);
  } finally {
    b.disabled = false;
  }
});
document.addEventListener('change', async (e) => {
  const x = e.target;
  try {
    if (x.id === 'source') {
      source = x.value;
      q = el('query').value.trim();
      await refreshLibrary();
    }
    if (x.id === 'upload' && x.files.length) {
      let f = x.files[0];
      x.value = '';
      await transfer(null, f);
    }
    if (x.id === 'banner' && x.files.length) {
      const f = x.files[0];
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 2097152)
        throw Error('Scegli un’immagine fino a 2 MB');
      const reader = new FileReader();
      reader.onload = () => {
        try {
          localStorage.setItem('pic-' + D.theme, reader.result);
          theme();
          render();
        } catch {
          toast('Spazio insufficiente per questa immagine', true);
        }
      };
      reader.readAsDataURL(f);
    }
  } catch (e) {
    toast(e.message, true);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'filter') {
    filter = e.target.value;
    live();
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    if (e.target.id === 'command') {
      await api('command', { cmd: el('cmd').value });
      el('cmd').value = '';
      await sync();
    }
    if (e.target.id === 'manage') {
      const op = el('operation').value,
        name = el('player').value;
      if (op === 'op' && !confirm('Dare i permessi di amministratore a ' + name + '?')) return;
      await api('command', { cmd: op + ' ' + name });
      await sync();
    }
    if (e.target.id === 'search') {
      q = el('query').value.trim();
      source = el('source').value;
      await refreshLibrary();
    }
  } catch (e) {
    toast(e.message, true);
  }
});
async function pollNow() {
  try {
    await sync();
  } catch (e) {
    toast('Connessione assente. Riapri Kumo dalla barra di Windows.', true);
  }
}
const poll = setInterval(pollNow, 1800);
pollNow();
