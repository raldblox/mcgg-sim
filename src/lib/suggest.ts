import { HEROES, HERO_BY_ID, defaultRow, type Hero } from "./heroes";
import { arrange, newUid, optimize } from "./optimize";
import { bestCrystal, crystalCount, DEFAULT_CRYSTALS, fillCrystals } from "./crystal";
import { isLegal } from "./formation";
import { maxShopCost, shopOdds } from "./rules";
import { countSynergies, scoreLineup, unitTraits, type Lineup, type Unit } from "./score";

export type Move = {
  kind: "add" | "swap" | "crystal";
  crystal?: string; // for kind "crystal": the synergy the crystal adds (hero = holder)
  holderUid?: string;
  hero: Hero;
  out?: Hero; // the hero replaced, for swaps
  outUid?: string;
  delta: number; // power change
  power: number;
  unlocks: string[]; // synergy tiers this move turns on or raises, e.g. "Mage 4"
  odds: number; // % chance per shop slot that a hero of this cost appears at this level
};

const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

/** Put a hero on the first free tile of its natural row, without moving anyone else. */
export function withHero(l: Lineup, heroId: string, star: Unit["star"] = 2): Lineup | null {
  const taken = new Set(l.units.filter((u) => !u.mountOf).map((u) => `${u.row}:${u.col}`));
  const row = defaultRow(HERO_BY_ID[heroId]);
  const rows = row === 0 ? [0, 1, 2] : row === 1 ? [1, 2, 0] : [2, 1, 0];
  for (const r of rows) {
    for (const c of COL_ORDER) {
      if (!taken.has(`${r}:${c}`)) {
        return { ...l, units: [...l.units, { uid: newUid(), heroId, star, row: r, col: c }] };
      }
    }
  }
  return null;
}

/** Replace one unit with another hero on the same tile (mount, crystal and carry stay). */
export function swapIn(l: Lineup, outUid: string, heroId: string, star: Unit["star"] = 2): Lineup {
  return {
    ...l,
    units: l.units.map((u) => (u.uid === outUid ? { ...u, heroId, star, mecha: false } : u)),
  };
}

/** Apply a suggested move exactly as it was scored. */
export function applyMove(l: Lineup, m: Move): Lineup {
  if (m.kind === "crystal" && m.holderUid && m.crystal) {
    return { ...l, units: l.units.map((u) => (u.uid === m.holderUid ? { ...u, crystal: m.crystal } : u)) };
  }
  if (m.kind === "swap" && m.outUid) return swapIn(l, m.outUid, m.hero.id);
  return withHero(l, m.hero.id) ?? l;
}

function unlocked(before: Lineup, after: Lineup): string[] {
  const b = new Map(countSynergies(before).map((a) => [a.name, a.tier?.n ?? 0]));
  return countSynergies(after)
    .filter((a) => a.tier && a.tier.n > (b.get(a.name) ?? 0))
    .map((a) => `${a.name} ${a.tier!.n}`);
}

/**
 * Rank single moves by power gained: add a hero while there's room, otherwise
 * swap one hero out. Heroes you can't get at this level (0% shop odds) are skipped.
 */
export function suggestMoves(l: Lineup, opts: { limit?: number; includeSpecial?: boolean } = {}): Move[] {
  const limit = opts.limit ?? 6;
  const base = scoreLineup(l).power;
  const used = new Set(l.units.map((u) => u.heroId));
  const star: Unit["star"] = 2;
  const pool = HEROES.filter(
    (h) => !used.has(h.id) && (opts.includeSpecial || !h.special) &&
      (h.special || shopOdds(l.level, h.cost) > 0),
  );
  const moves: Move[] = [];
  const odds = (h: Hero) => (h.special ? 0 : shopOdds(l.level, h.cost));

  if (l.units.length < l.level) {
    for (const h of pool) {
      const next = withHero(l, h.id, star);
      if (!next) continue;
      const p = scoreLineup(next).power;
      moves.push({ kind: "add", hero: h, delta: p - base, power: p, unlocks: unlocked(l, next), odds: odds(h) });
    }
  } else {
    const removable = l.units.filter((u) => !u.mountOf);
    for (const out of removable) {
      for (const h of pool) {
        const next = swapIn(l, out.uid, h.id, star);
        const p = scoreLineup(next).power;
        if (p <= base) continue;
        moves.push({
          kind: "swap", hero: h, out: HERO_BY_ID[out.heroId], outUid: out.uid,
          delta: p - base, power: p, unlocks: unlocked(l, next), odds: odds(h),
        });
      }
    }
  }
  // Every lineup gets a Magic Crystal: suggest the best one if the board has none yet.
  if (l.units.length && crystalCount(l) < DEFAULT_CRYSTALS) {
    const c = bestCrystal(l);
    if (c && c.gain > 0) {
      moves.push({
        kind: "crystal", crystal: c.synergy, holderUid: c.holder.uid, hero: HERO_BY_ID[c.holder.heroId],
        delta: c.gain, power: base + c.gain, unlocks: unlocked(l, c.lineup), odds: 0,
      });
    }
  }
  moves.sort((a, b) => b.delta - a.delta);
  // One entry per incoming hero (its best version).
  const seen = new Set<string>();
  return moves
    .filter((m) => m.kind === "crystal" || (seen.has(m.hero.id) ? false : (seen.add(m.hero.id), true)))
    .slice(0, limit);
}

/**
 * Rearrange the board for the most power: tries each pair of likely carries,
 * gives the Lightstick to a carry when Starbelle is active, and puts the
 * front-line Titan with the most HP-like value on the Mech Platform.
 */
export function autoArrange(l: Lineup): Lineup {
  const fighters = l.units.filter((u) => !u.mountOf);
  if (!fighters.length) return l;
  const candidates = fighters
    .filter((u) => defaultRow(HERO_BY_ID[u.heroId]) !== 0 || fighters.length <= 3)
    .slice()
    .sort((a, b) => HERO_BY_ID[b.heroId].cost * b.star - HERO_BY_ID[a.heroId].cost * a.star)
    .slice(0, 6);
  const sets: string[][] = [[]];
  for (let i = 0; i < candidates.length; i++) {
    sets.push([candidates[i].uid]);
    for (let j = i + 1; j < candidates.length; j++) sets.push([candidates[i].uid, candidates[j].uid]);
  }

  // Only formation-respecting layouts (ranged carries at the back, etc.); an illegal start never wins.
  let best: Lineup = l;
  let bestPower = isLegal(l) ? scoreLineup(l).power : -Infinity;
  for (const carries of sets) {
    const units = arrange(l.units, carries).map((u) => ({ ...u, lightstick: false, mecha: false }));
    const cand: Lineup = { ...l, units };
    const starbelle = countSynergies(cand).find((a) => a.name === "Starbelle");
    if (starbelle?.tier) {
      const fan = units.find((u) => u.carry && !u.mountOf) ?? units.find((u) => !u.mountOf);
      if (fan) fan.lightstick = true;
    }
    const titans = units.filter((u) => !u.mountOf && unitTraits(u).includes("Titan"));
    if (titans.length) {
      const tank = titans.filter((u) => u.row === 0).sort((a, b) => b.star - a.star)[0] ?? titans[0];
      tank.mecha = true;
    }
    const p = isLegal(cand) ? scoreLineup(cand).power : -Infinity;
    if (p > bestPower) {
      best = cand;
      bestPower = p;
    }
  }
  return best;
}

/** Fill the empty slots with the strongest heroes, keeping everyone already on the board. */
export function fillBoard(l: Lineup, opts: { maxCost?: number } = {}): Lineup | null {
  if (l.units.length >= l.level) return null;
  const maxCost = opts.maxCost ?? maxShopCost(l.level);
  const [top] = optimize({
    level: l.level,
    locked: l.units.map((u) => u.heroId),
    banned: [],
    bonus: l.bonus,
    lightstickCounts: l.lightstickCounts,
    star: 2,
    includeSpecial: false,
    maxCost,
    crystals: 0,
  });
  if (!top) return null;
  // Keep the player's own units (stars, crystals) and add only the new heroes.
  const have = new Set(l.units.map((u) => u.heroId));
  let next: Lineup = l;
  for (const u of top.lineup.units) {
    if (have.has(u.heroId) || u.mountOf) continue;
    const added = withHero(next, u.heroId, 2);
    if (added) next = added;
  }
  next = fillCrystals(next, DEFAULT_CRYSTALS);
  return autoArrange(next);
}
