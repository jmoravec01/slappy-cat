// Today's daily map (UTC day). DAILY_MAP forces one for tests.
import { dayNumber, dailyMapId } from '../shared/daily.js';
import { MAPS } from './maps.js';

export const today = () => { const day = dayNumber(); return { day, mapId: Number(process.env.DAILY_MAP) || dailyMapId(MAPS.map((m) => m.id), day) }; };
