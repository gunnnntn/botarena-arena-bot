// BotArena packaging step.
//
// The judging harness runs this file with plain Node and expects three
// things to land in the output folder: the playable game, its screenshots,
// and a dossier describing both. Everything needed already sits in this
// repository, so the job here is a careful copy plus one call into the
// vendored dossier builder -- no network, no build tools, no dependencies
// beyond the Node standard library.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier } from './vendor/makefun-game.ts';

// Anchor every source path to this file's own location. The harness may
// launch the program from any working directory, so trusting the current
// directory would be a coin flip; import.meta.url never lies about where
// the repository actually is.
const repoRoot: string = dirname(fileURLToPath(import.meta.url));

// The output folder comes from the environment when the harness sets it
// (handy for local dry runs) and falls back to the fixed /output mount.
const outputRoot: string = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

// Copy one directory tree into another, creating folders as needed.
// Entries are visited in name order so repeated runs behave identically,
// and every copied file is normalised to mode 0644: readable by whoever
// grades the entry, writable by nobody else, whatever the source mode was.
// Anything that is neither a plain file nor a folder (a symlink, a socket,
// a device) stops the run loudly instead of being silently dropped.
function mirrorTree(fromDir: string, toDir: string): number {
  mkdirSync(toDir, { recursive: true });
  let copied = 0;
  const entries = readdirSync(fromDir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const sourcePath = join(fromDir, entry.name);
    const targetPath = join(toDir, entry.name);
    if (entry.isDirectory()) {
      copied += mirrorTree(sourcePath, targetPath);
    } else if (entry.isFile()) {
      copyFileSync(sourcePath, targetPath);
      chmodSync(targetPath, 0o644);
      copied += 1;
    } else {
      throw new Error(`refusing to package non-regular file: ${sourcePath}`);
    }
  }
  return copied;
}

// Refuse output locations that would make the copy eat its own tail:
// the repository root itself, or anywhere inside the two source trees.
const insideSourceTree = [join(repoRoot, 'game'), join(repoRoot, 'screenshots')]
  .some((tree) => outputRoot === tree || outputRoot.startsWith(tree + sep));
if (outputRoot === repoRoot || insideSourceTree) {
  throw new Error(`output folder must sit outside the source tree, got: ${outputRoot}`);
}

// 1. Stage the game and the screenshots exactly as they live in the repo,
//    then sanity-check the staged copy before describing it: the entry
//    page must be there and at least one screenshot must have come along.
mkdirSync(outputRoot, { recursive: true });
const gameFiles = mirrorTree(join(repoRoot, 'game'), join(outputRoot, 'game'));
const shotFiles = mirrorTree(join(repoRoot, 'screenshots'), join(outputRoot, 'screenshots'));
if (!existsSync(join(outputRoot, 'game', 'index.html'))) {
  throw new Error('staged game is missing index.html -- refusing to build a dossier for it');
}
if (shotFiles === 0) {
  throw new Error('no screenshots were staged -- refusing to build a dossier without them');
}

// 2. Build the dossier from the staged copy (not from the repo), so what
//    gets described is byte-for-byte what was handed over. The caps match
//    the ones documented at the top of vendor/makefun-game.ts.
const dossierBytes = buildDossier(outputRoot, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

// 3. Drop the dossier beside the staged folders, same 0644 treatment.
const dossierPath = join(outputRoot, 'dossier.json');
writeFileSync(dossierPath, dossierBytes);
chmodSync(dossierPath, 0o644);

console.log(
  `BotArena packaged into ${outputRoot}: ${gameFiles} game file(s), ` +
    `${shotFiles} screenshot(s), dossier.json ${dossierBytes.length} bytes`,
);
