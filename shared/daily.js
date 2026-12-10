// The map of the day: the same for every player (UTC day), cycling through all maps.
export const dayNumber = (ms = Date.now()) => Math.floor(ms / 86400000);
export const dailyMapId = (ids, day = dayNumber()) => ids[((day * 7) % ids.length + ids.length) % ids.length];
export const DAILY_PAY = 2;   // salmon for the first finished run of the day on the daily map
