import { simulate } from "./battle";
import { rankedFor } from "./field";
import { coreRanged, isLegal } from "./formation";
import { HERO_BY_ID, heroRange } from "./heroes";
import { duel, type Ranked } from "./meta";
import { arrange } from "./optimize";
import { neighbour, positionFitness, rng, syncMounts } from "./position";
import { COLS, type Lineup, type Unit } from "./score";
import { autoArrange } from "./suggest";

// Best positions, done properly:
// 1. a diverse sparring set (strongest boards + boards that bring different threats),
// 2. several different starting formations, each improved by hill climbing,
// 3. the winner is checked against the whole collection and randomized-crit fights,
//    and applied only if it holds up. A report says what changed and against whom.

// Heroes whose skills threaten the back line or crowds (from the skill models).
const THREATS: Record<string, string[]> = {
  divers: ["helcurt", "karina"],
  leapers: ["thamuz", "terizla", "ling", "atlas", "sora"],
  bombard: ["pharsa", "lucy", "valir", "eudora"],
  sky: ["popol", "gray", "mathilda", "valentina"],
};

const tagsOf = (r: Ranked) => {
  const ids = new Set(r.lineup.units.map((u) => u.heroId));
  return [r.focus, ...Object.entries(THREATS).filter(([, hs]) => hs.some((h) => ids.has(h))).map(([t]) => t)];
};

/** The strongest boards plus boards chosen to cover different synergies and threats. */
export function sparringSet(level: number, n = 12): Ranked[] {
  const all = rankedFor(level);
  const picked: Ranked[] = all.slice(0, Math.min(5, all.length));
  const covered = new Set(picked.flatMap(tagsOf));
  for (const r of all) {
    if (picked.length >= n) break;
    if (picked.includes(r)) continue;
    if (tagsOf(r).some((t) => !covered.has(t))) {
      picked.push(r);
      tagsOf(r).forEach((t) => covered.add(t));
    }
  }
  for (const r of all) if (picked.length < n && !picked.includes(r)) picked.push(r);
  return picked;
}

const rangeOf = (u: Unit) => heroRange(u.heroId) ?? (HERO_BY_ID[u.heroId].traits.includes("Mage") ? 4 : 1);

/**
 * A legal layout built from column preferences: core ranged heroes take `coreCols` in the back row,
 * other ranged heroes fill the back row, melee fill the front row in `frontCols` order; overflow
 * goes to the middle row.
 */
function layout(l: Lineup, coreCols: number[], frontCols: number[], backCols: number[], rand?: () => number): Lineup {
  const units = l.units.map((u) => ({ ...u }));
  const f = units.filter((u) => !u.mountOf);
  const core = coreRanged(l);
  const taken = new Set<string>();
  const put = (u: Unit, rows: number[], cols: number[]) => {
    for (const r of rows) for (const c of cols) if (!taken.has(`${r}:${c}`)) { taken.add(`${r}:${c}`); u.row = r; u.col = c; return; }
  };
  const shuffle = (xs: number[]) => (rand ? [...xs].sort(() => rand() - 0.5) : xs);
  const all = [0, 1, 2, 3, 4, 5, 6];
  const ranged = f.filter((u) => rangeOf(u) >= 3);
  const melee = f.filter((u) => rangeOf(u) <= 1);
  const mid = f.filter((u) => rangeOf(u) === 2);
  const coreFirst = [...ranged].sort((a, b) => Number(core.has(b.uid)) - Number(core.has(a.uid)));
  coreFirst.forEach((u) => put(u, [2, 1], core.has(u.uid) ? [...coreCols, ...shuffle(backCols)] : shuffle(backCols)));
  melee.forEach((u) => put(u, [0, 1], shuffle(frontCols).concat(all)));
  mid.forEach((u) => put(u, [1, 0, 2], shuffle(all)));
  syncMounts(units);
  return { ...l, units };
}

/** Named starting formations to search from (only legal ones are kept). */
export function startFormations(l: Lineup): { name: string; lineup: Lineup }[] {
  const auto = autoArrange(l);
  const base = isLegal(auto) ? auto : { ...l, units: arrange(l.units, l.units.filter((u) => u.carry).map((u) => u.uid)) };
  const mirror = (x: Lineup): Lineup => {
    const units = x.units.map((u) => ({ ...u, col: COLS - 1 - u.col }));
    return { ...x, units };
  };
  const rand = rng(97);
  const out = [
    ...(isLegal(l) ? [{ name: "your layout", lineup: l }] : []),
    { name: "rule-based", lineup: base },
    { name: "mirrored", lineup: mirror(base) },
    { name: "carries in the centre", lineup: layout(l, [3, 2, 4], [3, 2, 4, 1, 5, 0, 6], [3, 2, 4, 1, 5, 0, 6]) },
    { name: "tanks stacked left", lineup: layout(l, [0, 1], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]) },
    { name: "tanks stacked right", lineup: layout(l, [6, 5], [6, 5, 4, 3, 2, 1, 0], [6, 5, 4, 3, 2, 1, 0]) },
    { name: "spread corners", lineup: layout(l, [0, 6], [0, 6, 1, 5, 3, 2, 4], [0, 6, 1, 5, 2, 4, 3]) },
    { name: "random A", lineup: layout(l, [], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6], rand) },
    { name: "random B", lineup: layout(l, [], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6], rand) },
  ];
  return out.filter((s) => isLegal(s.lineup));
}

export type Check = {
  collectionWin: number; // share of fights won vs the whole collection (both sides)
  randomWin: number; // share won with rolled crits vs the sparring set
  coreLife: number; // average seconds the core heroes stay alive vs the sparring set
  perOpponent: Map<string, number>; // duel points (0..2) per collection board
};

function check(l: Lineup, collection: Ranked[], sparring: Ranked[], seed: number): Check {
  let pts = 0;
  const per = new Map<string, number>();
  for (const r of collection) {
    const { score } = duel(l, { ...r.lineup, level: l.level });
    per.set(r.id, score);
    pts += score;
  }
  const core = coreRanged(l);
  let rw = 0, rn = 0, life = 0, ln = 0;
  sparring.forEach((o, i) => {
    const opp = { ...o.lineup, level: l.level };
    for (let k = 0; k < 4; k++) {
      const s = seed + i * 31 + k * 7;
      const [a, b, me] = k % 2 === 0 ? [l, opp, 0] : [opp, l, 1];
      const r = simulate(a, b, { seed: s });
      rn++;
      if (r.winner === me) rw++;
      else if (r.winner === null) rw += 0.5;
      for (const f of r.fighters) if (f.side === me && core.has(f.uid.slice(2))) { life += f.diedAt ?? r.time; ln++; }
    }
  });
  return {
    collectionWin: collection.length ? pts / (collection.length * 2) : 0,
    randomWin: rn ? rw / rn : 0,
    coreLife: ln ? life / ln : 0,
    perOpponent: per,
  };
}

export type RepositionReport = {
  applied: boolean;
  lineup: Lineup;
  start: string; // which starting formation won
  before: Omit<Check, "perOpponent">;
  after: Omit<Check, "perOpponent">;
  better: string[]; // collection boards it now does better against
  worse: string[];
  opponents: number;
  fights: number;
  reason: string;
};

/** Search positions from several formations against a diverse set, validate, and report. */
export async function reposition(
  l: Lineup,
  opts: { light?: boolean; onProgress?: (msg: string) => void; isCancelled?: () => boolean } = {},
): Promise<RepositionReport | null> {
  const light = !!opts.light;
  const sparring = sparringSet(l.level, light ? 8 : 12);
  const collection = rankedFor(l.level);
  const opps = sparring.map((o) => ({ ...o.lineup, level: l.level }));
  const starts = startFormations(l).slice(0, light ? 4 : 9);
  const steps = light ? 25 : 45;
  let fights = 0;
  const tick = () => new Promise((r) => setTimeout(r, 0));

  const results: { name: string; lineup: Lineup; f: number }[] = [];
  for (let si = 0; si < starts.length; si++) {
    const s = starts[si];
    const rand = rng(1000 + si * 17);
    let cur = s.lineup;
    let curF = positionFitness(cur, opps);
    fights += opps.length * 2;
    for (let i = 0; i < steps; i++) {
      const cand = neighbour(cur, rand);
      if (cand === cur) continue;
      const f = positionFitness(cand, opps);
      fights += opps.length * 2;
      if (f > curF) { cur = cand; curF = f; }
      if (i % 6 === 0) {
        if (opts.isCancelled?.()) return null;
        opts.onProgress?.(`Formation ${si + 1}/${starts.length} (${s.name}) · ${Math.round(((si * steps + i) / (starts.length * steps)) * 100)}%`);
        await tick();
      }
    }
    results.push({ name: s.name, lineup: cur, f: curF });
  }
  if (!results.length) return null;

  // Validate the three best candidates (and your layout) against the whole collection and
  // randomized-crit fights; judge them on both, with core survival as a tiebreak.
  const seed = 4242;
  const combined = (c: Check) => 0.6 * c.collectionWin + 0.4 * c.randomWin + 0.002 * c.coreLife;
  const b = check(l, collection, sparring, seed);
  fights += collection.length * 2 + sparring.length * 4;
  let best = results[0];
  let a = b;
  let bestScore = -Infinity;
  const top = [...results].sort((x, y) => y.f - x.f).slice(0, 3);
  for (let k = 0; k < top.length; k++) {
    opts.onProgress?.(`Checking candidate ${k + 1}/${top.length} against all ${collection.length} boards…`);
    await tick();
    if (opts.isCancelled?.()) return null;
    const c = check(top[k].lineup, collection, sparring, seed);
    fights += collection.length * 2 + sparring.length * 4;
    if (combined(c) > bestScore) { bestScore = combined(c); best = top[k]; a = c; }
  }

  const better: string[] = [], worse: string[] = [];
  for (const r of collection) {
    const d = (a.perOpponent.get(r.id) ?? 0) - (b.perOpponent.get(r.id) ?? 0);
    const name = r.lineup.title || r.focus;
    if (d > 0) better.push(name);
    else if (d < 0) worse.push(name);
  }
  // Apply only if it beats your layout on the combined check (or yours breaks the formation rules).
  const legalBefore = isLegal(l);
  const holds = combined(a) > combined(b) + 0.01;
  const applied = best.lineup !== l && (holds || !legalBefore);
  const strip = (c: Check): Omit<Check, "perOpponent"> => ({ collectionWin: c.collectionWin, randomWin: c.randomWin, coreLife: c.coreLife });
  return {
    applied,
    lineup: applied ? best.lineup : l,
    start: best.name,
    before: strip(b),
    after: strip(a),
    better: [...new Set(better)],
    worse: [...new Set(worse)],
    opponents: sparring.length,
    fights,
    reason: applied
      ? !legalBefore && !holds
        ? "Your layout broke the formation rules (e.g. a ranged carry out of the back row), so the best legal layout was applied."
        : "It scores better on the combined check: fights won against the whole collection and randomized-crit fights."
      : "No layout beat yours against the whole collection, so your board was left as it is.",
  };
}
