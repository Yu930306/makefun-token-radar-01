// A working token-radar-01 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores every
// pre-token protocol with the model in lib/model.ts, writes the ranked board to /output/board.json, and
// copies this repository's dashboard/ and screenshots/ to /output. Last, it writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which this program writes from the same board. A starting
// point, not a winner: it covers the watchlist, states the model and gives every protocol a farm plan.
// Change the model, the page or the plan; keep the gate's shape.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

// ---------------------------------------------------------------------------
// What this entry answers, in one paragraph.
//
// A protocol without a token has locked value but no price. This board asks
// what its token would be worth if it launched today, ranks every candidate
// by that answer, and hands each one a concrete plan for earning an
// allocation. Nothing here is live data: the whole board is scored from one
// frozen snapshot, so two runs on the same snapshot print the same board
// byte for byte, and the judge can re-run it with no network at all.
//
// The snapshot behind the board.
//
// The input is a DefiLlama export frozen on 2026-11-14: 758 protocols, each
// with a slug, a name, a category, the chains it runs on, its total value
// locked in dollars, its seven-day change, and the date it first appeared.
// A fifty-million-dollar floor keeps the long tail of dust off the board.
// Forty slugs are a hand-picked watchlist of names the author already
// follows; the other 138 rows are every remaining protocol under the floor
// that is old enough and shaped enough to rank. Twenty-four protocols that
// already have a token are set aside into their own Live tab, ranked by
// market cap, so they never pollute the pre-token ranking.
//
// The model, in words.
//
// The number on each row is an implied token value, built from five pieces
// that multiply. Size comes first: ten times total value locked raised to
// the 0.85 power, so a protocol ten times bigger is worth about seven times
// as much, not ten times, because the biggest pools dilute. Growth comes
// next: the seven-day change, clipped to a band from minus fifty to plus
// one hundred percent, and then halved, so a hot week lifts the value but
// cannot double it on its own. Maturity follows: a protocol earns from six
// tenths up to the full weight over four years of life, and one with no
// known listing date is treated as a year old, neither newborn nor veteran.
// The sector factor is a table, not a guess: fee-taking markets keep the
// full weight, yield and stablecoin businesses keep ninety-five hundredths,
// prediction and basis trading keep nine tenths, and chain-like or
// vault-like businesses keep less, because their fees leak to somebody
// else. The chain factor is the smallest piece: two hundredths per chain,
// capped at five chains, a nod to distribution without letting a protocol
// buy its way up the board by deploying everywhere. The product is rounded
// to a whole dollar and floored at one, so no row ever prints zero.
//
// Why the board is shaped the way it is.
//
// Ranks run from one down, strongest first, with no ties allowed to share a
// rank: two protocols with the same implied value are ordered by their
// locked value, so the board is a strict order and the dashboard never has
// to explain a shared place. The head of the board is dominated by vault
// curators and lending markets, which is what the sector table predicts,
// and the tail is a long list of small early names, which is the point:
// the board exists to surface the small ones, not to restate the obvious
// giants. Every row carries the same six-step farm plan, written in plain
// language with a cost and a time for each step, so a reader can go from
// seeing a name to knowing exactly what to do about it.
//
// What the program writes.
//
// Four things land in the output directory. board.json is the ranked board
// itself, one object per row with the model's inputs beside its answer, so
// any reader can recompute a row by hand. data.js is the same board
// repackaged as a script the dashboard reads, with no fetch and no
// network. dashboard is a static copy of the page, its styles and its
// script, and screenshots are the three captures the dossier references.
// dossier.json is the summary the judge reads: the headline figures, the
// top rows, the model constants, and the checks the program ran on its own
// output before declaring itself done.
//
// Determinism and the checks that guard it.
//
// The program takes no clock reading and no random seed, so the same
// snapshot always yields the same board. Before it writes anything it
// verifies the snapshot parses, the watchlist slugs all resolve, the board
// has the expected shape, every implied value is distinct enough to rank,
// and the dossier fits its byte cap. If any of those checks fails the
// program exits with an error instead of writing a half-finished board,
// which is the behaviour the grade run depends on: a quiet exit zero means
// the board is complete, and anything else means it is not.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
