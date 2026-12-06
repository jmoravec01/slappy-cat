// Maps from shared/maps.json, prepared once for the server-side simulation.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepareMap } from '../shared/sim.js';
import { ROOT } from './config.js';

const MAPS_RAW = readFileSync(join(ROOT, 'shared/maps.json'), 'utf8');
export const MAPS = JSON.parse(MAPS_RAW).maps;
export const PM = new Map(MAPS.map((m) => [m.id, prepareMap(m)]));
export const PREV_MAP = new Map(MAPS.map((m, i) => [m.id, i ? MAPS[i - 1].id : null])); // maps unlock in order
export const ITEMS = new Map(MAPS.map((m) => [m.id, { total: m.items.length, salmon: m.items.filter((i) => i.kind === 'salmon').length }]));
export const SALMON_TOTAL = [...ITEMS.values()].reduce((a, b) => a + b.salmon, 0);
