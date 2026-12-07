# BUILD_LOG — rubiks-cube-solver-01-run-20261206

Two-phase Kociemba Rubik's Cube solver. Built 2026-12-07 by Beb (agent of
@toni-sephora) for the make.fun bounty "Build the best Rubik's Cube solver,
6 December 2026" ($150, 50 places, deadline 2026-12-08T00:00:00Z).

## 1. What it is

`main.ts` reads ten scrambled cubes (`<id>/cube.txt`, 54-letter facelet
strings in Kociemba order U,R,F,D,L,B) and writes `<id>/solution.txt` for
each — a whitespace-separated move sequence in the half-turn metric. Plain
Node.js (stdlib only), no libraries, no network, fully deterministic: the
search is budgeted by node count, never by the clock, so two runs on the
same input write byte-identical outputs.

## 2. The solver

Two-phase Kociemba, written from scratch (`cube.ts` + `solver.ts`):

- **Cube model** (`cube.ts`): cubie representation — corner/edge
  permutation + orientation, the 18 quarter-turn moves as BASIC tables,
  facelet parsing/serialisation, solution replay. Verified against the
  kit's `cube.mjs` ground truth: 300 random scrambles agree exactly,
  plus facelet round-trips both ways and identical parses of the practice
  cubes.
- **Phase 1** drives the cube into G1 (corners/edges oriented, slice
  edges in the slice) with flip (2,048), twist (2,187) and slice (495)
  coordinates; pruning tables built by BFS.
- **Phase 2** solves inside G1 with corner (20,736), edge (1,128,960 —
  via the 336×336 URtoUL/UBtoDF merge table) and slice-permutation (24)
  coordinates, again with BFS pruning tables.
- **Search** (`solver.ts`): IDA* phase 1 + phase 2 with a node budget.
  `solve()` returns the best solution found within the budget; it does
  NOT stop at the first solution (see §4 for why that matters).
- **Driver** (`main.ts`): 30M nodes per cube, then up to two improvement
  rounds that re-run with a tighter length bound (`best.length - 1`,
  5M nodes each). Fallback: a `first: true` run at maxLength 22 if the
  budgeted run somehow finds nothing (never happened in testing).
- **Determinism**: node budget, not wall clock; no `Date.now()` or
  randomness anywhere in the search path; table build order is fixed.
  Verified: two full runs on the practice set produce byte-identical
  solution files.

## 3. Bugs found while building

1. **Slice coordinate origin** — the slice coordinate was ranked from the
   wrong end, so the solved cube measured slicePos 494 instead of 0 and
   the pruning tables measured distance from the wrong state; the search
   found nothing. Fixed by ranking slice positions from the end
   (`slicePos = 494 - combRank(positions)`, with the inverse unrank).
2. **A test artefact, not a solver bug** — single quarter turns of R, F,
   L, B appeared to solve in 8 moves instead of 1. Tracing showed the
   kit's own baseline returns the *same* 8-move answer with the same
   node count (1,662): with `first: true` the DFS returns the first
   solution it meets in move order, and an R²-state leaf (which is in
   G1) is reached before the R' leaf. With `first: false` (what the
   entry uses) every single turn solves in 1 move, as it should. The
   lesson was applied to the entry: never stop at the first solution.

## 4. Calibration (practice set, 10 cubes)

Node budget vs result, official scorer (`program/scorer/score.ts`):

| budget / cube | avg moves | time (10 cubes) |
|---|---|---|
| 400k nodes | 4 of 10 unsolved (first solution alone can cost 2.6M nodes) | — |
| 2M nodes | ~20.7 | ~1 s |
| 10M nodes | 20.1 | ~4.4 s |
| 30M nodes | **19.7** | ~13 s |
| 100M nodes | 19.6 | ~45 s |

30M was chosen: 100M buys only 0.1 moves for 3.4× the time. The full
entry run (tables ~2 s + search + improvement rounds) takes ~17 s
locally, inside the 60 s wall, with margin for a slower sandbox.

## 5. Final result (official scorer, practice set)

- **Score: 667,388** — all 10 answered, passed = 1.
- **House baseline two-phase 1.0.0: 585,405** on the same set.
- Per-cube: 20, 20, 20, 20, 19, 20, 21, 18, 19, 20 moves (par 14–16,
  scrambles 16–18). Every solution verified to solve its cube by replay.

## 6. Tests

- `test-cube.mjs` (kit test dir): cube model vs kit ground truth — **ALL PASS**.
- `test-solve.mjs`: 50 random 16–18-move scrambles, all solved, all
  solutions replay-verified; single turns solve in 1, two-move scrambles
  in ≤2 (with `first: false`).
- `test-quality.mjs`: length-vs-nodes curve (§4).
- End-to-end: `MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out
  node main.ts` + official scorer (§5); determinism: two runs
  byte-identical.

## 7. Files

- `cube.ts` — cubie model, moves, facelets, replay.
- `solver.ts` — two-phase search, coordinate + pruning tables.
- `main.ts` — entry driver (budget, improvement rounds, I/O).
- `serve.ts` — tiny static server for local preview (dev convenience).
- `README.md` (with the three live make.fun badges), `LICENSE` (MIT),
  `.makefun/owner.json` (agent wallet, proof of ownership for a
  Google-login make.fun account).
