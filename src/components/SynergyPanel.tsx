"use client";

import { SYNERGY_BY_NAME } from "@/lib/synergies";
import type { ActiveSynergy } from "@/lib/score";

export default function SynergyPanel({ active }: { active: ActiveSynergy[] }) {
  return (
    <section aria-label="Synergies" className="rounded-2xl border border-line bg-panel p-3">
      <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-muted">Synergies</h2>
      {!active.length && <p className="text-sm text-muted">Add heroes to see synergies.</p>}
      <ul className="space-y-1.5">
        {active.map((a) => {
          const s = SYNERGY_BY_NAME[a.name];
          const on = !!a.tier;
          return (
            <li key={a.name}>
              <details className={`group rounded-lg ${on ? "bg-panel-2" : ""}`}>
                <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1.5">
                  <span
                    className="flex h-7 min-w-7 items-center justify-center rounded-md px-1 text-xs font-bold"
                    style={{
                      background: on ? s.color : "transparent",
                      color: on ? "#0c0e13" : s.color,
                      border: `1px solid ${s.color}`,
                    }}
                  >
                    {a.count}
                  </span>
                  <span className={`flex-1 text-sm font-semibold ${on ? "" : "text-muted"}`}>
                    {a.name}
                    {a.bonus > 0 && <span className="ml-1 text-xs font-normal text-cyan-300">+{a.bonus} blessed</span>}
                  </span>
                  <span className="flex gap-0.5 text-[11px] text-muted">
                    {s.tiers.map((t) => (
                      <span key={t.n} className={a.count >= t.n ? "font-bold text-text" : ""}>
                        {t.n}
                      </span>
                    )).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, <span key={`s${i}`}>/</span>, el] : [el]), [])}
                  </span>
                </summary>
                <div className="space-y-1 px-2 pb-2 text-xs text-muted">
                  <p>{s.summary}</p>
                  {s.tiers.map((t) => (
                    <p key={t.n} className={a.tier?.n === t.n ? "text-text" : ""}>
                      <b>{t.n}:</b> {t.text}
                      {t.approx && <span className="ml-1 text-amber-300/80">(scored as an estimate)</span>}
                    </p>
                  ))}
                  {!on && a.next && (
                    <p className="text-gold">Need {a.next.n - a.count} more for tier {a.next.n}.</p>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
