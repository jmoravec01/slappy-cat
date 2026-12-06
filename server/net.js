// Client identity for rate limits.
import { isIP } from 'node:net';
import { TRUST_PROXY } from './config.js';

// Rate-limit key for the client. Behind a proxy only the entry appended by the
// (single, trusted) proxy is reliable: the rightmost one. IPv6 is keyed per /64.
export function clientIp(req) {
  let ip = req.socket.remoteAddress || '?';
  if (TRUST_PROXY) {
    const xf = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xf.length && isIP(xf[xf.length - 1])) ip = xf[xf.length - 1]; // junk header -> the proxy's own address
  }
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':') + '::/64';
  return ip;
}
