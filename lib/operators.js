'use strict';
const { fs, join, dir, check, save, persist } = require('./base');
const valid = (name) => typeof name === 'string' && /^[a-zA-Z0-9_]{1,16}$/.test(name);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const file = (w) => join(dir(w.id), 'ops.json');
function names(input) {
  check(Array.isArray(input) && input.every(valid), 'Usa nomi Minecraft validi di massimo 16 caratteri.');
  return input.filter((name, i) => input.findIndex((p) => same(p, name)) === i);
}
function read(w) {
  if (!fs.existsSync(file(w))) return [];
  const data = JSON.parse(fs.readFileSync(file(w), 'utf8'));
  check(
    Array.isArray(data) && data.every((p) => p && valid(p.name)),
    'Controlla il file ops.json del mondo.',
  );
  return data;
}
function list(w) {
  const current = read(w).map((p) => ({ name: p.name, level: p.level, pending: false }));
  for (const name of names(w.pendingOps || []))
    if (!current.some((op) => same(op.name, name))) current.push({ name, pending: true });
  return current;
}
function view(w) {
  try {
    return { operators: list(w) };
  } catch {
    return {
      operators: [],
      operatorError: 'Impossibile leggere ops.json. Controlla il file prima di modificare gli operatori.',
    };
  }
}
// Only a stopped server can have its operator file edited. Retain the UUID,
// permissions and all other fields of every operator the user keeps.
function configure(w, input, previous) {
  const desired = names(input);
  if (previous)
    check(
      JSON.stringify(list(w)) === JSON.stringify(previous),
      'Gli operatori sono cambiati. Riapri le impostazioni.',
    );
  const original = read(w);
  const keep = original.filter((p) => desired.some((n) => same(n, p.name)));
  if (keep.length !== original.length) {
    save(file(w) + '.kumo.bak', original);
    save(file(w), keep);
  }
  w.pendingOps = desired.filter((n) => !keep.some((p) => same(p.name, n)));
  persist();
}
// Grant only on an actual join so Minecraft resolves and stores the correct UUID.
// A request is consumed once. Revocation in Minecraft must survive a restart.
function joined(w, name, send) {
  if (!valid(name) || !w.pendingOps?.some((p) => same(p, name))) return;
  w.pendingOps = w.pendingOps.filter((p) => !same(p, name));
  persist();
  send('op ' + name);
}
function change(w, player, enable, game) {
  check(valid(player) && typeof enable === 'boolean', 'Controlla il nome Minecraft.');
  const state = game.state(w);
  const current = list(w);
  const match = current.find((op) => same(op.name, player));
  check(enable ? !match : !!match, 'Elenco operatori cambiato. Aggiorna la pagina.');
  if (state.status !== 'on') {
    game.idle(w);
    const desired = current.filter((op) => op !== match).map((op) => op.name);
    if (enable) desired.push(player);
    configure(w, desired);
    return;
  }
  const online = [...state.players].find((p) => same(player, p));
  if (enable && online) game.command(w, 'op ' + online);
  else if (!enable && !match.pending) game.command(w, 'deop ' + match.name);
  else {
    w.pendingOps = (w.pendingOps || []).filter((n) => !same(n, player));
    if (enable) w.pendingOps.push(player);
    persist();
  }
}
module.exports = { names, configure, joined, view, change };
