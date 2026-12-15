import { HEROES, HERO_BY_ID, defaultRow, type Hero } from "./heroes";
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
  const put = (u: Unit, row: number, order: number[]) => {
    for (let r = row; r < ROWS + row; r++) {
      const rr = ((r % ROWS) + ROWS) % ROWS;
      for (const c of order) {
        const key = `${rr}:${c}`;
        if (!taken.has(key)) {
          taken.add(key);
          u.row = rr;
          u.col = c;
          return;
        }
      }
    }
  };

  // Carries take back corners first.
  carries.forEach((c, i) => put(c, 2, i === 0 ? [0, 6, 1, 5] : [6, 0, 5, 1]));
  const rest = fighters
    .filter((u) => !u.carry)
    .sort((a, b) => unitBase(b) - unitBase(a));
  for (const u of rest) {
    const h = HERO_BY_ID[u.heroId];
    if (h.traits.includes("Shadeweaver") && carries.length) {
      // Share a column with a carry so the wind reaches it.
      const free = carries.map((c) => c.col).find((c) => !taken.has(`1:${c}`));
      if (free !== undefined) {
        taken.add(`1:${free}`);
        u.row = 1;
        u.col = free;
        continue;
      }
    }
    if (u.row === 0) put(u, 0, COL_ORDER);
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
};

export type Suggestion = { lineup: Lineup; power: number };

function build(ids: string[], o: OptimizeOptions): Lineup {
  const units = autoPlace(ids, o.star);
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
  return l;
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
