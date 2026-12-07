// Herbert Kociemba's two-phase algorithm, my own implementation. Phase 1 moves
// the cube into the subgroup G1 (every edge and corner oriented, the four
// middle-slice edges inside the middle slice) with any face turn; phase 2
// solves it from there with only U, U2, U', R2, F2, D, D2, D', L2, B2. Both
// phases are iterative-deepening depth-first searches (IDA*) guided by
// pruning tables that give the exact distance-to-go in a relaxed coordinate
// space. The search counts nodes, never the clock, so a run is deterministic:
// the same input always takes the same path through the search.
//
// Coordinates (all read off the cubie state, each with a get and a set that
// are exact inverses):
//   twist  0..2186   corner orientations as a base-3 number (first 7 corners)
//   flip   0..2047   edge orientations as a base-2 number (first 11 edges)
//   frtobr 0..11879  where the four slice edges (FR,FL,BL,BR) sit and in what
//                    order: slice position (0..494) * 24 + slice order (0..23)
//   corner6 0..20159 which six of the eight corner positions hold corners
//                    URF..DLF, and in what order
//   edge6  0..20159  which six of the eight U/D edge positions hold edges
//                    UR..DF, and in what order (only read inside G1)
//   edge3a 0..1319   where edges UR,UF,UL sit among the twelve positions
//   edge3b 0..1319   where edges UB,DR,DF sit among the twelve positions
//   parity 0..1      parity of the corner permutation

import { BASIC, Cube } from './cube.ts';

const Cnk = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
};
const fact = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

// Rank of the sorted position list `pos` (k of n) in colex order.
const combRank = (pos) => {
  let r = 0;
  for (let i = 0; i < pos.length; i++) r += Cnk(pos[i], i + 1);
  return r;
};
// Inverse: the sorted position list of rank `r` (k of n).
const combUnrank = (r, k, n) => {
  const pos = [];
  let x = k;
  for (let p = n - 1; p >= 0 && x > 0; p--) {
    const c = Cnk(p, x);
    if (r >= c) {
      pos.unshift(p);
      r -= c;
      x--;
    }
  }
  return pos;
};
// Lehmer rank of `seq` (a permutation of the sorted values `vals`).
const permRank = (seq, vals) => {
  const rest = vals.slice();
  let r = 0;
  for (let i = 0; i < seq.length; i++) {
    const idx = rest.indexOf(seq[i]);
    r = r * (seq.length - i) + idx;
    rest.splice(idx, 1);
  }
  return r;
};
// Inverse: the permutation of `vals` with Lehmer rank `r`.
const permUnrank = (r, vals) => {
  const rest = vals.slice();
  const out = [];
  for (let i = vals.length; i > 0; i--) {
    const f = fact(i - 1);
    const idx = (r / f) | 0;
    r %= f;
    out.push(rest.splice(idx, 1)[0]);
  }
  return out;
};

const SLICE_EDGES = [8, 9, 10, 11];

const coord = {
  twist: {
    get(c) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i];
      return v;
    },
    set(c, v) {
      let s = 0;
      for (let i = 6; i >= 0; i--) {
        c.co[i] = v % 3;
        s += c.co[i];
        v = (v / 3) | 0;
      }
      c.co[7] = (3 - (s % 3)) % 3;
      return c;
    },
  },
  flip: {
    get(c) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i];
      return v;
    },
    set(c, v) {
      let s = 0;
      for (let i = 10; i >= 0; i--) {
        c.eo[i] = v % 2;
        s += c.eo[i];
        v = (v / 2) | 0;
      }
      c.eo[11] = s % 2;
      return c;
    },
  },
  frtobr: {
    get(c) {
      const pos = [];
      for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
      const cubies = pos.map((p) => c.ep[p]);
      // Ranked from the end, so the solved cube (slice edges home at
      // positions 8..11) has slice position 0: the pruning tables measure
      // distance from the solved state.
      return (494 - combRank(pos)) * 24 + permRank(cubies, SLICE_EDGES);
    },
    set(c, v) {
      const pos = combUnrank(494 - ((v / 24) | 0), 4, 12);
      const cubies = permUnrank(v % 24, SLICE_EDGES);
      const rest = [0, 1, 2, 3, 4, 5, 6, 7];
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 4; i++) c.ep[pos[i]] = cubies[i];
      for (let i = 0; i < 12; i++) if (c.ep[i] === -1) c.ep[i] = rest.shift();
      for (let i = 0; i < 12; i++) c.eo[i] = 0;
      return c;
    },
  },
  corner6: {
    get(c) {
      const pos = [];
      for (let i = 0; i < 8; i++) if (c.cp[i] <= 5) pos.push(i);
      const cubies = pos.map((p) => c.cp[p]);
      return combRank(pos) * 720 + permRank(cubies, [0, 1, 2, 3, 4, 5]);
    },
    set(c, v) {
      const pos = combUnrank((v / 720) | 0, 6, 8);
      const cubies = permUnrank(v % 720, [0, 1, 2, 3, 4, 5]);
      const rest = [6, 7];
      for (let i = 0; i < 8; i++) c.cp[i] = -1;
      for (let i = 0; i < 6; i++) c.cp[pos[i]] = cubies[i];
      for (let i = 0; i < 8; i++) if (c.cp[i] === -1) c.cp[i] = rest.shift();
      for (let i = 0; i < 8; i++) c.co[i] = 0;
      return c;
    },
  },
  edge6: {
    get(c) {
      const pos = [];
      for (let i = 0; i < 8; i++) if (c.ep[i] <= 5) pos.push(i);
      if (pos.length !== 6) return 0; // outside G1: never read by the search
      const cubies = pos.map((p) => c.ep[p]);
      return combRank(pos) * 720 + permRank(cubies, [0, 1, 2, 3, 4, 5]);
    },
    set(c, v) {
      const pos = combUnrank((v / 720) | 0, 6, 8);
      const cubies = permUnrank(v % 720, [0, 1, 2, 3, 4, 5]);
      const rest = [6, 7];
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 6; i++) c.ep[pos[i]] = cubies[i];
      for (let i = 0; i < 8; i++) if (c.ep[i] === -1) c.ep[i] = rest.shift();
      for (let i = 8; i < 12; i++) c.ep[i] = i;
      for (let i = 0; i < 12; i++) c.eo[i] = 0;
      return c;
    },
  },
  edge3a: {
    get(c) {
      const pos = [];
      for (let i = 0; i < 12; i++) if (c.ep[i] <= 2) pos.push(i);
      const cubies = pos.map((p) => c.ep[p]);
      return combRank(pos) * 6 + permRank(cubies, [0, 1, 2]);
    },
    set(c, v) {
      const pos = combUnrank((v / 6) | 0, 3, 12);
      const cubies = permUnrank(v % 6, [0, 1, 2]);
      const rest = [3, 4, 5, 6, 7, 8, 9, 10, 11];
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 3; i++) c.ep[pos[i]] = cubies[i];
      for (let i = 0; i < 12; i++) if (c.ep[i] === -1) c.ep[i] = rest.shift();
      for (let i = 0; i < 12; i++) c.eo[i] = 0;
      return c;
    },
  },
  edge3b: {
    get(c) {
      const pos = [];
      for (let i = 0; i < 12; i++) if (c.ep[i] >= 3 && c.ep[i] <= 5) pos.push(i);
      const cubies = pos.map((p) => c.ep[p]);
      return combRank(pos) * 6 + permRank(cubies, [3, 4, 5]);
    },
    set(c, v) {
      const pos = combUnrank((v / 6) | 0, 3, 12);
      const cubies = permUnrank(v % 6, [3, 4, 5]);
      const rest = [0, 1, 2, 6, 7, 8, 9, 10, 11];
      for (let i = 0; i < 12; i++) c.ep[i] = -1;
      for (let i = 0; i < 3; i++) c.ep[pos[i]] = cubies[i];
      for (let i = 0; i < 12; i++) if (c.ep[i] === -1) c.ep[i] = rest.shift();
      for (let i = 0; i < 12; i++) c.eo[i] = 0;
      return c;
    },
  },
};

const cornerParity = (c) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  return s % 2;
};

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2 (move numbers).
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// The moves allowed after a move of face f: no face twice running, opposite
// faces only in the order U D, R L, F B (they commute, so one order suffices).
const nextMoves = (allowed) =>
  Array.from({ length: 7 }, (_, last) => {
    const out = [];
    for (const m of allowed) {
      const face = (m / 3) | 0;
      if (last === 6 || (face !== last && face !== last - 3)) out.push(m);
    }
    return Int8Array.from(out);
  });
const NEXT1 = nextMoves(Array.from({ length: 18 }, (_, m) => m));
const NEXT2 = nextMoves(MOVES2);

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRTOBR = 11880;
const N_SLICE = 495;
const N_CORNER6 = 20160;
const N_EDGE6 = 20160;
const N_EDGE3 = 1320;

const T = {};

function buildMoveTable(name, size, moves) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    coord[name].set(cube, i);
    for (const m of moves) {
      const c2 = cube.clone();
      c2.turn(m);
      table[i * 18 + m] = coord[name].get(c2);
    }
  }
  return table;
}

// Breadth-first distances from 0 in a coordinate space, by queue: every
// state is expanded once, so this is linear in the table size.
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 1;
  queue[0] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

/** Builds every table once. */
export function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable('twist', N_TWIST, Array.from({ length: 18 }, (_, m) => m));
  T.flip = buildMoveTable('flip', N_FLIP, Array.from({ length: 18 }, (_, m) => m));
  T.frtobr = buildMoveTable('frtobr', N_FRTOBR, Array.from({ length: 18 }, (_, m) => m));
  T.corner6 = buildMoveTable('corner6', N_CORNER6, Array.from({ length: 18 }, (_, m) => m));
  T.edge6 = buildMoveTable('edge6', N_EDGE6, MOVES2);
  T.edge3a = buildMoveTable('edge3a', N_EDGE3, Array.from({ length: 18 }, (_, m) => m));
  T.edge3b = buildMoveTable('edge3b', N_EDGE3, Array.from({ length: 18 }, (_, m) => m));
  // The slice position after a move, from the slice position alone (the slice
  // order inside it does not matter): representative order 0.
  T.sliceMove = new Int16Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) {
    for (let m = 0; m < 18; m++) T.sliceMove[s * 18 + m] = (T.frtobr[s * 24 * 18 + m] / 24) | 0;
  }
  // The slice order after a phase-2 move, from the slice order alone (inside
  // G1 the slice position is 0, so the frtobr coordinate is the order).
  T.slicePermMove = new Int16Array(24 * 18);
  for (let s = 0; s < 24; s++) {
    for (let m = 0; m < 18; m++) T.slicePermMove[s * 18 + m] = T.frtobr[s * 18 + m] % 24;
  }
  // edge6 from edge3a + edge3b: the six U/D edges placed by the two halves.
  T.merge = new Int32Array(336 * 336);
  const ep = new Array(12);
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      const posA = combUnrank((x / 6) | 0, 3, 12);
      const cubA = permUnrank(x % 6, [0, 1, 2]);
      const posB = combUnrank((y / 6) | 0, 3, 12);
      const cubB = permUnrank(y % 6, [3, 4, 5]);
      for (let i = 0; i < 12; i++) ep[i] = -1;
      let clash = false;
      for (let i = 0; i < 3; i++) {
        if (ep[posA[i]] !== -1) clash = true;
        ep[posA[i]] = cubA[i];
      }
      for (let i = 0; i < 3; i++) {
        if (ep[posB[i]] !== -1) clash = true;
        ep[posB[i]] = cubB[i];
      }
      if (clash) {
        T.merge[x * 336 + y] = -1;
        continue;
      }
      const rest = [6, 7];
      for (let i = 0; i < 8; i++) if (ep[i] === -1) ep[i] = rest.shift();
      for (let i = 8; i < 12; i++) ep[i] = i;
      const pos = [];
      for (let i = 0; i < 8; i++) if (ep[i] <= 5) pos.push(i);
      const cubies = pos.map((p) => ep[p]);
      T.merge[x * 336 + y] = combRank(pos) * 720 + permRank(cubies, [0, 1, 2, 3, 4, 5]);
    }
  }
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + T.sliceMove[slice * 18 + m];
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + T.sliceMove[slice * 18 + m];
  });
  T.sliceCornerParity = pruningTable(24 * N_CORNER6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = ((i / 2 / 24) | 0);
    const flipParity = m % 3 === 1 ? 0 : 1; // half turns keep parity, quarters flip it
    return (T.corner6[c * 18 + m] * 24 + T.slicePermMove[slice * 18 + m]) * 2 + (parity ^ flipParity);
  });
  T.sliceEdgeParity = pruningTable(24 * N_EDGE6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = ((i / 2 / 24) | 0);
    const flipParity = m % 3 === 1 ? 0 : 1;
    return (T.edge6[c * 18 + m] * 24 + T.slicePermMove[slice * 18 + m]) * 2 + (parity ^ flipParity);
  });
  T.ready = true;
}

/**
 * The shortest solution of `cube` the search finds within `maxLength` moves
 * and `nodes` search nodes. With `first` it stops at its first solution;
 * otherwise it keeps searching for shorter ones until the node budget is
 * spent or the search space is exhausted. Returns {moves, nodes}; moves is
 * null when no solution fits maxLength.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const flip0 = coord.flip.get(cube);
  const twist0 = coord.twist.get(cube);
  const frtobr0 = coord.frtobr.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const corner6_0 = coord.corner6.get(cube);
  const edge3a0 = coord.edge3a.get(cube);
  const edge3b0 = coord.edge3b.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const dist2 = (edge6, corner6, slicePerm, parity) =>
    Math.max(
      T.sliceEdgeParity[(edge6 * 24 + slicePerm) * 2 + parity],
      T.sliceCornerParity[(corner6 * 24 + slicePerm) * 2 + parity],
    );

  function phase2(depth, togo, edge6, corner6, slicePerm, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(edge6, corner6, slicePerm, parity) === 0;
    if (dist2(edge6, corner6, slicePerm, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      const np = parity ^ (m % 3 === 1 ? 0 : 1);
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.edge6[edge6 * 18 + m],
          T.corner6[corner6 * 18 + m],
          T.slicePermMove[slicePerm * 18 + m],
          np,
          (m / 3) | 0,
        )
      )
        return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let corner6 = corner6_0;
    let frtobr = frtobr0;
    let parity = parity0;
    let edge3a = edge3a0;
    let edge3b = edge3b0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      corner6 = T.corner6[corner6 * 18 + m];
      frtobr = T.frtobr[frtobr * 18 + m];
      parity ^= m % 3 === 1 ? 0 : 1;
      edge3a = T.edge3a[edge3a * 18 + m];
      edge3b = T.edge3b[edge3b * 18 + m];
    }
    const edge6 = T.merge[edge3a * 336 + edge3b];
    const slicePerm = frtobr % 24;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(edge6, corner6, slicePerm, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, edge6, corner6, slicePerm, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        T.sliceMove[slice * 18 + m],
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
