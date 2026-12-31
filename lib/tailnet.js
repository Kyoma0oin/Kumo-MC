'use strict';
const os = require('node:os');
const { isIPv4 } = require('node:net');
const { execFile } = require('node:child_process');
const { fs, join } = require('./base');

// The 100.64/10 range is also used by ISPs. Only offer addresses confirmed by
// the Tailscale adapter or by the local Tailscale CLI, never the whole range.
function inRange(ip) {
  if (typeof ip !== 'string' || !isIPv4(ip) || ip === '100.100.100.100') return false;
  const [a, b] = ip.split('.').map(Number);
  return a === 100 && b >= 64 && b <= 127;
}
let cached = '',
  validUntil = 0,
  refreshing = false;
function refresh() {
  const path = join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe');
  if (refreshing || !fs.existsSync(path)) return;
  refreshing = true;
  execFile(path, ['ip', '-4'], { windowsHide: true, timeout: 4000, maxBuffer: 16384 }, (err, out) => {
    cached = err ? '' : out.trim().split(/\s+/).find(inRange) || '';
    validUntil = Date.now() + 35000;
    refreshing = false;
  });
}
function addresses(adapters = os.networkInterfaces()) {
  return Object.entries(adapters).flatMap(([name, entries]) =>
    entries
      .filter(
        (e) =>
          e.family === 'IPv4' &&
          !e.internal &&
          inRange(e.address) &&
          (/^Tailscale(?:\s|$)/i.test(name) || (Date.now() < validUntil && e.address === cached)),
      )
      .map((e) => e.address),
  );
}
module.exports = { inRange, addresses, refresh };
