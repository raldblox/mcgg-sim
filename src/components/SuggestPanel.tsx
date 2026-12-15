"use client";

import type { Move } from "@/lib/suggest";
import HeroToken from "./HeroToken";

export default function SuggestPanel({
  stale = false,
  moves,
  full,
  level,
  canFill,
  onApply,
  onArrange,
  onBestPositions,
  positionBusy,
  onFill,
}: {
  stale?: boolean;
  moves: Move[];
  full: boolean;
  level: number;
  canFill: boolean;
  onApply: (m: Move) => void;
  onArrange: () => void;
  onBestPositions: () => void;
  positionBusy?: string;
  onFill: () => void;
}) {
  return (
    <section aria-label="Suggestions" className="rounded-2xl border border-line bg-panel p-3">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wider text-muted">
          {full ? "Best swaps" : "Best next hero"}
        </h2>
        <button onClick={onArrange} className="rounded-md bg-panel-2 px-2 py-1 text-xs font-semibold hover:text-gold">
          Auto-arrange
        </button>
        <button
          onClick={onBestPositions}
          disabled={!!positionBusy}
          title="Try other tile positions in simulated fights against the strongest boards and keep the best"
          className="rounded-md bg-panel-2 px-2 py-1 text-xs font-semibold hover:text-gold disabled:opacity-60"
        >
          {positionBusy ?? "Best positions"}
        </button>
        {canFill && (
          <button onClick={onFill} className="rounded-md bg-violet px-2 py-1 text-xs font-semibold text-white">
            Fill to {level}
          </button>
        )}
      </div>
      {moves.length === 0 ? (
        <p className="text-xs text-muted">
          {full ? "No single swap raises power. This board is a local best." : "Add a hero to get suggestions."}
        </p>
      ) : (
        <ul className={`space-y-1 transition-opacity ${stale ? "pointer-events-none opacity-40" : ""}`} aria-busy={stale}>
          {moves.map((m) => (
            <li key={`${m.kind}-${m.outUid ?? m.holderUid ?? ""}-${m.hero.id}`}>
              <button
                onClick={() => onApply(m)}
                className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-panel-2"
                title={m.kind === "crystal" ? `Give ${m.hero.name} a ${m.crystal} Magic Crystal` : m.kind === "swap" ? `Replace ${m.out?.name} with ${m.hero.name}` : `Add ${m.hero.name}`}
              >
                {m.out && <HeroToken hero={m.out} size={24} />}
                {m.out && <span className="text-xs text-muted" aria-hidden="true">→</span>}
                <HeroToken hero={m.hero} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {m.kind === "crystal" ? `◆ Crystal: ${m.hero.name} gets ${m.crystal}` : m.out ? `${m.out.name} → ${m.hero.name}` : m.hero.name}
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {m.unlocks.length ? `Turns on ${m.unlocks.join(", ")}` : "Raises stats and synergy counts"}
                    {m.odds ? ` · ${m.hero.cost}g heroes ${m.odds}% of shop` : m.hero.special ? " · gift/summon" : ""}
                  </span>
                </span>
                <span className="text-sm font-bold tabular-nums text-emerald-300">+{m.delta}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted">
        Ranked by power gained, assuming 2★. Only heroes the shop can roll at capacity {level}.
      </p>
    </section>
  );
}
