'use strict';
ICONS.trash = [
  ['path', { d: 'M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7' }],
];
function trashButton() {
  return btn('trash', 'Cestino · ' + D.trash.length, 'trash', 'soft');
}
function removeButton(w) {
  return btn(
    'chooseRemove',
    'Elimina',
    'trash',
    'stop',
    'data-id="' + w.id + '" aria-label="Elimina mondo o server · ' + esc(w.name) + '"',
  );
}
function targetInfo(w) {
  return `<div class="trashTarget"><b>${esc(w.name)}</b><em>${loaders[w.loader]} ${esc(w.version)} · Porta ${w.port}</em></div>`;
}
const cancelRemoval = () => btn('close', 'Annulla', '', 'text');
const removalText = {
  world:
    'La mappa, gli inventari, i progressi e i datapack vanno nel cestino. Il server conserva mod e impostazioni. Al prossimo avvio verrà generato un nuovo mondo.',
  server:
    'Il profilo, la cartella del server, le mod, le impostazioni e il mondo attivo vanno nel cestino. I backup ZIP restano sul PC.',
};
function chooseRemove(w) {
  if (!w) throw Error('Server non trovato.');
  if (!['off', 'error'].includes(w.status))
    return modal(
      'Server in uso',
      targetInfo(w) +
        '<p>Arresta il server e attendi la fine delle operazioni prima di eliminare i file.</p>',
      btn('close', 'Chiudi', '', 'soft'),
    );
  const option = (kind, ico, title, desc) =>
    btn(
      'confirmRemove',
      `<span><b>${title}</b><em>${desc}</em></span>${icon('arrow-right')}`,
      ico,
      'removeOption',
      'data-id="' +
        w.id +
        '" data-kind="' +
        kind +
        '" data-confirmation="' +
        (w.remove[kind] || '') +
        '" ' +
        (w.remove[kind] ? '' : 'disabled'),
    );
  modal(
    'Cosa vuoi eliminare?',
    targetInfo(w) +
      option(
        'world',
        'earth',
        'Elimina mondo',
        w.remove.world
          ? 'Conserva il server, le mod e le impostazioni.'
          : 'Nessuna mappa disponibile in questo server.',
      ) +
      option(
        'server',
        'server',
        'Elimina server',
        w.remove.server
          ? 'Rimuovi l’intero profilo e i file del server.'
          : 'Cartella del server non disponibile.',
      ) +
      '<p>Potrai ripristinare i file dal cestino di Kumo.</p>',
    cancelRemoval(),
  );
}
function confirmRemove(d) {
  const w = D.worlds.find((x) => x.id === d.id);
  if (!w || !d.confirmation || d.confirmation !== w.remove[d.kind])
    throw Error('La selezione è cambiata. Riapri il menu Elimina.');
  const title = d.kind === 'server' ? 'Elimina server' : 'Elimina mondo';
  modal(
    title + '?',
    targetInfo(w) + '<p>' + removalText[d.kind] + '</p>',
    cancelRemoval() +
      btn(
        'remove',
        'Sposta nel cestino',
        'trash',
        'stop',
        'data-id="' + w.id + '" data-kind="' + d.kind + '" data-confirmation="' + d.confirmation + '"',
      ),
  );
}
function trashList() {
  const rows = D.trash
    .map((t) => {
      const a = 'data-key="' + t.key + '" ' + (t.busy ? 'disabled' : '');
      const date = new Date(t.at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'medium' });
      return `<div class="trashRow"><div class="actions">${icon(t.kind === 'server' ? 'server' : 'earth')}${t.kind === 'server' ? 'Server' : 'Mondo'} · ${date}</div>
      ${targetInfo(t)}
      <div class="actions wrap">${t.discarding ? '' : btn('restore', 'Ripristina', 'rotate-ccw', 'soft', a)}
      ${btn('confirmPurge', t.busy ? 'Eliminazione…' : t.discarding ? 'Riprova' : 'Elimina definitivamente', 'trash', 'stop', a)}</div></div>`;
    })
    .join('');
  modal(
    'Cestino',
    rows
      ? '<p>I file restano sul disco finché non li elimini definitivamente. Il ripristino non sovrascrive i mondi attivi.</p>' +
          rows
      : '<p>Il cestino è vuoto.</p>',
    btn('close', 'Chiudi', '', 'soft'),
  );
}
function confirmPurge(key) {
  const t = D.trash.find((t) => t.key === key);
  if (!t) return trashList();
  modal(
    'Eliminare definitivamente?',
    targetInfo(t) +
      `<p>${t.kind === 'world' ? 'La mappa e i progressi' : 'Il server e tutti i suoi file'} nel cestino saranno cancellati dal disco. Non potrai recuperarli da Kumo. I backup ZIP resteranno sul PC.</p>
    <label>Scrivi il nome esatto per confermare<input id="purgeName" autocomplete="off" spellcheck="false" maxlength="48"></label>`,
    btn('trash', 'Annulla', '', 'text') +
      btn('purge', 'Elimina definitivamente', 'trash', 'stop', 'data-key="' + key + '" disabled'),
  );
}
