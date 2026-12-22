// Sound and screen-shake settings: pure load/validate helpers (no DOM here).
// The values live in the save object (store.d), so anything read back may be junk.
export const SHAKE_LEVELS = ['off', 'low', 'normal'];
export const VOL_STEP = 10;
const SHAKE_SCALE = { off: 0, low: 0.4, normal: 1 };

// percent 0..100 in steps of VOL_STEP; anything that isn't a finite number falls back to 100
export function clampVol(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 100;
  return Math.round(Math.min(100, Math.max(0, v)) / VOL_STEP) * VOL_STEP;
}
export const shakeLevel = (v) => (SHAKE_LEVELS.includes(v) ? v : 'normal');

export function loadSettings(d) {
  return { musicVol: clampVol(d?.musicVol), sfxVol: clampVol(d?.sfxVol), shake: shakeLevel(d?.shake) };
}

// squared, so the slider sounds even; 100 % is the game's original loudness
export const volumeGain = (v) => (clampVol(v) / 100) ** 2;

// reduced motion always wins over the chosen level
export const shakeScale = (level, reduceMotion) => (reduceMotion ? 0 : SHAKE_SCALE[shakeLevel(level)]);
