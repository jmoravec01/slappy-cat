// First-run tutorial on map 1: three banner prompts during the first attempt, then never again.
export const TUTORIAL_KEY = 'slappy.tutorial';
export const TUTORIAL_MAP = 1;
export const STEP_MS = 2600;

// storage: anything with getItem/setItem (localStorage, or a stub in tests)
export function tutorialPending(storage, mapId) {
  if (mapId !== TUTORIAL_MAP) return false;
  try { return !storage.getItem(TUTORIAL_KEY); } catch { return false; }
}
export function tutorialDone(storage) {
  try { storage.setItem(TUTORIAL_KEY, '1'); } catch { /* private mode */ }
}

// [headline, sub] per prompt; `touch` picks tap wording over keys
export function tutorialSteps(lang, touch) {
  const cs = lang !== 'en';
  return [
    cs ? ['Vlevo = skok', touch ? 'ťukni vlevo, ve vzduchu znovu = dvojskok' : 'A / ←, ve vzduchu znovu = dvojskok']
       : ['Left = jump', touch ? 'tap left, again in the air = double jump' : 'A / ←, again in the air = double jump'],
    cs ? ['Vpravo = přikrčit', touch ? 'drž prst vpravo' : 'drž D / →']
       : ['Right = duck', touch ? 'hold a finger on the right' : 'hold D / →'],
    cs ? ['Na bedny shora!', 'ze strany = konec. Seber sýr a lososy']
       : ['Land on crates!', 'from the side = game over. Grab cheese and salmon'],
  ];
}
