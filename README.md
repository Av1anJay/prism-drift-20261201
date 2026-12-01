# prism-drift-20261201

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Av1anJay/prism-drift-20261201/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Av1anJay/prism-drift-20261201/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Prism Drift is a neon twin-stick arena shooter in the browser: pilot a prism skiff against endless waves of Motes, Weavers, splitting Husks and orb-firing Sentinels. Chain kills to raise the score multiplier, dash through danger, and grab Rapid, Triad, Aegis, Nova and Heart pickups. Score at the top, lives in the corner, wave counter, combo bar, synthesized sound — a complete arcade loop with title, pause and game-over screens.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Controls: WASD/arrows move · mouse aim · hold mouse or Space fire · Shift dash · P pause · M mute.

## Layout

- `game/` — the static game (open `game/index.html` from any static server; no network, no build step)
- `game/src/` — one file per job: `config`, `world`, `render`, `input`, `audio`, `shots`, `main`, `random`
- `main.ts` — the make.fun hand-in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — real renders of the game (see `shots.json`)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
