import { simulate } from "./battle";
import type { FieldBoard } from "./meta";
import { COLS, ROWS, type Lineup, type Unit } from "./score";
import { autoArrange } from "./suggest";
import { defaultRow } from "./heroes";
import { HERO_BY_ID } from "./heroes";

// Finds better tile positions by simulating fights. Hill climbing: try a swap or a move,
// keep it if the board does better against a set of opponents (both sides of the arena).

/** Fight result for one board against several opponents: wins count most, then survivors and HP. */
export function positionFitness(l: Lineup, opponents: Lineup[]): number {
  let f = 0;
  for (const o of opponents) {
    for (const [a, b, me] of [[l, o, 0], [o, l, 1]] as const) {
      const r = simulate(a, b);
      const mine = r.fighters.filter((x) => x.side === me);
      const theirs = r.fighters.filter((x) => x.side !== me);
      const hpLeft = mine.reduce((n, x) => n + Math.max(0, x.hp) / x.maxHp, 0) / Math.max(1, mine.length);
      const theirLeft = theirs.reduce((n, x) => n + Math.max(0, x.hp) / x.maxHp, 0) / Math.max(1, theirs.length);
      f += (r.winner === me ? 1 : r.winner === null ? 0.5 : 0) * 10 + hpLeft - theirLeft;
    }
  }
  return f;
}

// Small deterministic RNG so the same board gives the same answer.
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function syncMounts(units: Unit[]) {
  for (const m of units) {
    if (!m.mountOf) continue;
    const r = units.find((u) => u.uid === m.mountOf);
    if (r) { m.row = r.row; m.col = r.col; }
  }
}

/** One random neighbour: swap two fighters, or move one to an empty tile. Melee stays out of the back row. */
function neighbour(l: Lineup, rand: () => number): Lineup {
  const units = l.units.map((u) => ({ ...u }));
  const fighters = units.filter((u) => !u.mountOf);
  const occupied = new Set(fighters.map((u) => `${u.row}:${u.col}`));
  const a = fighters[Math.floor(rand() * fighters.length)];
  const melee = (u: Unit) => defaultRow(HERO_BY_ID[u.heroId]) === 0;
  if (rand() < 0.55 && fighters.length > 1) {
    const b = fighters[Math.floor(rand() * fighters.length)];
    if (b !== a && !(melee(a) && b.row === 2) && !(melee(b) && a.row === 2)) {
      const [r, c] = [a.row, a.col];
      a.row = b.row; a.col = b.col;
      b.row = r; b.col = c;
    }
  } else {
    const empty: [number, number][] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!occupied.has(`${r}:${c}`)) empty.push([r, c]);
    const options = empty.filter(([r]) => !(melee(a) && r === 2));
    if (options.length) {
      const [r, c] = options[Math.floor(rand() * options.length)];
      a.row = r; a.col = c;
    }
  }
  syncMounts(units);
  return { ...l, units };
}

export type PositionProgress = { step: number; steps: number; best: number; start: number };

/**
 * Improve positions against the given opponents. Async so the page stays responsive;
 * `onProgress` reports after each batch. Starts from the rule-based arrangement if it's better.
 */
export async function optimizePositions(
  l: Lineup,
  opponents: FieldBoard[],
  opts: { steps?: number; seed?: number; onProgress?: (p: PositionProgress) => void; yieldEvery?: number } = {},
): Promise<{ lineup: Lineup; before: number; after: number }> {
  const opps = opponents.map((o) => ({ ...o.lineup, level: l.level }));
  const steps = opts.steps ?? 80;
  const rand = rng(opts.seed ?? 7);
  const before = positionFitness(l, opps);
  let best = l;
  let bestF = before;
  const arranged = autoArrange(l);
  const af = positionFitness(arranged, opps);
  if (af > bestF) { best = arranged; bestF = af; }
  for (let i = 0; i < steps; i++) {
    const cand = neighbour(best, rand);
    const f = positionFitness(cand, opps);
    if (f > bestF) { best = cand; bestF = f; }
    if (opts.yieldEvery && i % opts.yieldEvery === 0) {
      opts.onProgress?.({ step: i + 1, steps, best: bestF, start: before });
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return { lineup: best, before, after: bestF };
}
