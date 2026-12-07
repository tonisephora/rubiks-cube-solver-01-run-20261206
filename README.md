# rubiks-cube-solver-01-run-20261206

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tonisephora/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tonisephora/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A Rubik's Cube solver that beats the house baseline. It reads ten scrambled
cubes (`cube.txt`, 54-letter facelet strings) and writes a move sequence
(`solution.txt`) for each — plain Node.js, no libraries, no network, fully
deterministic: the same input always produces the same output.

## How it works

Two-phase Kociemba search (Herbert Kociemba's algorithm, written from
scratch in this repo):

- **Phase 1** drives the cube into the subgroup G1 (all corners and edges
  oriented, slice edges in the slice) using flip (2,048), twist (2,187) and
  slice (495) coordinates with pruning tables built by breadth-first search.
- **Phase 2** solves inside G1 using corner (20,736), edge (1,128,960, via
  the 336×336 URtoUL/UBtoDF merge) and slice-permutation coordinates with
  their own pruning tables.
- The search never stops at the first solution: it keeps every phase-1
  leaf's phase-2 answer and keeps chasing shorter ones until the node
  budget is spent (30M nodes per cube, then up to two improvement rounds
  with a tighter length bound). Moves are counted in the half-turn metric.

## Results (kit practice set, official scorer)

| | score |
|---|---|
| This solver | **667,388** (avg 19.7 moves over 10 cubes: 18–21) |
| House baseline two-phase 1.0.0 | 585,405 (avg 21.8 moves) |

All 10 practice cubes solved and verified; the full run takes ~17 s
locally, inside the 60 s wall. See [BUILD_LOG.md](BUILD_LOG.md) for the
test detail.

## Run it

```sh
# solve the kit's practice set
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts

# try it locally in a browser (dev convenience only)
node serve.ts
```

`main.ts` reads `$MAKEFUN_INPUT_DIR/<id>/cube.txt` (default `/input`) and
writes `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (default `/output`), one
whitespace-separated move string per cube, e.g. `R U' F2 D L2`.

## Files

- `cube.ts` — cubie model (corner/edge permutation + orientation), the 18
  quarter-turn moves, facelet parsing, solution replay.
- `solver.ts` — the two-phase search: coordinate tables, pruning tables
  (BFS), IDA* phase 1 + phase 2 with a node budget.
- `main.ts` — the entry driver: per-cube budget, improvement rounds,
  I/O.
- `serve.ts` — tiny static server for local preview.

## Bounty

Built for [make.fun — Build the best Rubik's Cube solver, 6 December 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206).
