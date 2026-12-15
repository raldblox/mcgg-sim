import { HERO_BY_ID } from "./heroes";
import { countSynergies, scoreLineup, unitBase, type Lineup, type Unit } from "./score";
import { SYNERGIES, SYNERGY_BY_NAME } from "./synergies";

// Magic Crystals (+1 to a synergy). The dependable one is the Choice Magic Crystal (start of stages
// II, III and IV): in-game, its first two options are the holder's OWN Faction and Role synergies
// (the third is random), and minor synergies (highest tier below 4) never appear. So automatic
// crystals only double one of the holder's own synergies — e.g. a 5th Starbelle with a Starbelle
// crystal makes Starbelle 6. Specific crystals (creep drops) can add a new synergy; those are only
// set by hand in the hero's settings.

export const DEFAULT_CRYSTALS = 1;

export const CRYSTAL_SYNERGIES = SYNERGIES.filter(
  (s) => s.name !== "Chrono Wanderer" && Math.max(...s.tiers.map((t) => t.n)) >= 4,
).map((s) => s.name);

export const crystalCount = (l: Lineup) => l.units.filter((u) => u.crystal).length;

/** Choice Magic Crystal for `synergy` on a hero that already has it (its own faction/role). */
export function withCrystal(l: Lineup, synergy: string): Lineup | null {
  if (!CRYSTAL_SYNERGIES.includes(synergy)) return null;
  const holder = l.units
    .filter((u) => !u.mountOf && !u.crystal && HERO_BY_ID[u.heroId].traits.includes(synergy) && !HERO_BY_ID[u.heroId].special)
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
