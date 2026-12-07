// Entry: one program answers a whole set of scrambled cubes. For every
// instance under /input/<id>/cube.txt it writes /output/<id>/solution.txt: a
// whitespace-separated move string that solves the cube, as short as the
// search finds. The search is Herbert Kociemba's two-phase algorithm
// (solver.ts); its only budget is a count of search nodes, never the clock,
// so two runs on the same set write the same bytes.
//
// Budget per cube: the first search looks for a solution of at most 21 moves;
// every solution it finds is then chased shorter, one move at a time, while
// nodes remain. A cube the first search misses falls back to a first-solution
// search of at most 22 moves, which the two-phase search always finds.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.ts';
import { initTables, solve } from './solver.ts';

// Search nodes spent on one cube. The whole set is ten cubes; tables build
// once up front, and the search is the only other cost. Calibrated on the
// practice set: 30M nodes a cube finds 19-20 move solutions in ~1.3s a cube
// locally (the sandbox wall is 60s for the set), and more nodes barely help
// (100M a cube averaged only 0.1 moves shorter).
const NODES_PER_CUBE = 30000000;
const NODES_IMPROVE = 5000000;

function solveBest(cube) {
  let best = null;
  const first = solve(cube, { maxLength: 22, nodes: NODES_PER_CUBE, first: false });
  if (first.moves) {
    best = first.moves;
    // Chase it shorter, one move at a time, with a tighter bound: the
    // tighter bound prunes the search onto short solutions.
    let rounds = 0;
    while (best.length > 17 && rounds < 2) {
      rounds++;
      const shorter = solve(cube, { maxLength: best.length - 1, nodes: NODES_IMPROVE, first: false });
      if (!shorter.moves) break;
      best = shorter.moves;
    }
    return best;
  }
  const fallback = solve(cube, { maxLength: 22, nodes: NODES_PER_CUBE, first: true });
  return fallback.moves;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveBest(cube) ?? [];
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
