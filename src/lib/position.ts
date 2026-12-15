import { simulate } from "./battle";
import type { FieldBoard } from "./meta";
import { COLS, ROWS, type Lineup, type Unit } from "./score";
import { autoArrange } from "./suggest";
import { allowedRows, coreRanged, isLegal } from "./formation";
import { HERO_BY_ID } from "./heroes";
import { arrange } from "./optimize";

// Finds better tile positions by simulating fights. Hill climbing: try a swap or a move,
// keep it if the board does better against a set of opponents (both sides of the arena).

/** The board's core: ★ carries plus its three strongest ranged heroes (formation.ts). */
const coreUids = coreRanged;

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
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function syncMounts(units: Unit[]) {
  for (const m of units) {
    if (!m.mountOf) continue;
    const r = units.find((u) => u.uid === m.mountOf);
    if (r) { m.row = r.row; m.col = r.col; }
  }
}

/** One random neighbour: swap two fighters, or move one to an empty tile. Melee stays out of the back row. */
export function neighbour(l: Lineup, rand: () => number): Lineup {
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
  const next = { ...l, units };
  // Only formation-respecting boards are considered (see isLegal).
  return isLegal(next) ? next : l;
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
  let arranged = autoArrange(l);
  if (!isLegal(arranged)) arranged = { ...l, units: arrange(l.units, l.units.filter((u) => u.carry).map((u) => u.uid)) };
  const af = positionFitness(arranged, opps);
  let best = isLegal(l) && before >= af ? l : arranged;
  // An illegal start (should be rare) loses to the first legal layout the search finds.
  let bestF = !isLegal(best) ? -Infinity : best === l ? before : af;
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

export { allowedRows, isLegal };

/** Average seconds the core heroes stay alive against these opponents (both sides). */
export function coreLife(l: Lineup, opponents: Lineup[]): number {
  const core = coreRanged(l);
  let s = 0, n = 0;
  for (const o of opponents) {
    for (const [a, b, me] of [[l, o, 0], [o, l, 1]] as const) {
      const r = simulate(a, b);
      for (const f of r.fighters) if (f.side === me && core.has(f.uid.slice(2))) { s += f.diedAt ?? r.time; n++; }
    }
  }
  return n ? s / n : 0;
}

/** Plain-language reasons a board's carries are exposed, whatever the layout. */
export function exposureNotes(l: Lineup): string[] {
  const f = l.units.filter((u) => !u.mountOf);
  const front = f.filter((u) => u.row === 0);
  const notes: string[] = [];
  const cols = new Set(front.map((u) => u.col));
  if (front.length < 4) notes.push(`Only ${front.length} front-liner${front.length === 1 ? "" : "s"}: they cover ${cols.size} of 7 columns.`);
  const core = coreRanged(l);
  const bare = f.filter((u) => core.has(u.uid) && !f.some((x) => x.row < u.row && Math.abs(x.col - u.col) <= 1));
  if (bare.length) notes.push(`${bare.map((u) => HERO_BY_ID[u.heroId].name).join(", ")} ha${bare.length === 1 ? "s" : "ve"} no one in front within one column.`);
  return notes;
}
