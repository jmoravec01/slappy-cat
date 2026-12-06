// Static files from public/ and shared/ (the solver is never served), with an in-memory cache and gzip.
import { readFileSync, statSync } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './config.js';
import { SECURITY_HEADERS } from './http.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};
const fileCache = new Map(); // path -> {mtime, etag, raw, gz}

function loadFile(path) {
  let st;
  try { st = statSync(path); } catch { return null; }
  if (!st.isFile()) return null;
  const c = fileCache.get(path);
  if (c && c.mtime === st.mtimeMs) return c;
  const raw = readFileSync(path);
  const type = TYPES[extname(path)] || 'application/octet-stream';
  const compressible = /text|json|svg|javascript/.test(type) && raw.length > 512;
  const entry = { mtime: st.mtimeMs, etag: `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}`, raw, gz: compressible ? gzipSync(raw) : null, type };
  fileCache.set(path, entry);
  return entry;
}

// true when the request was answered with a file
export function serveStatic(req, res, pathname) {
  let rel;
  if (pathname === '/') rel = 'public/index.html';
  else if (pathname.startsWith('/shared/')) rel = pathname.slice(1);
  else rel = 'public' + pathname;
  const full = normalize(join(ROOT, rel));
  if (!full.startsWith(join(ROOT, 'public') + sep) && !full.startsWith(join(ROOT, 'shared') + sep)) return false;
  if (full.endsWith('solver.js')) return false;
  const f = loadFile(full);
  if (!f) return false;
  const gz = !!(f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''));
  const etag = f.etag + (gz ? '-gz"' : '"');
  const headers = { ...SECURITY_HEADERS, 'Content-Type': f.type, ETag: etag, Vary: 'Accept-Encoding' };
  headers['Cache-Control'] = /\.(woff2|png|mp3)$/.test(full) ? 'public, max-age=604800' : 'no-cache';
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
  let body = f.raw;
  if (gz) { body = f.gz; headers['Content-Encoding'] = 'gzip'; }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
