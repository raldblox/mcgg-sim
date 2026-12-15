"use client";

import { COMMANDERS, COMMANDER_BY_ID, commanderFit, commanderSummary } from "@/lib/commanders";
import type { Lineup } from "@/lib/score";

const FIT_STYLE = {
  good: { label: "Good fit", cls: "bg-emerald-500/15 text-emerald-200" },
  ok: { label: "Okay fit", cls: "bg-sky-500/15 text-sky-200" },
  weak: { label: "Weak fit", cls: "bg-amber-500/15 text-amber-200" },
} as const;

export default function CommanderPanel({
  lineup,
  onChange,
}: {
  lineup: Lineup;
  onChange: (c: Lineup["commander"]) => void;
}) {
  const sel = lineup.commander;
  const c = sel ? COMMANDER_BY_ID[sel.id] : undefined;
  const fit = commanderFit(lineup);

  return (
    <section className="rounded-2xl border border-line bg-panel p-3" aria-label="Commander">
      <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-muted">Commander</h2>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="sr-only" htmlFor="commander">Commander</label>
        <select
          id="commander"
          value={sel?.id ?? ""}
          onChange={(e) => onChange(e.target.value ? { id: e.target.value, level: 1 } : undefined)}
          className="rounded-md border border-line bg-panel-2 px-2 py-1.5"
        >
          <option value="">No commander</option>
          {COMMANDERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        {c && sel && (
          <>
            <label className="sr-only" htmlFor="commander-level">Commander skill level</label>
            <select
              id="commander-level"
              value={sel.level}
              onChange={(e) => onChange({ id: sel.id, level: +e.target.value })}
              className="rounded-md border border-line bg-panel-2 px-2 py-1.5"
            >
              {c.skills.map((s) => <option key={s.level} value={s.level}>Skill Lv{s.level}</option>)}
            </select>
            <span className="text-xs font-semibold text-gold">{commanderSummary(sel.id, sel.level)}</span>
          </>
        )}
      </div>

      {c && sel && (
        <div className="mt-2 space-y-2 text-xs">
          <ul className="space-y-0.5 text-muted">
            {c.skills.map((s) => (
              <li key={s.level} className={s.level <= sel.level ? "text-text" : "opacity-60"}>
                <b>Lv{s.level}</b> ({s.unlock}): {s.text}
              </li>
            ))}
          </ul>
          {fit && lineup.units.length > 0 && (
            <div className="rounded-lg bg-panel-2 p-2">
              <span className={`mr-2 rounded-full px-2 py-0.5 font-semibold ${FIT_STYLE[fit.verdict].cls}`}>
                {FIT_STYLE[fit.verdict].label}
              </span>
              <ul className="mt-1.5 space-y-0.5 text-muted">
                {fit.reasons.map((r) => <li key={r}>• {r}</li>)}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-muted">
            Commander effects aren&apos;t part of the power score; the fit is a rule of thumb from the board&apos;s shape.
          </p>
        </div>
      )}
    </section>
  );
}
