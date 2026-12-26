// Reduced-motion preference: one boolean under its own localStorage key, so it
// survives map/rule changes and is a plain, testable read/write (no DOM here).
// which cheek a canvas x belongs to; left-handed players can mirror the touch halves
export const sideAt = (x, width, swap) => ((x < width / 2) !== !!swap ? 'left' : 'right');

const MIRROR = { levou: 'pravou', pravou: 'levou', vlevo: 'vpravo', vpravo: 'vlevo', left: 'right', right: 'left', Left: 'Right', Right: 'Left' };
export const mirrorSides = (s) => s.replace(/levou|pravou|vlevo|vpravo|left|right|Left|Right/g, (w) => MIRROR[w]);

export const MOTION_KEY = 'slappy.motion';

// storage: anything with getItem/setItem (localStorage in the browser, a stub in tests).
// Returns null when nothing is stored yet — then the OS preference decides.
export function readMotion(storage) {
  const v = storage && storage.getItem(MOTION_KEY);
  return v === null || v === undefined ? null : v === '1';
}

export function writeMotion(storage, on) {
  storage.setItem(MOTION_KEY, on ? '1' : '0');
  return readMotion(storage);
}