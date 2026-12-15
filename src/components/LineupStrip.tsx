import { HERO_BY_ID } from "@/lib/heroes";
import type { Lineup } from "@/lib/score";
import HeroToken from "./HeroToken";

/** A compact row of hero icons, carries first. */
export default function LineupStrip({ lineup, size = 28 }: { lineup: Lineup; size?: number }) {
  const units = [...lineup.units.filter((u) => !u.mountOf)].sort(
    (a, b) => Number(!!b.carry) - Number(!!a.carry) || HERO_BY_ID[b.heroId].cost - HERO_BY_ID[a.heroId].cost,
  );
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Heroes">
      {units.map((u) => (
        <li key={u.uid} title={`${HERO_BY_ID[u.heroId].name}${u.carry ? " (carry)" : ""}`} className="relative">
          <HeroToken hero={HERO_BY_ID[u.heroId]} size={size} />
          {u.carry && <span className="absolute -right-1 -top-1 text-[10px] text-gold">★</span>}
        </li>
      ))}
    </ul>
  );
}
