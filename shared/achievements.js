// Achievements, in one list: id, names, reward in salmon and the condition. The server checks the conditions
// (server/achievements.js), the browser only shows the list.
//
// `s` is the player's state: runs and cheese (finished runs, lifetime), maps (cleared), mapsTotal, goldfish,
// skins (bought), fullHouse (every salmon of one house collected) and, right after a run, run:
// { firstFlap (tick of the first jump), perfect, close }.

export const NO_FLAP_TICKS = 180; // 3 s at 60 ticks

const a = (id, reward, cs, en, csHow, enHow, done) => Object.freeze({ id, reward, name: { cs, en }, how: { cs: csHow, en: enHow }, done });

export const ACHIEVEMENTS = Object.freeze([
  a('first_run', 1, 'První cíl', 'First finish', 'Dokonči první běh', 'Finish your first run', (s) => s.runs >= 1),
  a('runs_10', 2, 'Rozběhnutá', 'Warmed up', 'Dokonči 10 běhů', 'Finish 10 runs', (s) => s.runs >= 10),
  a('runs_50', 5, 'Vytrvalec', 'Long hauler', 'Dokonči 50 běhů', 'Finish 50 runs', (s) => s.runs >= 50),
  a('cheese_50', 2, 'Sýrová svačina', 'Cheese snack', 'Posbírej celkem 50 sýrů v dokončených bězích', 'Collect 50 cheeses in total in finished runs', (s) => s.cheese >= 50),
  a('cheese_500', 5, 'Sýrový baron', 'Cheese baron', 'Posbírej celkem 500 sýrů v dokončených bězích', 'Collect 500 cheeses in total in finished runs', (s) => s.cheese >= 500),
  a('maps_5', 3, 'Průzkumnice', 'Explorer', 'Dokonči 5 různých map', 'Clear 5 different maps', (s) => s.maps >= 5),
  a('maps_all', 10, 'Královna domů', 'Queen of the houses', 'Dokonči všechny mapy', 'Clear every map', (s) => s.mapsTotal > 0 && s.maps >= s.mapsTotal),
  a('no_flap_start', 2, 'Klidný start', 'Calm start', 'Dokonči mapu bez skoku v prvních 3 sekundách', 'Finish a map without jumping in the first 3 seconds', (s) => !!s.run && s.run.firstFlap >= NO_FLAP_TICKS),
  a('perfect_run', 3, 'Do posledního drobku', 'To the last crumb', 'Posbírej v jednom běhu všechno', 'Collect everything on a map in one run', (s) => !!s.run && s.run.perfect),
  a('close_5', 2, 'O vousek', 'By a whisker', '5 těsných úniků v jednom běhu', '5 close shaves in one run', (s) => !!s.run && s.run.close >= 5),
  a('house_salmon', 5, 'Rybí spíž', 'Fish pantry', 'Posbírej všechny lososy v jednom domě', 'Collect every salmon in one house', (s) => s.fullHouse),
  a('goldfish_1', 2, 'Zlatý úlovek', 'Golden catch', 'Chyť zlatou rybku', 'Catch a goldfish', (s) => s.goldfish >= 1),
  a('goldfish_3', 5, 'Tři přání', 'Three wishes', 'Chyť 3 zlaté rybky', 'Catch 3 goldfish', (s) => s.goldfish >= 3),
  a('skin_1', 1, 'Nový kožíšek', 'New coat', 'Kup si barvu v obchodě', 'Buy a colour in the market', (s) => s.skins >= 1),
  a('skin_5', 3, 'Šatník', 'Wardrobe', 'Vlastni 5 koupených barev', 'Own 5 bought colours', (s) => s.skins >= 5),
]);

// ids of the achievements whose condition holds
export const metBy = (s) => ACHIEVEMENTS.filter((x) => x.done(s)).map((x) => x.id);
