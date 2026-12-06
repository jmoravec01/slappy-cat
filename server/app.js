// The HTTP handler: CORS for listed origins, the JSON API, /health, static files.
import http from 'node:http';
import { CORS_ORIGINS } from './config.js';
import { HttpError, readJson, sendJson } from './http.js';
import { api } from './routes/index.js';
import { serveStatic } from './static.js';
import { MAPS } from './maps.js';
import { invalidateChangedMaps } from './db/maphash.js';
import './janitor.js';

invalidateChangedMaps(MAPS);

export const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return sendJson(res, 400, { error: 'bad_request' }); }
  try {
    if (url.pathname.startsWith('/api/')) {
      const origin = req.headers.origin;
      if (origin && CORS_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
        if (req.method === 'OPTIONS') {
          // Allow-Private-Network: Chrome asks for it when the API host resolves to a private address, e.g. a
          // Tailscale name seen from inside the tailnet
          res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600',
            ...(req.headers['access-control-request-private-network'] ? { 'Access-Control-Allow-Private-Network': 'true' } : {}) });
          return res.end();
        }
      }
      const h = api[`${req.method} ${url.pathname}`];
      if (!h) throw new HttpError(404, 'not_found');
      if (req.method === 'POST' && !String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'json_only');
      const body = req.method === 'POST' ? await readJson(req) : null;
      return sendJson(res, 200, await h(req, body || {}, url));
    }
    if (url.pathname === '/health') return sendJson(res, 200, { ok: true });
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, url.pathname)) return;
    sendJson(res, 404, { error: 'not_found' });
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status === 413) res.setHeader('Connection', 'close');
      return sendJson(res, e.status, { error: e.code });
    }
    console.error(e);
    sendJson(res, 500, { error: 'server_error' });
  }
});
