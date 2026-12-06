// Environment switches and fixed limits, read once at start-up (the two functions re-read theirs on each use).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.PORT || 8080);
export const HOST = process.env.HOST || '0.0.0.0';
export const DATA_DIR = process.env.DATA_DIR || join(ROOT, 'data');
export const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// pages allowed to call the API from another origin, e.g. a GitHub Pages copy: "https://you.github.io"
export const CORS_ORIGINS = new Set((process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean));
export const SESSION_DAYS = 365;
export const POW_BITS = Number(process.env.POW_BITS || 17);       // registration proof-of-work difficulty
export const TICKET_MAX_AGE = 30 * 864e5;                          // a run ticket stays valid for 30 days
// a run cannot be submitted faster than it takes to play it (ratio of real time, minus latency slack)
export const runTimeRatio = () => Number(process.env.RUN_TIME_RATIO ?? 0.9);
export const goldfishOdds = () => Number(process.env.GOLDFISH_ODDS || 20); // 1 in N runs of a logged-in player
export const GOLDFISH_PAY = 10;
