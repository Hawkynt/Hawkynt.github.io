# Late Line

A short night-city arcade game for the SynthelicZ Desktop. You ride the last train, the 23:59. At every stop you jump off with three letters that arrived years late: the courier runs on their own, you turn at corners and flick each letter into its flagged mailbox (right beside it is PERFECT), then catch the train before it leaves. Every letter holds the train a few seconds longer; coins and perfect throws build a multiplier. Every stop the city gets meaner (stray dogs that warn before they lunge, puddles, traffic, rain, fog). A run takes a few minutes; your best score, kit upgrades, seven story letters and a daily city stay. The first time you start, a short training round on a small map teaches steering, throwing, last call and traffic; it can be skipped and replayed from the title.

## How It Works

The shift city is a seeded 26 × 16 grid with many loops (every block a building, every gap a street); the camera follows the walker. Rewards, the time a train waits at each stop and the level ramp are tuned by a balance test with a human stand-in (a courier lasts a few minutes, a perfect runner longer, nobody forever). The darkness is a canvas layer with soft holes for the player's light, street lamps, neon signs, headlights and the station, each light clipped to its line of sight along the streets so nothing shines through a building; the static city, darkness and lamp glow are cached layers for a steady frame rate. Cars drive the streets, rain draws ripples, steam rises from manholes, moths circle the lamps, and a vignette with fine grain sits over everything.

The music is played live through Web Audio: a night-jazz band (pad, FM electric piano, walking bass, brushed hats, a heartbeat when time runs short) on a lookahead scheduler, layered by scene and tension, with rain and fog beds and stingers for letters, deliveries, caught and missed trains. There are no audio or image files; only the two fonts are loaded.

## Architecture

The game is the same four classic scripts as its standalone build (tinkerloom's itch.io and Game Jolt pages), loaded in order and published on `window.LateLine`:

- **`js/core.js`** -- Pure rules: seeded shift city, the training map and its steps, the goal line, routes, flags by distance band, throws, stops and stations, rewards, combo, compass, levels, breath, dogs, weather and light, kit, daily run, story letters
- **`js/fx.js`** -- Particles, ambient traffic, roofs and windows, neon signs, moths, post-processing
- **`js/music.js`** -- The procedural night-jazz band and sound effects
- **`js/game.js`** -- Screens (split-flap title board, shift card, play with camera, the animated courier, last call and the ride between stops, end card, kit, help, pause), lights and drawing, input; fits the canvas to its frame
- **`app.js`** -- The desktop glue: menu bar, window title, pause only on a hidden tab (`SZ.GameAutoPause`), the `SZ.LateLine` namespace for the e2e runner
- **`index.html`**, **`styles.css`** -- Window chrome, dialogs, framed canvas
- **`fonts/`** -- Bricolage Grotesque and Atkinson Hyperlegible (SIL OFL 1.1)

Best score, lifetime deliveries, kit and daily results live in `localStorage` under `lateline.kit`, the sound setting under `lateline.sound`.
