import { HEROES, HERO_BY_ID, defaultRow, type Hero } from "./heroes";
import { fillCrystals } from "./crystal";
import { SYNERGY_BY_NAME } from "./synergies";
import {
  COLS, ROWS, countSynergies, scoreLineup, unitBase, unitTraits,
  type Lineup, type Unit,
} from "./score";

const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];
const BACK_ORDER = [3, 2, 4, 1, 5];

let uidSeq = 0;
export const newUid = () => `u${Date.now().toString(36)}${(uidSeq++).toString(36)}`;

/** Lay out heroes with simple rules: tanks front, carries in opposite back corners. */
export function autoPlace(heroIds: string[], star: Unit["star"] = 2): Unit[] {
  return arrange(heroIds.map((id) => ({ uid: newUid(), heroId: id, star, row: 0, col: 0 })));
}

/**
 * Re-place existing units (keeping stars, crystals, Lightstick and mount pairs).
 * `carryUids` forces the carries; otherwise the two strongest non-front fighters.
 */
export function arrange(input: Unit[], carryUids?: string[]): Unit[] {
  const units: Unit[] = input.map((u) => ({ ...u, carry: false, row: defaultRow(HERO_BY_ID[u.heroId]), col: 0 }));

  // Pair a Frostrider mount (front-liner) with a ranged Frostrider rider, unless pairs already exist.
  if (!units.some((u) => u.mountOf)) {
    const fr = units.filter((u) => HERO_BY_ID[u.heroId].traits.includes("Frostrider"));
    const mounts = fr.filter((u) => u.row === 0).sort((a, b) => unitBase(b) - unitBase(a));
    const riders = fr.filter((u) => u.row !== 0).sort((a, b) => unitBase(b) - unitBase(a));
    for (let i = 0; i < Math.min(mounts.length, riders.length); i++) mounts[i].mountOf = riders[i].uid;
  }
  for (const m of units.filter((u) => u.mountOf)) {
    const r = units.find((u) => u.uid === m.mountOf);
    if (r) r.row = 1;
    else m.mountOf = undefined;
  }

  const fighters = units.filter((u) => !u.mountOf);
  const carries = carryUids
    ? fighters.filter((u) => carryUids.includes(u.uid))
    : fighters
        .filter((u) => u.row !== 0)
        .sort((a, b) => unitBase(b) - unitBase(a))
        .slice(0, 2);
  carries.forEach((c) => (c.carry = true));

  const taken = new Set<string>();
  const place = (u: Unit, row: number, col: number) => {
    taken.add(`${row}:${col}`);
    u.row = row;
    u.col = col;
  };
  // Overflow goes toward the middle, never wraps a back-row hero to the front.
  const ROW_PREF: Record<number, number[]> = { 0: [0, 1, 2], 1: [1, 2, 0], 2: [2, 1, 0] };
  const put = (u: Unit, row: number, order: number[]) => {
    for (const rr of ROW_PREF[row] ?? [0, 1, 2]) {
      for (const c of order) {
        if (!taken.has(`${rr}:${c}`)) return place(u, rr, c);
      }
    }
  };
  const isShade = (u: Unit) => HERO_BY_ID[u.heroId].traits.includes("Shadeweaver") || u.crystal === "Shadeweaver";
  const ranged = (u: Unit) => defaultRow(HERO_BY_ID[u.heroId]) !== 0;
  const done = new Set<string>();

  // Lanes: carries stay in the back row of the corner columns (the safest tiles). Shadeweaver wind
  // boosts the whole column, so a Shadeweaver shares the carry's column in front of it: middle row
  // if ranged, front row if melee. A carry that is itself a Shadeweaver just takes the back tile.
  const laneCols = [0, 6, 1, 5];
  // Only melee Shadeweavers take the lane's front tile; ranged ones stay in the back row (formation rules).
  const spareShades = fighters.filter((u) => !u.carry && isShade(u) && !ranged(u))
    .sort((a, b) => unitBase(b) - unitBase(a));
  const lanes: number[] = [];
  carries.forEach((c, i) => {
    const col = laneCols[i];
    lanes.push(col);
    // Ranged carries take the back corner; melee carries (small boards) stay in front of their lane.
    if (ranged(c)) place(c, 2, col);
    else put(c, 0, [col, ...COL_ORDER]);
    done.add(c.uid);
    if (!isShade(c) && spareShades.length) {
      const sh = spareShades.shift()!;
      place(sh, 0, col);
      done.add(sh.uid);
    }
  });

  // Front-liners fill the lane columns first (they get the wind and shield the carry), then the centre.
  const frontOrder = [...lanes, ...COL_ORDER.filter((c) => !lanes.includes(c))];
  const rest = fighters
    .filter((u) => !done.has(u.uid))
    .sort((a, b) => unitBase(b) - unitBase(a));
  for (const u of rest) {
    if (u.row === 0) put(u, 0, frontOrder);
    else if (u.row === 1) put(u, 1, COL_ORDER);
    else put(u, 2, BACK_ORDER.concat([0, 6]));
  }
  for (const m of units.filter((u) => u.mountOf)) {
    const r = units.find((u) => u.uid === m.mountOf)!;
    m.row = r.row;
    m.col = r.col;
  }
  return units;
}

export type OptimizeOptions = {
  level: number;
  locked: string[]; // hero ids that must be in
  banned: string[];
  bonus: Record<string, number>;
  lightstickCounts: boolean;
  star: Unit["star"];
  includeSpecial: boolean; // Alpha, Chrono Wanderers
  maxCost: number;
  beam?: number;
  crystals?: number; // Magic Crystals to place (+1 synergy each); default 0 here, callers pass 1
  maxByCost?: Record<number, number>; // e.g. {4: 3, 5: 1}: realistic counts of expensive heroes (rarityCaps)
  /** Low roll: heroes up to this cost may be 3★ (rerolled)… */
  threeStarCost?: number;
  /** …and at most this many of them. */
  threeStarMax?: number;
};

/** Low roll: the cheap heroes whose 3★ adds the most get 3★, the rest stay at the board's star. */
export function applyThreeStars(units: Unit[], maxCost: number, max: number): Unit[] {
  const gain = (u: Unit) =>
    unitBase({ ...u, star: 3 }) - unitBase({ ...u, star: 2 });
  const pick = new Set(
    units
      .filter((u) => !u.summon && HERO_BY_ID[u.heroId].cost <= maxCost && !HERO_BY_ID[u.heroId].special)
      .sort((a, b) => gain(b) - gain(a))
      .slice(0, max)
      .map((u) => u.uid),
  );
  return units.map((u) => (pick.has(u.uid) ? { ...u, star: 3 as const } : u));
}

export type Suggestion = { lineup: Lineup; power: number };

function build(ids: string[], o: OptimizeOptions): Lineup {
  let units = autoPlace(ids, o.star);
  if (o.threeStarCost && o.threeStarMax) units = applyThreeStars(units, o.threeStarCost, o.threeStarMax);
  const l: Lineup = {
    title: "Suggested lineup",
    level: o.level,
    units,
    bonus: o.bonus,
    lightstickCounts: o.lightstickCounts,
  };
  // Give the Lightstick to the top carry when Starbelle is in play.
  const starbelles = units.filter((u) => unitTraits(u).includes("Starbelle")).length +
    (o.bonus["Starbelle"] ?? 0);
  if (starbelles >= 2) {
    const fan = units.find((u) => u.carry) ?? units[0];
    if (fan) fan.lightstick = true;
  }
  return o.crystals ? fillCrystals(l, o.crystals) : l;
}

/** Rewards progress toward the next tier, so the search doesn't miss slow-building synergies. */
function progress(l: Lineup): number {
  let p = 0;
  for (const a of countSynergies(l)) {
    const s = SYNERGY_BY_NAME[a.name];
    const next = a.next?.n;
    if (next && s.tiers.some((t) => t.mods.length || t.utility)) p += a.count / next;
  }
  return p;
}

export function optimize(o: OptimizeOptions): Suggestion[] {
  const W = o.beam ?? 24;
  const pool: Hero[] = HEROES.filter(
    (h) =>
      !o.banned.includes(h.id) &&
      h.cost <= o.maxCost &&
      (o.includeSpecial || !h.special),
  );
  const start = [...new Set(o.locked)].slice(0, o.level);
  let beam: string[][] = [start];
  const seen = new Set<string>();

  while (beam[0].length < o.level) {
    const next: { ids: string[]; rank: number }[] = [];
    for (const ids of beam) {
      for (const h of pool) {
        if (ids.includes(h.id)) continue;
        const cand = [...ids, h.id];
        if (o.maxByCost && h.cost in o.maxByCost &&
            cand.filter((id) => HERO_BY_ID[id].cost === h.cost).length > o.maxByCost[h.cost]) continue;
        const key = [...cand].sort().join(",");
        if (seen.has(key)) continue;
        seen.add(key);
        const l = build(cand, o);
        const s = scoreLineup(l);
        const remaining = o.level - cand.length;
        next.push({ ids: cand, rank: s.power + (remaining > 0 ? progress(l) * 12 : 0) });
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.rank - a.rank);
    beam = next.slice(0, W).map((n) => n.ids);
  }

  const out: Suggestion[] = beam.map((ids) => {
    const lineup = build(ids, o);
    return { lineup, power: scoreLineup(lineup).power };
  });
  out.sort((a, b) => b.power - a.power);
  return out.slice(0, 5);
}

export { COLS, ROWS };
