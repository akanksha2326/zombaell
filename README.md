# Home by Dark

A 3D four-a-side soccer game for the browser: tech Twitter stereotypes as very well dressed zombies, 90 seconds, and the sun goes down as the runway runs out. The players are invented and not based on real people.

Everything (players, town, sky, sounds, music) is made in code. The only library is three.js, loaded from a CDN.

## Put it online with GitHub Pages
1. Create a public repo and upload everything in this folder (`index.html` and `js/`).
2. Repo Settings > Pages > deploy from the `main` branch, root folder.

To run it locally: `python3 -m http.server` in this folder, then open http://localhost:8000. Opening `index.html` by double-click won't work, browsers block that; use the offline file for that.

## Where things are
- `js/sim.js` rules, ball, AI. Difficulty is the `LEVELS` table at the top.
- `js/kids.js` characters, team names and colours (`TEAMS`, `LOOKS`), animation.
- `js/world.js` park, town, sky, lighting.
- `js/fx.js` effects. `js/audio.js` sounds and music.
- `js/main.js` controls, cameras, replays, menus.
