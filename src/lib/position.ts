import { simulate } from "./battle";
import type { FieldBoard } from "./meta";
import { COLS, ROWS, type Lineup, type Unit } from "./score";
import { autoArrange } from "./suggest";
import { HERO_BY_ID, heroRange } from "./heroes";
import { unitBase } from "./score";

// Finds better tile positions by simulating fights. Hill climbing: try a swap or a move,
// keep it if the board does better against a set of opponents (both sides of the arena).

/** Rows a hero may stand in: range 3+ never in front, melee never at the back. */
export function allowedRows(u: Unit): number[] {
  const range = heroRange(u.heroId) ?? (HERO_BY_ID[u.heroId].traits.includes("Mage") ? 4 : 1);
  if (range >= 3) return [1, 2];
  if (range <= 1) return [0, 1];
  return [0, 1, 2];
}

export const isLegal = (l: Lineup) => l.units.every((u) => u.mountOf || allowedRows(u).includes(u.row));

/** The board's core: carries if marked, otherwise its two strongest damage dealers. */
function coreUids(l: Lineup): Set<string> {
  const f = l.units.filter((u) => !u.mountOf);
  const marked = f.filter((u) => u.carry);
  const core = marked.length ? marked : [...f].sort((a, b) => unitBase(b) - unitBase(a)).slice(0, 2);
  return new Set(core.map((u) => u.uid));
}

/**
 * Fight result for one board against several opponents. Wins count most, then how long the core
 * (carries) stays alive, then HP left on both sides. Keeping carries alive is the point of positioning.
 */
export function positionFitness(l: Lineup, opponents: Lineup[]): number {
  const core = coreUids(l);
  let f = 0;
  for (const o of opponents) {
    for (const [a, b, me] of [[l, o, 0], [o, l, 1]] as const) {
      const r = simulate(a, b);
      const mine = r.fighters.filter((x) => x.side === me);
      const theirs = r.fighters.filter((x) => x.side !== me);
      const hpLeft = mine.reduce((n, x) => n + Math.max(0, x.hp) / x.maxHp, 0) / Math.max(1, mine.length);
      const theirLeft = theirs.reduce((n, x) => n + Math.max(0, x.hp) / x.maxHp, 0) / Math.max(1, theirs.length);
      const cores = mine.filter((x) => core.has(x.uid.slice(2)));
      const coreLife = cores.length
        ? cores.reduce((n, x) => n + (x.diedAt ?? r.time) / Math.max(1, r.time), 0) / cores.length
        : 1;
      f += (r.winner === me ? 1 : r.winner === null ? 0.5 : 0) * 10 + coreLife * 4 + hpLeft - theirLeft;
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
  if (rand() < 0.55 && fighters.length > 1) {
    const b = fighters[Math.floor(rand() * fighters.length)];
    if (b !== a && allowedRows(a).includes(b.row) && allowedRows(b).includes(a.row)) {
      const [r, c] = [a.row, a.col];
      a.row = b.row; a.col = b.col;
      b.row = r; b.col = c;
    }
  } else {
    const empty: [number, number][] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!occupied.has(`${r}:${c}`)) empty.push([r, c]);
    const options = empty.filter(([r]) => allowedRows(a).includes(r));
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
  // A board with heroes in rows they shouldn't be in (e.g. a mage in front) starts from the rule-based layout.
  const arranged = autoArrange(l);
  const af = positionFitness(arranged, opps);
  let best = isLegal(l) && before >= af ? l : arranged;
  let bestF = best === l ? before : af;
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
