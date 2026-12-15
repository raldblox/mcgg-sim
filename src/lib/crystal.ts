import { HERO_BY_ID } from "./heroes";
import { countSynergies, scoreLineup, unitBase, unitTraits, type Lineup, type Unit } from "./score";
import { SYNERGIES, SYNERGY_BY_NAME } from "./synergies";

// Magic Crystals: a crystal on a hero adds one synergy to it (+1 to that synergy).
// Every lineup is assumed to have at least one (Choice Magic Crystals arrive at the start of
// stages II, III and IV). In-game, synergies whose highest tier is below 4 can't be offered.

export const DEFAULT_CRYSTALS = 1;

export const CRYSTAL_SYNERGIES = SYNERGIES.filter(
  (s) => s.name !== "Chrono Wanderer" && Math.max(...s.tiers.map((t) => t.n)) >= 4,
).map((s) => s.name);

export const crystalCount = (l: Lineup) => l.units.filter((u) => u.crystal).length;

/** Put a crystal for `synergy` on the weakest fighter that doesn't have it and has no crystal yet. */
export function withCrystal(l: Lineup, synergy: string): Lineup | null {
  const holder = l.units
    .filter((u) => !u.mountOf && !u.crystal && !unitTraits(u).includes(synergy) && !HERO_BY_ID[u.heroId].special)
    .sort((a, b) => unitBase(a) - unitBase(b))[0];
  if (!holder) return null;
  return { ...l, units: l.units.map((u) => (u.uid === holder.uid ? { ...u, crystal: synergy } : u)) };
}

/** Best single crystal for this board: the synergy whose +1 raises power most. */
export function bestCrystal(l: Lineup): { lineup: Lineup; synergy: string; holder: Unit; gain: number } | null {
  const base = scoreLineup(l).power;
  const counts = new Map(countSynergies(l).map((a) => [a.name, a.count]));
  let best: { lineup: Lineup; synergy: string; holder: Unit; gain: number } | null = null;
  for (const name of CRYSTAL_SYNERGIES) {
    const c = counts.get(name) ?? 0;
    // A +1 only matters when it reaches a tier.
    if (!SYNERGY_BY_NAME[name].tiers.some((t) => t.n === c + 1)) continue;
    const next = withCrystal(l, name);
    if (!next) continue;
    const gain = scoreLineup(next).power - base;
    if (!best || gain > best.gain) {
      const holder = next.units.find((u, i) => u.crystal !== l.units[i]?.crystal)!;
      best = { lineup: next, synergy: name, holder, gain };
    }
  }
  return best;
}

/** Add crystals greedily until the board has `n` (keeps crystals already placed). */
export function fillCrystals(l: Lineup, n: number = DEFAULT_CRYSTALS): Lineup {
  let cur = l;
  while (crystalCount(cur) < n) {
    const b = bestCrystal(cur);
    if (!b || b.gain <= 0) break;
    cur = b.lineup;
  }
  return cur;
}
