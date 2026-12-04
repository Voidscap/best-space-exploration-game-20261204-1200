// STARWARD — The Kestrel Survey: the hand-in program for this entry
// (Node 22, standard library only, no build step). It mirrors this
// repository's game/ and screenshots/ into the output directory and writes
// /output/dossier.json — the summary the judge reads — using the vendored
// make.fun library. The program is run twice and both runs must produce
// identical bytes, so it reads nothing outside the repository and writes
// nothing besides the copy and the dossier.
//
// Away from the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// This file's own directory is the repository root, wherever it was unpacked.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the playable game across first, then the screenshots beside it.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's caps. Only text_max_bytes shapes the dossier's bytes; the
// rest make this program refuse an entry the scorer would refuse anyway
// (over 4 screenshots, one screenshot over 256 KiB, over 993 files or
// 48 MiB under game/, or a path under game/ longer than 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
