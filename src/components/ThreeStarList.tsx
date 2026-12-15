"use client";

import { useMemo } from "react";
import type { Lineup } from "@/lib/score";
import { threeStarContenders } from "@/lib/stars";
import HeroToken from "./HeroToken";

const TONE: Record<string, string> = {
  realistic: "text-emerald-300",
  possible: "text-sky-300",
  hard: "text-amber-300",
  "very hard": "text-red-300",
};

/** Heroes most worth taking to 3★ on this board (boards themselves are judged at 2★). */
export default function ThreeStarList({ lineup, compact = false }: { lineup: Lineup; compact?: boolean }) {
  const list = useMemo(() => threeStarContenders(lineup), [lineup]);
  if (!list.length) return null;
  return (
    <div className={compact ? "" : "rounded-2xl border border-line bg-panel p-3"}>
      <h3 className={`${compact ? "mb-1 text-xs" : "mb-2 font-display text-sm uppercase tracking-wider"} font-bold text-muted`}>
        3★ contenders
      </h3>
      <ul className="space-y-1.5">
        {list.map((c) => (
          <li key={c.uid} className="flex items-center gap-2 text-xs">
            <HeroToken hero={c.hero} size={24} />
            <span className="min-w-0 flex-1 truncate">
              <b>{c.hero.name}</b> <span className="text-muted">· {c.hero.cost}g · {c.copies} copies in pool ·</span>{" "}
              <span className={TONE[c.reach]}>{c.reach}</span>
            </span>
            <span className="font-bold tabular-nums text-emerald-300">+{c.gain}</span>
          </li>
        ))}
      </ul>
      {!compact && (
        <p className="mt-2 text-[11px] text-muted">
          Lineups are built and scored at 2★. These are the upgrades worth chasing: power gain, weighted by how
          reachable 9 copies are for that cost.
        </p>
      )}
    </div>
  );
}
