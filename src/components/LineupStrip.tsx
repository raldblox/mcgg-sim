import { HERO_BY_ID } from "@/lib/heroes";
import { summonUnit, type Lineup } from "@/lib/score";
import HeroToken from "./HeroToken";

/** A compact row of hero icons, carries first. Stars show when they aren't the usual 2★; the Chrono Wanderer summon last. */
export default function LineupStrip({ lineup, size = 28 }: { lineup: Lineup; size?: number }) {
  const units = [...lineup.units.filter((u) => !u.mountOf)].sort(
    (a, b) => Number(!!b.carry) - Number(!!a.carry) || b.star - a.star || HERO_BY_ID[b.heroId].cost - HERO_BY_ID[a.heroId].cost,
  );
  const summon = summonUnit(lineup);
  return (
    <ul className="flex flex-wrap items-center gap-1.5" aria-label="Heroes">
      {units.map((u) => (
        <li key={u.uid} title={`${HERO_BY_ID[u.heroId].name} ${u.star}★${u.carry ? " (carry)" : ""}`} className="relative">
          <HeroToken hero={HERO_BY_ID[u.heroId]} size={size} star={u.star !== 2 ? u.star : undefined} />
          {u.carry && <span className="absolute -right-1 -top-1 text-[10px] text-gold">★</span>}
        </li>
      ))}
      {summon && (
        <li
          title={`${HERO_BY_ID[summon.heroId].name} ${summon.star}★: Chrono Wanderer summoned by Echomancer (random each match; no capacity slot)`}
          className="ml-1 flex items-center gap-1 rounded-full border border-dashed border-line py-0.5 pl-0.5 pr-2 text-[10px] text-muted"
        >
          <HeroToken hero={HERO_BY_ID[summon.heroId]} size={size - 6} />
          summon
        </li>
      )}
    </ul>
  );
}
