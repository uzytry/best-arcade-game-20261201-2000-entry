// Prism Aegis hand-in program (Node 22, standard library only).
//
// The entry is this directory's game/ folder — plain static files a desktop browser
// loads offline — plus screenshots/ with the game's own renders. This program copies
// both to /output and writes /output/dossier.json with the vendored make.fun library,
// which is the summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Play locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest refuse an
// entry the scorer would refuse, so a local run names every problem before submission.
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
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written: game/, screenshots/ and the dossier are in', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

/** List every cap or rule the copied entry breaks, so one local run shows them all. */
function collectRefusals(dir: string): string[] {
  const found: string[] = [];
  const num = (v: number): string => v.toLocaleString('en-US');

  const walk = (root: string, rel: string, sink: { entries: number; bytes: number }): void => {
    let listing;
    try {
      listing = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      sink.entries += 1;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`dossier cap: game/${path} is a path of ${num(Buffer.byteLength(path))} bytes (max ${num(caps.game_path_max_bytes ?? 1000)})`);
      }
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) walk(root, path, sink);
      else if (st.isFile()) sink.bytes += st.size;
      else found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  };

  const gameDir = join(dir, 'game');
  let gameIsDir = false;
  try {
    gameIsDir = lstatSync(gameDir).isDirectory();
  } catch {
    gameIsDir = false;
  }
  if (!gameIsDir) {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const sink = { entries: 0, bytes: 0 };
    walk(gameDir, '', sink);
    if (sink.entries > (caps.game_max_files ?? 993)) {
      found.push(`dossier cap: game/ has ${num(sink.entries)} files and directories (max ${num(caps.game_max_files ?? 993)})`);
    }
    if (sink.bytes > (caps.game_max_bytes ?? 50331648)) {
      found.push(`dossier cap: game/'s files come to ${num(sink.bytes)} bytes (max ${num(caps.game_max_bytes ?? 50331648)})`);
    }
    const indexPath = join(gameDir, 'index.html');
    if (!existsSync(indexPath)) {
      found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    } else if (lstatSync(indexPath).size > 1048576) {
      found.push(`dossier cap: game/index.html is ${num(lstatSync(indexPath).size)} bytes (max 1,048,576)`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  let shotsIsDir = false;
  try {
    shotsIsDir = lstatSync(shotsDir).isDirectory();
  } catch {
    shotsIsDir = false;
  }
  if (!shotsIsDir) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    const maxShots = caps.screenshots?.max ?? 4;
    const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${num(shots.length)} files (max ${num(maxShots)}): ${shots.join(', ')}`);
    }
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${num(bytes)} bytes (max ${num(maxShotBytes)})`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** The refusal report: every problem found, then buildDossier's own first refusal. */
function refusalReport(dir: string, err: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir);
  } catch {
    // A file vanished mid-walk: buildDossier's own words below still name the refusal.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const noun = found.length === 1 ? '1 reason' : `${found.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${noun}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
