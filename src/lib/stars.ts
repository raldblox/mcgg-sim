import { HERO_BY_ID, type Hero } from "./heroes";
import { POOL_COPIES } from "./rules";
import { scoreLineup, type Lineup } from "./score";

// Boards are built and judged at 2★. A 3★ needs 9 copies of a hero from a shared pool
// (25/21/18/14/9 copies for 1–5 Gold), so cheap heroes are realistic 3★ targets and
// 5-Gold ones almost never are. Contenders = biggest power gain × how reachable it is.

export const THREE_STAR_REACH: Record<number, { weight: number; label: string }> = {
  1: { weight: 1, label: "realistic" },
  2: { weight: 0.9, label: "realistic" },
  3: { weight: 0.65, label: "possible" },
  4: { weight: 0.3, label: "hard" },
  5: { weight: 0.08, label: "very hard" },
  7: { weight: 0, label: "gift only" },
};

export type Contender = {
  uid: string;
  hero: Hero;
  gain: number; // power gained by this hero going 2★ → 3★
  value: number; // gain × reachability, for ranking
  reach: string;
  copies: number; // copies of this hero in the shared pool
};

export function threeStarContenders(l: Lineup, limit = 3): Contender[] {
  const base = scoreLineup(l).power;
  const out: Contender[] = [];
  for (const u of l.units) {
    if (u.mountOf || u.star !== 2) continue;
    const h = HERO_BY_ID[u.heroId];
    if (h.special) continue;
    const up = { ...l, units: l.units.map((x) => (x.uid === u.uid ? { ...x, star: 3 as const } : x)) };
    const gain = scoreLineup(up).power - base;
    const r = THREE_STAR_REACH[h.cost] ?? THREE_STAR_REACH[5];
    if (gain > 0 && r.weight > 0) {
      out.push({ uid: u.uid, hero: h, gain, value: gain * r.weight, reach: r.label, copies: POOL_COPIES[h.cost] ?? 0 });
    }
  }
  return out.sort((a, b) => b.value - a.value).slice(0, limit);
}
