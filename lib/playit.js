'use strict';

// Portable Playit agent v2.1.1. See playit-cloud/playit-agent, api_client and playit-ipc.
// We never attach to, reset, or stop a Playit installation belonging to the user.
const { fs, join, root, crypto, ensure, save, check } = require('./base');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const net = require('node:net');
const { setTimeout: delay } = require('node:timers/promises');
const RELEASE = '2.1.1';
const SHA = '7b39d362b045b929e93c52a389172bfc0f323c4e0578255854391a9478d0b636';
const URL_EXE =
  'https://github.com/playit-cloud/playit-agent/releases/download/v' +
  RELEASE +
  '/playitd-windows-x86_64-signed.exe';
const HOST = '127.0.0.1',
  GATE = 17437;
const TARGET = HOST + ':' + GATE;
const directory = join(root, 'playit'),
  keyFile = join(directory, 'kumo.toml');
const exe = join(directory, 'playitd-' + RELEASE + '.exe');
const routeProblem =
  'Usa un agente dedicato con un solo tunnel Minecraft Java verso ' +
  TARGET +
  '. Controlla la configurazione su Playit.';
const knownErrors = {
  RequiresVerifiedAccount: 'Verifica il tuo indirizzo email su Playit.',
  EmailMustBeVerified: 'Verifica il tuo indirizzo email su Playit.',
  RequiresPlayitPremium: 'Limite del piano Playit raggiunto. Controlla i tunnel disponibili.',
  InvalidAgentKey: 'Associazione revocata. Scollega Playit da Kumo e ripeti la procedura.',
  AgentNotSelfManaged: 'Puoi creare il tunnel dalla dashboard Playit.',
  AgentVersionTooOld: 'Playit deve completare la registrazione. Riprova tra un minuto.',
  CodeExpired: 'Codice Playit scaduto. Avvia una nuova associazione.',
  InvalidCode: 'Codice Playit non valido. Ripeti il collegamento.',
};
function verify(bytes) {
  check(
    crypto.createHash('sha256').update(bytes).digest('hex') === SHA,
    'Il controllo SHA-256 di Playit non è riuscito. Avvio bloccato.',
  );
}
async function prepareAgent(signal) {
  ensure(directory);
  if (fs.existsSync(exe)) {
    verify(fs.readFileSync(exe));
    return exe;
  }
  let url = URL_EXE;
  for (let i = 0; i < 5; i++) {
    const u = new URL(url);
    check(
      u.protocol === 'https:' &&
        !u.port &&
        ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(
          u.hostname,
        ),
      'Origine del client Playit non valida.',
    );
    const res = await fetch(u, {
      redirect: 'manual',
      signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel();
      url = new URL(res.headers.get('location'), url);
      continue;
    }
    check(res.ok, 'Download di Playit non disponibile. Riprova più tardi.');
    const chunks = [];
    let size = 0;
    for await (const part of res.body) {
      size += part.length;
      check(size <= 12000000, 'Dimensione Playit imprevista');
      chunks.push(part);
    }
    const bin = Buffer.concat(chunks);
    verify(bin);
    signal.throwIfAborted();
    save(exe, bin);
    return exe;
  }
  throw Error('Troppi reindirizzamenti dalla pagina di Playit.');
}
async function post(path, body, key, signal) {
  let res;
  try {
    res = await fetch('https://api.playit.gg' + path, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Kumo-MC/1.2.0',
        ...(key ? { Authorization: 'Agent-Key ' + key } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw Error('Impossibile raggiungere Playit. Verifica la connessione e riprova.');
  }
  check(res.status !== 429, 'Playit ha ricevuto troppe richieste. Attendi un minuto.');
  const reply = await res.json().catch(() => ({}));
  if (res.ok && reply.status === 'success') return reply.data;
  const code = typeof reply.data === 'string' ? reply.data : reply.data?.message;
  const safe = Object.hasOwn(knownErrors, code) ? knownErrors[code] : null;
  throw Error(
    safe ||
      'Playit non ha completato la richiesta. Controlla il tuo account o usa la configurazione manuale.',
  );
}
function readKey() {
  const k = /^secret_key\s*=\s*"([0-9a-f]{32,512})"\s*$/i.exec(fs.readFileSync(keyFile, 'utf8').trim());
  check(k, 'Chiave Playit non valida. Scollega e riassocia.');
  return k[1];
}
async function claim(session, call = post, wait = delay) {
  const code = crypto.randomBytes(5).toString('hex'),
    until = Date.now() + 5 * 60000;
  const signal = session.abort.signal;
  const setup = {
    code,
    agent_type: session.manual ? 'assignable' : 'self-managed',
    version: 'playit ' + RELEASE,
  };
  while (Date.now() < until) {
    const result = await call('/claim/setup', setup, '', signal);
    signal.throwIfAborted();
    if (result === 'UserAccepted') {
      const data = await call('/claim/exchange', { code }, '', signal);
      signal.throwIfAborted();
      check(/^[0-9a-f]{32,512}$/i.test(data?.secret_key), 'Chiave Playit non valida.');
      return data.secret_key;
    }
    check(result !== 'UserRejected', 'Collegamento rifiutato su Playit.');
    check(
      ['WaitingForUserVisit', 'WaitingForUser'].includes(result),
      'Risposta di associazione non riconosciuta.',
    );
    Object.assign(session, { phase: 'claim', url: 'https://playit.gg/claim/' + code, expires: until });
    await wait(2000, undefined, { signal });
  }
  throw Error('Associazione scaduta. Riprova per ottenere un nuovo link.');
}
function tunnelRequest(agentId) {
  return {
    name: 'Kumo Minecraft Java',
    enabled: true,
    firewall_id: null,
    ports: { type: 'tunnel-type', details: 'minecraft-java' },
    origin: {
      type: 'agent',
      data: {
        agent_id: agentId,
        config: {
          fields: [
            { name: 'local_ip', value: HOST },
            { name: 'local_port', value: String(GATE) },
          ],
        },
      },
    },
    alloc: { type: 'region', details: { region: 'global', port: null } },
  };
}
function inspect(routes) {
  const { tunnels, pending } = routes;
  check(
    typeof routes.agent_id === 'string' &&
      Array.isArray(tunnels) &&
      Array.isArray(pending) &&
      tunnels.length + pending.length <= 1,
    routeProblem,
  );
  for (const t of [...tunnels, ...pending])
    check(t.tunnel_type === 'minecraft-java' && t.port_type === 'tcp' && t.port_count === 1, routeProblem);
  if (tunnels.length) {
    const t = tunnels[0],
      fields = t.agent_config?.fields || [];
    const byName = Object.fromEntries(fields.map((x) => [x.name, x.value]));
    check(
      fields.length === Object.keys(byName).length &&
        byName.local_ip === HOST &&
        String(byName.local_port) === String(GATE) &&
        !byName.proxy_protocol,
      routeProblem,
    );
    check(!t.disabled_reason, 'Tunnel disabilitato. Controlla il tuo account Playit.');
  }
  return routes;
}
function validAddress(value) {
  if (typeof value !== 'string' || value.length > 260) return false;
  const match = /^([a-z0-9.-]+)(?::([0-9]{1,5}))?$/i.exec(value);
  return (
    !!match &&
    match[1].includes('.') &&
    match[1].split('.').every((p) => p.length > 0 && p.length <= 63) &&
    (!match[2] || (+match[2] > 0 && +match[2] <= 65535))
  );
}
// A fixed local gate allows the same public address to point only to the selected,
// running game. Close existing sockets as well as the listener on revoke or crash.
function gate(session, active, port = GATE, network = null) {
  const host = network?.host || HOST;
  const target = session.world.port;
  check(
    Number.isInteger(target) &&
      target >= 1024 &&
      target <= 65535 &&
      ![17435, 17436, GATE].includes(target) &&
      (host !== HOST || target !== port),
    'Porta del mondo non valida per Internet.',
  );
  const sockets = new Set();
  const listener = net.createServer((client) => {
    if (!active() || session.phase !== 'open' || (network && !network.accept(client.remoteAddress))) {
      client.destroy();
      return;
    }
    const game = net.createConnection({ host: HOST, port: target });
    const end = () => {
      client.destroy();
      game.destroy();
      sockets.delete(client);
      sockets.delete(game);
    };
    for (const sock of [client, game]) {
      sockets.add(sock);
      sock.once('close', end);
      sock.on('error', end);
      sock.setNoDelay(true);
    }
    client.pipe(game).pipe(client);
  });
  listener.maxConnections = Math.min(1100, session.world.max + 30);
  return new Promise((ok, bad) => {
    listener.once('error', () =>
      bad(Error('La porta locale di Kumo è occupata. Chiudi altre istanze e riprova.')),
    );
    listener.listen({ host, port, exclusive: true }, () => {
      const close = () => {
        listener.close();
        for (const sock of sockets) sock.destroy();
        sockets.clear();
      };
      if (!active()) {
        close();
        bad(Error('Condivisione annullata.'));
        return;
      }
      ok({ close, port: listener.address().port });
    });
  });
}
function launchDaemon(binary, config, signal, onState, fail) {
  const env = { ...process.env };
  for (const k of Object.keys(env))
    if (/^(API_BASE$|PLAYIT|SECRET_KEY|KUMO_|CURSEFORGE)/i.test(k)) delete env[k];
  const proc = spawn(binary, ['--ipc', 'stdio', '--secret-path', config], {
    cwd: directory,
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  });
  let serial = 0,
    last = Date.now(),
    hello = false;
  const poll = () => {
    if (signal.aborted) return;
    if (Date.now() - last > 25000) return fail(Error('Il client Playit non risponde.'));
    if (hello && proc.stdin.writable)
      proc.stdin.write(
        JSON.stringify({ ipc_version: 3, request_id: ++serial, request: { type: 'get_state' } }) + '\n',
      );
  };
  const timer = setInterval(poll, 2600);
  const stop = () => {
    clearInterval(timer);
    proc.stdin.end();
    if (proc.exitCode === null) proc.kill();
  };
  signal.addEventListener('abort', stop, { once: true });
  proc.stdin.on('error', () => {});
  proc.once('error', () => fail(Error('Avvio del client Playit non riuscito.')));
  proc.once('close', () => {
    clearInterval(timer);
    if (!signal.aborted) fail(Error('Il processo Playit si è chiuso. Riprova.'));
  });
  readline.createInterface({ input: proc.stdout, crlfDelay: Infinity }).on('line', (line) => {
    if (signal.aborted) return;
    try {
      const msg = JSON.parse(line);
      if (msg.message_kind === 'hello') {
        check(msg.data.protocol.ipc_version === 3, 'Versione Playit incompatibile.');
        hello = true;
        poll();
      } else if (msg.message_kind === 'response' && msg.data.response?.type === 'state') {
        last = Date.now();
        onState(msg.data.response.data);
      }
    } catch {
      fail(Error('Stato del client Playit non riconosciuto.'));
    }
  });
}
function manager(game, services = {}) {
  const call = services.post || post,
    prepare = services.prepare || prepareAgent,
    launch = services.launch || launchDaemon;
  let current = null,
    error = '',
    lastWorld = '';
  const linked = () => fs.existsSync(keyFile);
  function info() {
    const s = current;
    return {
      linked: linked(),
      world: s?.world?.id || '',
      phase: s?.phase || (error ? 'error' : 'off'),
      manual: !!s?.manual,
      url: s?.url || '',
      expires: s?.expires || 0,
      address: s?.phase === 'open' ? s.address : '',
      error,
      lastWorld,
    };
  }
  function end(reason = '') {
    const s = current;
    current = null;
    error = reason;
    if (!s) return;
    s.gate?.close();
    s.abort.abort();
    clearTimeout(s.timeout);
    if (s.world) game.log(s.world, reason ? 'Playit • ' + reason : 'Condivisione Internet terminata.');
  }
  function forget() {
    end();
    lastWorld = '';
    if (linked()) fs.unlinkSync(keyFile);
  }
  function begin(world = null, { manual = false, offline = false } = {}) {
    check(!current, 'È già in corso una condivisione o un collegamento Playit.');
    if (world) {
      check(game.state(world).status === 'on', 'Avvia il mondo e attendi che sia online.');
      check(world.online || offline === true, 'Conferma sul PC il rischio degli accessi senza verifica.');
    } else check(!linked(), 'Il PC è già associato.');
    error = '';
    lastWorld = world?.id || '';
    const s = (current = {
      world,
      manual,
      abort: new AbortController(),
      phase: 'download',
      url: '',
      address: '',
      expires: 0,
    });
    const signal = s.abort.signal;
    const active = () => current === s && !signal.aborted && (!world || game.state(world).status === 'on');
    const fail = (e) => {
      if (current === s) end(e.message || 'Errore durante il collegamento.');
    };
    (async () => {
      const binary = await prepare(signal);
      signal.throwIfAborted();
      if (!linked()) {
        s.phase = 'setup';
        const k = await claim(s, call, services.wait);
        signal.throwIfAborted();
        save(keyFile, 'secret_key = "' + k + '"\n');
        s.url = '';
        s.expires = 0;
      }
      if (!world) {
        end();
        return;
      }
      s.phase = 'connect';
      const key = readKey();
      const routes = inspect(await call('/v1/agents/rundata', {}, key, signal));
      signal.throwIfAborted();
      s.manual = !routes.permissions?.is_self_managed;
      s.gate = await gate(s, active, services.port ?? GATE);
      signal.throwIfAborted();
      s.timeout = setTimeout(
        () =>
          fail(Error('Tempo scaduto. Controlla che Playit sia raggiungibile e che il tunnel sia attivo.')),
        s.manual ? 600000 : 180000,
      );
      let creating = false,
        created = routes.pending.length > 0 || routes.tunnels.length > 0;
      const lifecycle = async (snapshot) => {
        if (!active()) return;
        if (['has_invalid_secret', 'waiting_for_secret'].includes(snapshot.state))
          throw Error(knownErrors.InvalidAgentKey);
        if (['disabled_over_limit', 'error', 'stopping'].includes(snapshot.state))
          throw Error('Playit non è disponibile. Verifica i limiti e lo stato dell’account.');
        if (snapshot.state !== 'running') {
          if (s.phase === 'open' || s.checking)
            throw Error('Connessione Playit interrotta. Riattiva la condivisione.');
          s.phase = 'connect';
          return;
        }
        const data = snapshot.data;
        check(
          data.agent_id === routes.agent_id && data.tunnels.length + data.pending_tunnels.length <= 1,
          routeProblem,
        );
        if (data.tunnels.length === 0) {
          check(!s.address && !s.checking, 'Il tunnel Playit non è più attivo.');
          if (data.pending_tunnels.length || created || creating) {
            s.phase = 'pending';
            return;
          }
          if (s.manual) {
            s.phase = 'manual';
            return;
          }
          s.phase = 'pending';
          creating = true;
          await call('/v1/tunnels/create', tunnelRequest(data.agent_id), key, signal);
          created = true;
          return;
        }
        const t = data.tunnels[0];
        check(t.destination === TARGET, routeProblem);
        check(!t.is_disabled, 'Il tunnel è disattivato su Playit.');
        check(validAddress(t.display_address), 'Indirizzo pubblico Playit non disponibile.');
        if (s.phase === 'open' && t.display_address === s.address) return;
        if (s.checking) return;
        s.checking = true;
        const confirmed = inspect(await call('/v1/agents/rundata', {}, key, signal));
        if (!active()) return;
        check(
          confirmed.tunnels[0]?.id === t.id && confirmed.tunnels[0]?.display_address === t.display_address,
          routeProblem,
        );
        clearTimeout(s.timeout);
        s.checking = false;
        s.phase = 'open';
        s.address = t.display_address;
        game.log(world, 'Playit • Indirizzo disponibile in Internet.');
      };
      launch(binary, keyFile, signal, (state) => lifecycle(state).catch(fail), fail);
    })().catch(fail);
  }
  function stopped(w) {
    if (current?.world === w) end();
  }
  return { begin, info, end, forget, stopped };
}
module.exports = {
  manager,
  claim,
  prepareAgent,
  post,
  launchDaemon,
  inspect,
  tunnelRequest,
  validAddress,
  gate,
  verify,
  GATE,
};
