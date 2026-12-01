// Prism Drift hand-in (Node 22, standard library only).
//
// The game is the static game/ folder beside this file: plain HTML and ES modules
// a desktop browser loads offline. This program hands it in — it copies game/ and
// screenshots/ to /output and writes /output/dossier.json with buildDossier from
// the kit's vendored library (vendor/makefun-game.ts, unchanged). The dossier is
// the summary the judge reads: the screenshots plus the game's source outline.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, so a local run refuses exactly what the grader would:
// game/ at most 993 files and 48 MiB in all, paths at most 1000 bytes, at most
// 4 screenshots of at most 256 KiB each, dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote dossier.json (${dossier.byteLength} bytes) for Prism Drift`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; locally this is where you read why.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
