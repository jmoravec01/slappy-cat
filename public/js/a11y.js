// Reduced-motion preference: one boolean under its own localStorage key, so it
// survives map/rule changes and is a plain, testable read/write (no DOM here).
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