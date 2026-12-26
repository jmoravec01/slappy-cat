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

// [headline, sub] per prompt; `touch` picks tap wording over keys, `swap` mirrors the touch halves
export function tutorialSteps(lang, touch, swap = false) {
  const cs = lang !== 'en', m = touch && swap;
  return [
    cs ? [m ? 'Vpravo = skok' : 'Vlevo = skok', touch ? `ťukni ${m ? 'vpravo' : 'vlevo'}, ve vzduchu znovu = dvojskok` : 'A / ←, ve vzduchu znovu = dvojskok']
       : [m ? 'Right = jump' : 'Left = jump', touch ? `tap ${m ? 'right' : 'left'}, again in the air = double jump` : 'A / ←, again in the air = double jump'],
    cs ? [m ? 'Vlevo = přikrčit' : 'Vpravo = přikrčit', touch ? `drž prst ${m ? 'vlevo' : 'vpravo'}` : 'drž D / →']
       : [m ? 'Left = duck' : 'Right = duck', touch ? `hold a finger on the ${m ? 'left' : 'right'}` : 'hold D / →'],
    cs ? ['Na bedny shora!', 'ze strany = konec. Seber sýr a lososy']
       : ['Land on crates!', 'from the side = game over. Grab cheese and salmon'],
  ];
}
