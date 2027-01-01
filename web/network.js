'use strict';
let mobileMode = '';
let gameNetwork = '';
function privatePanel() {
  const address = W.privateAddress,
    ready = D.tailnet.length > 0;
  const current = address
    ? `<p>Invia agli amici questo indirizzo privato. In Minecraft Java scegliete Multigiocatore → Aggiungi server.</p>
 <div class="addressBar row wrap"><strong>${esc(address)}</strong>${btn('copyPrivate', 'Copia indirizzo', 'copy', 'primary')}</div>
 <div class="row wrap">${btn('invitePrivate', 'Copia invito con versione', 'file-text', 'text')}${W.lan ? '' : btn('privateOff', 'Chiudi partita privata', 'square', 'stop')}</div>
 ${W.lan ? '<p class="notice">Apri in rete è attivo. Minecraft accetta connessioni sia dalla LAN sia da Tailscale. Per interromperle arresta il mondo. Per controllare gli ingressi Tailscale separatamente disattiva Apri in rete prima di riavviare.</p>' : ''}`
    : `<p>Gioca con le persone autorizzate sulla tua rete Tailscale, anche da un altro Wi-Fi o con dati mobili.</p>
 ${ready ? '<p>Tailscale rilevato · ' + esc(D.tailnet[0]) + '</p>' : '<p class="notice">Connetti Tailscale sul PC e premi Rileva rete.</p>'}
 ${W.lan ? '<p class="notice">Apri in rete è attivo. Quando il mondo è online, puoi copiare l’indirizzo Tailscale e continuare a giocare anche in LAN. Per usare solo Tailscale disattiva Apri in rete.</p>' : ''}
 <div class="actions wrap">${W.status === 'on' ? (W.lan ? '' : btn('privateOn', 'Avvia partita privata', 'shield-check', 'primary', !ready ? 'disabled' : '')) : controller()}
 ${btn('netRefresh', 'Rileva rete', 'refresh-cw', 'soft')}${btn('settings', 'Impostazioni', 'settings', 'text')}</div>`;
  return `<section class="panel shareCard"><div class="row wrap"><h3>${icon('shield-check')}Minecraft Java · Tailscale</h3><span class="status ${address ? 'on' : 'off'}"><i></i>${address ? 'Partita attiva' : 'Non condiviso'}</span></div>
 <div class="shareMain"><h2>${esc(W.name)}</h2>${meta(W)}${current}</div>
 ${D.internet.world === W.id ? '<p class="notice">Anche Playit è attivo. Chiudilo nella scheda Playit per consentire solo gli ingressi privati.</p>' : ''}
 <div class="networkNote">${icon('users', 17)}<span>${W.online ? 'Verifica account attiva' : 'Verifica account disattivata'} · ${W.whitelist ? 'Lista consentiti attiva' : 'Lista consentiti disattivata'}</span></div></section>
 <section class="panel"><h3>${icon('users')}Invita gli amici</h3>
 <ol class="guide"><li>Installa ${link('https://tailscale.com/download', 'Tailscale')} sui PC che userete per giocare. Ognuno accede con il proprio account.</li>
 <li>Se gli amici non sono già autorizzati, apri ${link('https://login.tailscale.com/admin/machines', 'Dispositivi Tailscale')}, scegli il PC host e usa “Share”. Invia privatamente il link e attendi che lo accettino. ${link('https://tailscale.com/docs/features/sharing', 'Guida alla condivisione')}</li>
 <li>${W.lan ? 'Avvia il mondo e copia l’invito.' : 'Avvia il mondo, premi “Avvia partita privata” e copia l’invito.'} Servono la stessa versione Java e le mod richieste.</li></ol>
 <p>La condivisione del PC su Tailscale può rendere raggiungibili altri servizi. Limita l’accesso alla porta TCP ${W.port} nelle regole di rete. Tieni privati i dati di abbinamento dell’APK.</p></section>`;
}
const internetLabels = {
  off: 'Privato',
  error: 'Da controllare',
  download: 'Verifica di Playit',
  setup: 'Preparazione',
  claim: 'Autorizzazione richiesta',
  connect: 'Connessione',
  pending: 'Creazione del tunnel',
  manual: 'Configura il tunnel',
  open: 'Indirizzo pubblico attivo',
};
const internetBadge = (p) =>
  `<span class="status ${p.phase === 'open' ? 'on' : p.phase === 'off' ? 'off' : p.phase === 'error' ? 'error' : 'starting'}"><i></i>${internetLabels[p.phase]}</span>`;
function shareStrip() {
  if (W.privateAddress && D.internet.world !== W.id)
    return `<section class="shareStrip row wrap shared"><div class="actions"><span class="netIcon">${icon('shield-check', 19)}</span><div><b>Multiplayer Tailscale</b><em>Minecraft Java · ${W.version}</em></div></div><div class="actions wrap">${btn('copyPrivate', esc(W.privateAddress), 'copy', 'soft publicIP')}${btn('privatePanel', 'Gestisci', 'arrow-right', 'text')}</div></section>`;
  const p = D.internet,
    active = p.world === W.id && p.address;
  return `<section class="shareStrip row wrap ${active ? 'shared' : ''}"><div class="actions"><span class="netIcon">${icon('globe', 19)}</span><div><b>${active ? 'Indirizzo Internet' : 'Gioca con gli amici'}</b><em>${active ? 'Minecraft Java · ' + W.version : p.world && p.world !== W.id ? 'Stai condividendo un altro mondo.' : p.phase === 'off' ? 'Invita da altre reti, anche con dati mobili.' : internetLabels[p.phase]}</em></div></div>
 <div class="actions wrap">${active ? btn('copyPublic', esc(p.address), 'copy', 'soft publicIP') : ''}${btn('nav', active ? 'Gestisci' : 'Internet', 'arrow-right', 'text', 'data-tab="internet"')}</div></section>`;
}
function shareDialog(action) {
  const sharing = action === 'share',
    manual = action === 'manualLink',
    linked = D.internet.linked;
  const copy = sharing
    ? `<p>Chi conosce l’indirizzo pubblico potrà raggiungere <b>${esc(W.name)}</b>. Kumo usa lo stesso indirizzo anche quando scegli un altro mondo. Chiudi la condivisione quando hai finito.</p>
 ${!W.whitelist ? '<p class="notice">La lista consentiti è spenta. Per limitare l’ingresso ai tuoi amici, attivala in Impostazioni e aggiungi i nomi in Giocatori.</p>' : ''}
 ${!W.online ? '<p class="notice">Verifica account disattivata. Un estraneo può usare il nome di un operatore e ottenere i suoi permessi, anche con la lista consentiti attiva.</p><label class="row switch">Accetto il rischio di esporre questo mondo offline<input type="checkbox" id="confirmOffline"></label>' : ''}`
    : '';
  modal(
    sharing ? 'Condividi questo mondo' : 'Associa il PC a Playit',
    copy +
      `<p>Kumo usa il client ${link('https://github.com/playit-cloud/playit-agent/releases/tag/v2.1.1', 'Playit 2.1.1')} scaricato da GitHub e ne verifica l’impronta. Non installa un servizio Windows. ${!linked ? 'Autorizza il nuovo agente sulla pagina ufficiale di Playit. La chiave viene salvata su questo PC.' : ''}</p>
 ${manual ? '<p>Crea un agente dedicato. Al primo avvio dovrai creare il tunnel Minecraft Java nella dashboard di Playit.</p>' : ''}
 <p class="fine">${link('https://playit.gg/terms', 'Condizioni Playit')} · ${link('https://playit.gg/privacy-policy', 'Privacy')}</p>`,
    btn('close', 'Annulla', '', 'text') +
      btn(
        sharing ? 'confirmShare' : 'confirmLink',
        sharing ? 'Condividi' : 'Continua',
        'globe',
        'primary',
        'data-manual="' + manual + '"',
      ),
  );
}
function internetPage() {
  const current =
    gameNetwork ||
    (W.privateAddress || (!D.internet.world && D.tailnet.length && !D.internet.linked)
      ? 'tailscale'
      : 'playit');
  const tabs = `<div class="actions tabs intro wrap">${btn('networkTab', 'Tailscale · Privato', 'shield-check', current === 'tailscale' ? 'active' : 'text', 'data-network="tailscale"')}${btn('networkTab', 'Playit · Pubblico', 'globe', current === 'playit' ? 'active' : 'text', 'data-network="playit"')}</div>`;
  if (current === 'tailscale') return tabs + privatePanel();
  const p = D.internet,
    mine = p.world === W.id,
    owner = D.worlds.find((w) => w.id === p.world),
    busy = !['off', 'error'].includes(p.phase);
  let work = '';
  if (p.phase === 'claim') {
    work = `<h2>Autorizza il PC su Playit</h2><p>Apri il link e conferma l’associazione. Poi torna qui. Il link è personale e scade tra <b id="playitTime"></b>.</p><div class="actions wrap">${link(p.url, 'Apri Playit e autorizza')}${btn('endShare', 'Annulla', 'x', 'text')}</div>`;
  } else if (p.phase === 'manual') {
    work = `<h2>Crea un tunnel Minecraft Java</h2><p>Nella ${link('https://playit.gg/account/tunnels', 'dashboard Playit')} scegli il nuovo agente dedicato, rete globale e un solo tunnel Minecraft Java. Inserisci l’IP locale <b>127.0.0.1</b> e la porta <b>17437</b>. Lascia disattivato il protocollo PROXY. Kumo mostrerà qui l’indirizzo per i giocatori.</p><div class="actions wrap">${btn('copyTarget', 'Copia destinazione', 'copy', 'soft')}${btn('endShare', 'Annulla', 'x', 'text')}</div>`;
  } else if (p.phase === 'open') {
    work = `<h2>${esc(owner?.name)}</h2>${
      mine
        ? `<p>Invia agli amici questo indirizzo. Possono incollarlo in Multigiocatore → Aggiungi server, anche da un’altra rete.</p>
   <div class="addressBar row wrap"><strong>${esc(p.address)}</strong>${btn('copyPublic', 'Copia indirizzo', 'copy', 'primary')}</div>
   <div class="row wrap">${btn('copyInvite', 'Copia invito con versione', 'file-text', 'text')}${btn('endShare', 'Chiudi condivisione', 'square', 'stop')}</div>`
        : `<p>Un altro mondo sta usando il tuo indirizzo. Chiudi la condivisione prima di passare a ${esc(W.name)}.</p><div class="actions wrap">${btn('select', 'Apri il mondo condiviso', 'arrow-right', 'soft', 'data-id="' + p.world + '"')}${btn('endShare', 'Chiudi condivisione', 'square', 'stop')}</div>`
    }`;
  } else if (busy) {
    work = `<h2>${internetLabels[p.phase]}…</h2><p>${p.phase === 'pending' ? 'Playit sta assegnando l’indirizzo per gli amici.' : 'Attendi il completamento. Puoi continuare a usare Kumo.'}</p>${btn('endShare', 'Annulla', 'x', 'soft')}`;
  } else {
    work = `<h2>${esc(W.name)}</h2>${meta(W)}${p.error ? '<p class="notice">' + esc(p.error) + '</p>' : ''}
  <p>${W.status === 'on' ? 'Il gioco è pronto. Per invitare gli amici attiva Playit.' : 'Avvia il mondo e attendi che sia online, poi condividilo con Playit.'} Puoi lasciare “Apri in rete” disattivato.</p>
  <div class="actions wrap">${W.status === 'on' ? btn('share', 'Rendi server accessibile online', 'globe', 'primary') : controller()}
  ${!p.linked ? btn('associate', 'Collega Playit', 'link', 'soft') : ''}${btn('settings', 'Impostazioni', 'settings', 'text')}</div>`;
  }
  return (
    tabs +
    `<section class="panel shareCard"><div class="row wrap"><h3>${icon('globe')}Minecraft Java · Playit.gg</h3>${internetBadge(p)}</div>
 ${W.privateAddress ? '<p class="notice">Partita Tailscale attiva. Playit rende il mondo accessibile anche fuori dalla rete privata.</p>' : ''}
 <div class="shareMain">${work}</div>
 <div class="networkNote">${icon('shield-check', 17)}<span>${W.online ? 'Verifica account attiva' : 'Verifica account disattivata'} · ${W.whitelist ? 'Lista consentiti attiva' : 'Lista consentiti disattivata'}</span></div></section>
 <div class="grid netGrid"><section class="panel"><h3>${icon('users')}Per gli amici</h3>
 <p>Basta l’indirizzo pubblico e un client Java con la versione e le mod richieste. Chi gioca non deve installare Playit. Funziona anche da reti mobili che consentono il traffico di gioco.</p>
 <p class="fine">Condividi un mondo alla volta. Se lo arresti, Kumo disconnette gli amici. L’indirizzo può rimanere assegnato al tuo account Playit.</p></section>
 <section class="panel"><h3>${icon('smartphone')}Gestisci da fuori casa</h3><p>Controlla il server dal telefono con Tailscale. L’accesso all’app è separato dall’indirizzo pubblico dei giocatori.</p>${btn('mobileSetup', 'Configura Android', 'arrow-right', 'soft')}</section></div>
 <details ${p.error ? 'open' : ''}><summary>${icon('settings-2')}Collegamento Playit · ${p.linked ? 'associato' : 'da associare'}${icon('chevron-down')}</summary>
 <div class="inside"><p>Kumo scarica il client ufficiale al primo utilizzo. Se non riesci a creare automaticamente il tunnel, scollega l’agente da Kumo, scegli l’associazione manuale e segui la procedura. Nella dashboard elimina gli agenti che non usi più. Non indirizzare tunnel alle porte 17435 e 17436.</p>
 <div class="actions wrap">${link('https://playit.gg/account/tunnels', 'Dashboard Playit')}${busy ? '' : p.linked ? btn('forgetPlayit', 'Scollega Playit', 'power', 'text') : btn('manualLink', 'Associazione manuale', 'link', 'soft')}</div></div></details>`
  );
}
function phone() {
  const m = D.mobile,
    remote = (mobileMode || m.via || 'tailscale') === 'tailscale';
  const available = remote ? D.tailnet : D.ips;
  const mode = (key, title, i, chosen) =>
    btn('mobileMode', title, i, chosen ? 'active' : 'text', 'data-mode="' + key + '"');
  const existing = m.address
    ? `<section class="panel"><div class="row wrap"><h3 id="connection"></h3><span class="status ${m.connected ? 'on' : 'starting'}"><i></i>${m.via === 'tailscale' ? 'Tailscale' : 'LAN'}</span></div>
  <div class="fields"><label>Indirizzo del PC<input readonly value="${m.address}"></label>
  ${m.code ? `<label>Impronta del PC<input readonly value="${m.pin}"></label><label>Codice monouso · <span id="pairtime"></span><input readonly value="${m.code}"></label>${btn('remoteCopy', 'Copia dati privati', 'copy', 'soft')}` : ''}</div>
  <p>${m.connected ? 'Telefono autorizzato. ' + (m.remember ? 'Abbinamento salvato su questo PC.' : 'Valido fino alla chiusura di Kumo.') + ' ' + (m.share ? 'Può anche gestire Playit.' : '') : 'Inserisci i dati solo in Kumo Remote. Il codice dura cinque minuti e ammette cinque tentativi.'}</p>
  ${m.remove ? '<p class="notice">Il telefono può spostare mondi e server nel cestino.</p>' : ''}
  ${btn('unpair', 'Revoca accesso', 'power', 'stop')}</section>`
    : m.saved
      ? `<section class="panel"><p>Abbinamento salvato. In attesa della rete Tailscale del PC.</p>${btn('unpair', 'Revoca accesso', 'power', 'stop')}</section>`
      : '';
  return `<div class="actions tabs intro wrap">${mode('tailscale', 'Fuori casa · 4G/5G', 'globe', remote)}${mode('lan', 'Solo rete locale', 'wifi', !remote)}</div>${existing}
 <section class="panel"><h2>${icon('smartphone', 23)} Kumo Remote</h2>
 ${remote ? `<ol class="guide"><li>Installa ${link('https://tailscale.com/download/windows', 'Tailscale per Windows')} sul PC e ${link('https://tailscale.com/download/android', 'Tailscale per Android')} sul telefono.</li><li>Accedi con lo stesso account e lascia attiva la VPN su entrambi i dispositivi. Premi “Rileva rete”.</li><li>Attiva l’abbinamento e riporta i dati nell’APK. Potrai passare dal Wi-Fi ai dati mobili senza cambiare indirizzo.</li></ol>` : '<p>Collega il telefono alla rete di casa e scegli l’IP del PC. Questa modalità funziona solo sulla stessa rete.</p>'}
 <div class="actions wrap"><select id="lanip" aria-label="Indirizzo del PC" ${available.length ? '' : 'disabled'}>${available.length ? opt(same(available), m.address) : '<option>Nessuna interfaccia disponibile</option>'}</select>${btn('netRefresh', 'Rileva rete', 'refresh-cw', 'soft')}</div>
 ${!available.length ? `<p class="notice">${remote ? 'Tailscale non rilevato. Connetti il PC alla rete Tailscale e riprova.' : 'Nessuna rete locale rilevata.'}</p>` : ''}
 ${remote ? '<label class="row switch"><span>Ricorda il telefono<em>Ripristina l’accesso privato quando riapri Kumo sul PC.</em></span><input type="checkbox" id="rememberPhone"></label>' : ''}
 <label class="row switch"><span>Permetti il multiplayer Tailscale dal telefono<em>Avvia e chiude le partite private. Per l’avvio serve la verifica account Minecraft.</em></span><input type="checkbox" id="phonePrivate"></label>
 <label class="row switch"><span>Permetti di gestire Playit dal telefono<em>Può pubblicare mondi con verifica account attiva e chiudere la condivisione.</em></span><input type="checkbox" id="phoneShare"></label>
 <label class="row switch"><span>Permetti di eliminare mondi e server<em>Solo a server spento. Ripristino e cancellazione definitiva sono disponibili solo sul PC.</em></span><input type="checkbox" id="phoneRemove"></label>
 ${btn('pair', m.address || m.saved ? 'Sostituisci abbinamento' : 'Attiva abbinamento', 'smartphone', 'primary', available.length ? '' : 'disabled')}
 <p>La nuova associazione revoca la precedente. Kumo deve restare aperto sul PC. Il pannello Android usa HTTPS sulla porta privata 17436. Non inoltrarla sul router.</p></section>`;
}
