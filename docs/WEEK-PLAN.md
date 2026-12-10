# Slappy Cat: week plan (11-17 Dec 2026)

Goal: a design pass that makes the game look and feel finished, then content and retention.
Rules: client-only first (the sim and the replay format stay untouched, so every stored run stays valid);
`shared/sim.js` changes only where marked [SIM] and then with `tools/solutions.js` + sim tests green;
obstacle readability beats prettiness; every wave ends with a phone check and a CHANGELOG line.

## Where we are
- 960x540 pixel frame, Pixelify Sans, beige "paper" cards, ink outlines, notched frames.
- 20 maps in 5 houses, accounts, salmon wallet, 260 skins, replays, leaderboards, anti-cheat.
- Weak spots: lower half (cat + HUD) is flat, little feedback (no particles, no shake), all houses look alike,
  small text, menus are lists, no daily goal, no sound variety.

## Wave 1: look (Fri-Sat) client only
1. **Cat panel**: coloured wall + shelf under the stage, the cat breathes, blinks, ears twitch; the hand
   leaves a smear and a ring on the cheek; the held cheek (duck) shows a pressed dent.
2. **HUD**: bigger score with a pop on every cheese, one lit bar for progress with map markers (cheese,
   salmon), best-score tick on the bar; touch zones show a faint hint on the first run.
3. **Juice**: dust puff on landing and take-off, cheese sparkle burst, crate "thud" shake (1-2 px, 80 ms),
   death: freeze 90 ms, white flash, mouse spins out, cat leaps in with a motion smear; slow-mo on the last 1 s
   before the trap; respects reduced motion.
4. **Per-house palette + parallax**: cottage warm wood, tower block grey/teal, poor quarter rust, centre neon at
   dusk, villa gold/marble. Two parallax layers (window, lamps, shelf) per house, same hitbox art as now.
5. **Screens**: map picker as tiles (house art, lock, stars, best score), shop as a grid with live preview of
   cat + mouse, leaderboards with avatar skins, screen transitions (pixel wipe).
6. Accept: obstacle contrast checked against every new palette (extend `pixel.test.js`), 60 fps on the phone,
   screenshots of all 20 maps in docs/shots.

## Wave 2: feel and comfort (Sun)
1. Haptics on slap, land, death; sound mix (per-house ambient loop, cheese pickup pitch ladder, UI blips).
2. Settings: music/sfx sliders, reduced motion, high contrast, left-hand swap, screen shake level.
3. Portrait phone layout (rotate hint or a taller stage), safe-area insets, bigger tap targets in menus.
4. Pause on hidden page (as in Horda), no audio in the background.
5. Install as PWA (icon, splash, offline map data) and a small first-run tutorial (3 prompts, then never).

## Wave 3: new things to play (Mon-Wed)
1. **Daily run** [SIM-free]: one map per day, shared seed for foil balls, own board, streak counter with a
   salmon reward at 3/7/14 days.
2. **Ghost**: translucent mouse replaying your best (or a friend's) run; uses the stored input log.
3. **Skins v2**: hats and accessories for the cat and mouse (bow tie, crown, goggles), an animated tail/ears;
   goldfish-only rare skins; a preview in the shop; sort and favourites.
4. **Achievements** (30): no-flap start, 50 cheeses, all salmon in a house, goldfish x3, ...; salmon reward.
5. **New maps** (house 6: attic/cat café, 4 maps) [SIM data only: maps.json, regenerate hash, check `solver`].
6. **Mouse perks** cosmetic only (trail colours, landing dust colours) so boards stay fair.

## Wave 4: polish and social (Thu-Fri)
1. Share a run as an image (score, map, skin) and a replay link; Open Graph preview card.
2. Weekly board reset with a hall of fame; profile page (stats, favourite map, total slaps).
3. Server: stats dashboard (runs/day, drop-off per map), backup check, rate-limit review, CI on x86.
4. Balance: use `solver.js` to list the hardest 5 maps by completion rate and soften the worst spots.

## Last day: soak and ship
Full test run (node tests, replay of the stored runs), phone check on Huawei P40 Pro and one iPhone-size
viewport, backup, deploy, CHANGELOG, short "what changed" note.

## Out of scope (parked)
Multiplayer, ads, real-money items, anything that changes scoring or hitboxes.

## Risks
- Prettier backgrounds can hide obstacles: contrast test is a gate for every palette.
- Particles can drop fps on weak phones: cap counts, auto-lower on slow frames.
- New maps change layout hashes: the migration drops stored runs of changed maps, only new maps are added.
- Design is subjective: Jakub reviews screenshots after Wave 1; stop and adjust before Wave 3.
