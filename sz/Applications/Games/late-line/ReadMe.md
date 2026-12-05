# Late Line

A short night-city maze game for the SynthelicZ Desktop. Seven nights, Monday to Sunday: you finish the late shift and run through the dark city to catch the last train at 23:59. On the way lie letters that were posted years ago and never arrived; deliver one to a red mailbox and you get to read it, but every detour costs minutes. Each city is bigger and darker than the last, rain sets in on Thursday and fog at the weekend, spare minutes carry over, a missed train makes the next night start late, and the ending depends on how many of the seven letters you bring home.

## How It Works

Every night is a seeded braided grid maze: every block a building, every gap a street, more than one route to the station. The time is made for a first-time player exploring in the dark (20 s plus several times the perfect walk, shrinking towards Sunday); one game minute is one real second. The letter and the mailbox lie off the shortest route, so delivering is always a real detour that still fits. The darkness is a canvas layer with soft holes for the player's light, street lamps, neon signs, headlights and the station, each light clipped to its line of sight along the streets so nothing shines through a building. Cars drive the streets, rain draws ripples, steam rises from manholes, moths circle the lamps, and a vignette with fine grain sits over everything.

The music is played live through Web Audio: a night-jazz band (pad, FM electric piano, walking bass, brushed hats, a heartbeat when time runs short) on a lookahead scheduler, layered by scene and tension, with rain and fog beds and stingers for letters, deliveries, caught and missed trains. There are no audio or image files; only the two fonts are loaded.

## Architecture

The game is the same four classic scripts as its standalone build (tinkerloom's itch.io and Game Jolt pages), loaded in order and published on `window.LateLine`:

- **`js/core.js`** -- Pure rules: seeded city generation and braiding, routes, time per night, letter and mailbox placement, weather and light radius, the clock, banking and late starts, endings
- **`js/fx.js`** -- Particles, ambient traffic, roofs and windows, neon signs, moths, post-processing
- **`js/music.js`** -- The procedural night-jazz band and sound effects
- **`js/game.js`** -- Screens (split-flap title board, night cards, play, night end, ending, help, pause), lights and drawing, input; fits the canvas to its frame
- **`app.js`** -- The desktop glue: menu bar, window title, pause only on a hidden tab (`SZ.GameAutoPause`), the `SZ.LateLine` namespace for the e2e runner
- **`index.html`**, **`styles.css`** -- Window chrome, dialogs, framed canvas
- **`fonts/`** -- Bricolage Grotesque and Atkinson Hyperlegible (SIL OFL 1.1)

Progress (night, banked minutes, letters) lives in `localStorage` under `lateline.save`, the sound setting under `lateline.sound`.
