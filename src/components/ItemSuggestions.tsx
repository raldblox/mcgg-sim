"use client";

import { useDeferredValue, useMemo } from "react";
import { HERO_BY_ID } from "@/lib/heroes";
import { autoItems, ITEM_BY_ID, itemCount } from "@/lib/items";
import { scoreLineup, type Lineup } from "@/lib/score";
import HeroToken from "./HeroToken";

/**
 * Which items to aim for on this board. Suggestions only: items are never put on the board
 * or used in Best lineups. Picked greedily: each next item goes where it adds the most power.
 */
export default function ItemSuggestions({ lineup }: { lineup: Lineup }) {
  const deferred = useDeferredValue(lineup);
  const n = itemCount(deferred.level);
  const plan = useMemo(() => {
    const fighters = deferred.units.filter((u) => !u.mountOf);
    if (fighters.length < 2 || n < 1) return null;
    const bare = { ...deferred, units: deferred.units.map((u) => ({ ...u, items: [] })) };
    const base = scoreLineup(bare).power;
    const equipped = autoItems(bare, n, (x) => scoreLineup(x).power);
    // Gain of each item in pick order, for the per-hero lines.
    const rows = equipped.units
      .filter((u) => (u.items?.length ?? 0) > 0)
      .map((u) => {
        const without = { ...equipped, units: equipped.units.map((x) => (x.uid === u.uid ? { ...x, items: [] } : x)) };
        return { u, gain: scoreLineup(equipped).power - scoreLineup(without).power };
      })
      .sort((a, b) => b.gain - a.gain);
    return { rows, total: scoreLineup(equipped).power - base };
  }, [deferred, n]);

  if (!plan || !plan.rows.length) return null;
  return (
    <section aria-label="Item suggestions" className="rounded-2xl border border-line bg-panel p-3">
      <div className="mb-2 flex items-baseline gap-2">
        <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wider text-muted">Item suggestions</h2>
        <span className="text-xs font-bold text-emerald-300">+{plan.total} power</span>
      </div>
      <ul className="space-y-2">
        {plan.rows.map(({ u, gain }) => {
          const h = HERO_BY_ID[u.heroId];
          return (
            <li key={u.uid} className="flex items-start gap-2 text-xs">
              <HeroToken hero={h} size={26} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {h.name} <span className="font-normal text-emerald-300">+{gain}</span>
                </p>
                <ul className="mt-0.5 flex flex-wrap gap-1">
                  {(u.items ?? []).map((id, i) => {
                    const it = ITEM_BY_ID[id];
                    return (
                      <li key={`${id}-${i}`} className="rounded bg-panel-2 px-1.5 py-0.5" title={`${it.section}${it.note ? ` · ${it.note}` : ""}`}>
                        {it.name}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted">
        Suggestions only, not put on the board: {n} items, about what a board has by capacity {deferred.level}. Each
        next item goes where it adds the most power; at most 3 per hero. Hover an item for what&apos;s modelled.
      </p>
    </section>
  );
}
