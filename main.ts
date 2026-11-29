// Tumbleworks — dossier builder.
//
// This little program stages the entry for the make.fun physics-sandbox
// bounty and asks the kit's buildDossier() to summarise it. It takes the
// game/ folder and the screenshots/ folder that sit next to this file,
// lays them out under an output directory, and writes dossier.json there:
// a canonical JSON record of the game's sources plus the screenshots the
// judges will look at. The dossier is what the scorer re-derives from the
// same files, so if this program's output and the scorer's disagree, the
// entry is rejected — running it locally is the way to catch that early.
//
// Run it from this directory with:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// MAKEFUN_OUTPUT_DIR defaults to /output when it is not set.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The caps the bounty gate hands the scorer. They are passed through
// unchanged so this program refuses exactly where the scorer would:
// a 160 KiB budget for the dossier text, at most four screenshots of at
// most 256 KiB each, and the game tree bounded at 993 entries, 48 MiB
// total, with no single path longer than 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Where this file lives is the repository root; the game and the
// screenshots live beside it.
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// A plain-English guess at what went wrong, keyed off the cap the
// dossier builder names. The builder's own message stays the authority;
// this only points at the usual suspects so a failed run is quicker
// to diagnose.
function likelyCause(limit: string | null): string {
  switch (limit) {
    case 'text_max_bytes':
      return 'The dossier text budget is too small for this game — the sources are too long for the text cap.';
    case 'screenshots.max':
      return 'There are too many screenshots — the bounty allows at most four.';
    case 'screenshots.max_bytes':
      return 'One of the screenshots is too large — each must fit in 256 KiB.';
    case 'game_max_files':
      return 'game/ holds too many files and folders for the 993-entry cap.';
    case 'game_max_bytes':
      return 'game/ is too big in total for the 48 MiB cap.';
    case 'game_path_max_bytes':
      return 'One file under game/ has a path longer than 1000 bytes.';
    default:
      return 'The usual suspects: a missing game/ folder, a missing game/index.html, or a screenshots/ folder with no images in it.';
  }
}

function build(): void {
  mkdirSync(outDir, { recursive: true });

  // Clear any previous run's staging first: without this, files deleted
  // from game/ since the last run would linger in the output and end up
  // in the dossier, so a re-run would not reproduce a clean build.
  const gameSrc = join(repoRoot, 'game');
  const gameDst = join(outDir, 'game');
  rmSync(gameDst, { recursive: true, force: true });
  cpSync(gameSrc, gameDst, { recursive: true });

  const shotsSrc = join(repoRoot, 'screenshots');
  const shotsDst = join(outDir, 'screenshots');
  rmSync(shotsDst, { recursive: true, force: true });
  mkdirSync(shotsDst, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDst, { recursive: true });
  }

  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`dossier written: ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

try {
  build();
} catch (err) {
  if (err instanceof DossierError) {
    console.error('Dossier refused — no dossier.json was written.');
    console.error(`Reason: ${err.message}`);
    if (err.limit !== null) {
      console.error(`Cap involved: ${err.limit}`);
    }
    console.error(`Likely cause: ${likelyCause(err.limit)}`);
    process.exit(1);
  }
  throw err;
}
