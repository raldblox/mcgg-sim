"use client";

import { useDeferredValue, useMemo } from "react";
import { fieldFor } from "@/lib/field";
import { analyze } from "@/lib/meta";
import { exposureNotes } from "@/lib/position";
import type { Lineup } from "@/lib/score";

/** Fights the current board against the field for its level and explains the result. */
export default function AnalysisPanel({ lineup, onOpenBattle }: { lineup: Lineup; onOpenBattle: () => void }) {
  const deferred = useDeferredValue(lineup);
  const a = useMemo(
    () => (deferred.units.length >= 3 ? analyze(deferred, fieldFor(deferred.level)) : null),
    [deferred],
  );
  const stale = deferred !== lineup;

  return (
    <section aria-label="Strengths and weaknesses" className="rounded-2xl border border-line bg-panel p-3">
      <div className="mb-2 flex items-baseline gap-2">
        <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wider text-muted">Strengths & weaknesses</h2>
        {a && lineup.units.length <= lineup.level && (
          <span className="font-display text-xl font-black tabular-nums" title="Share of simulated fights won against the field">
            {Math.round(a.winRate * 100)}%
          </span>
        )}
      </div>
      {lineup.units.length > lineup.level ? (
        <p className="text-xs text-amber-200">
          {lineup.units.length} heroes on a capacity-{lineup.level} board. Remove {lineup.units.length - lineup.level} (or raise
          the capacity) for a fair comparison with the field.
        </p>
      ) : !a ? (
        <p className="text-xs text-muted">Put at least 3 heroes on the board to simulate fights against the field.</p>
      ) : (
        <div className={`space-y-2 text-xs transition-opacity ${stale ? "opacity-50" : ""}`}>
          <p className="text-muted">
            Won {Math.round(a.winRate * 100)}% of {a.fights} simulated fights against the capacity-{Math.min(10, Math.max(3, lineup.level))} field.
          </p>
          {a.strengths.length > 0 && (
            <ul className="space-y-1">
              {a.strengths.map((s) => (
                <li key={s} className="flex gap-1.5 text-emerald-200"><span aria-hidden="true">▲</span>{s}</li>
              ))}
            </ul>
          )}
          {(a.weaknesses.length > 0 || exposureNotes(lineup).length > 0) && (
            <ul className="space-y-1">
              {[...exposureNotes(lineup), ...a.weaknesses].map((s) => (
                <li key={s} className="flex gap-1.5 text-amber-200"><span aria-hidden="true">▼</span>{s}</li>
              ))}
            </ul>
          )}
          {a.beats.length > 0 && (
            <p className="text-muted">
              <span className="font-semibold text-text">Beats:</span> {a.beats.join(", ")}
            </p>
          )}
          <button onClick={onOpenBattle} className="text-muted underline underline-offset-2 hover:text-text">
            Watch the fights in Battle
          </button>
        </div>
      )}
    </section>
  );
}
