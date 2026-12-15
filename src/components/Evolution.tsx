"use client";

import type { Lineup } from "@/lib/score";
import type { ShrinkPlan, TransitionPlan } from "@/lib/transition";
import HeroToken from "./HeroToken";
import LineupStrip from "./LineupStrip";

const pct = (x: number) => `${Math.round(x * 100)}%`;

export type Evolution =
  | { dir: "up"; plan: TransitionPlan | null; applied?: string }
  | { dir: "down"; plan: ShrinkPlan | null; applied?: string };

/** Board evolution: capacity +1 (best new hero) or −1 (drop the least useful hero), with alternatives. */
export default function EvolutionPanel({
  evo,
  busy,
  canUndo,
  onApply,
  onUndo,
  onClose,
}: {
  evo: Evolution;
  busy?: string;
  canUndo: boolean;
  onApply: (l: Lineup, label: string) => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  const head = evo.plan ? `Capacity ${evo.plan.capacity}` : evo.dir === "up" ? "Capacity +1" : "Capacity −1";
  return (
    <section aria-label="Board evolution" className="rounded-2xl border border-gold/50 bg-panel p-3 text-xs">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wider text-gold">
          Evolution · {head}
        </h2>
        {canUndo && <button onClick={onUndo} className="rounded-md border border-line px-2 py-1 font-semibold">Undo step</button>}
        <button onClick={onClose} className="rounded-md px-2 py-1 text-muted hover:text-text" aria-label="Close">✕</button>
      </div>

      {!evo.plan ? (
        <p className="text-muted" role="status">{busy ?? "Working…"}</p>
      ) : evo.dir === "up" ? (
        <>
          <p className="mb-2 text-muted">
            {evo.applied ? <>Applied <b className="text-text">{evo.applied}</b>. </> : null}
            Your heroes stay; each option adds one hero on its best tile (nobody else moves) or adds one and swaps
            one. Win rates are simulated fights against varied strong capacity-{evo.plan.capacity} boards (with the slot
            empty: {pct(evo.plan.baseWin)}).
          </p>
          <ul className="space-y-1.5">
            {evo.plan.options.map((o, i) => {
              const label = o.kind === "add" ? `Add ${o.add.name}` : `Add ${o.add.name}, swap ${o.swapOut!.name} → ${o.swapIn!.name}`;
              const current = label === evo.applied;
              return (
                <li key={i} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${current ? "bg-gold/15 ring-1 ring-gold/60" : "bg-panel-2"}`}>
                  <HeroToken hero={o.add} size={28} />
                  {o.swapIn && <HeroToken hero={o.swapIn} size={22} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {label}
                      {o.kind === "add+swap" && <span className="ml-1 rounded bg-amber-500/20 px-1 text-[10px] text-amber-200">2 changes</span>}
                    </p>
                    <p className="truncate text-muted">
                      {o.unlocks.length ? `Turns on ${o.unlocks.join(", ")}` : "Raises stats"} · {o.add.cost}g heroes {o.odds}% of the shop
                    </p>
                  </div>
                  <span className="font-display text-lg font-black tabular-nums text-emerald-300">{pct(o.win)}</span>
                  {current ? (
                    <span className="px-2 font-semibold text-gold">on board</span>
                  ) : (
                    <button onClick={() => onApply(o.lineup, label)} className="rounded-md bg-gold px-2.5 py-1 font-bold text-gold-ink">Use</button>
                  )}
                </li>
              );
            })}
          </ul>
          {evo.plan.nearby.length > 0 && (
            <div className="mt-3">
              <h3 className="mb-1 font-semibold text-muted">Strong capacity-{evo.plan.capacity} boards a few heroes away</h3>
              <ul className="space-y-1.5">
                {evo.plan.nearby.map((n) => (
                  <li key={n.board.id} className="rounded-lg bg-panel-2 px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <p className="mr-auto font-semibold">{n.board.lineup.title}</p>
                      <span className="tabular-nums text-muted">{pct(n.board.winRate)} in the collection</span>
                      <button
                        onClick={() => onApply({ ...n.board.lineup, level: evo.plan!.capacity }, `Switch to ${n.board.lineup.title}`)}
                        className="rounded-md border border-line px-2 py-1 font-semibold"
                      >
                        Use
                      </button>
                    </div>
                    <p className="mt-0.5 text-muted">
                      {n.changes} change{n.changes === 1 ? "" : "s"}: + {n.adds.map((h) => h.name).join(", ") || "—"}
                      {n.removes.length ? ` · − ${n.removes.map((h) => h.name).join(", ")}` : ""}
                    </p>
                    <div className="mt-1"><LineupStrip lineup={n.board.lineup} size={22} /></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-2 text-[11px] text-muted">{evo.plan.fights.toLocaleString()} simulated fights.</p>
        </>
      ) : (
        <>
          <p className="mb-2 text-muted">
            {evo.applied ? <>Applied <b className="text-text">{evo.applied}</b>. </> : null}
            Each option drops one hero (nobody else moves). Win rates are simulated fights against varied strong
            capacity-{evo.plan.capacity} boards.
          </p>
          <ul className="space-y-1.5">
            {evo.plan.options.map((o, i) => {
              const label = `Drop ${o.removed.map((h) => h.name).join(", ")}`;
              const current = label === evo.applied;
              return (
                <li key={i} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${current ? "bg-gold/15 ring-1 ring-gold/60" : "bg-panel-2"}`}>
                  <HeroToken hero={o.remove} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{label}</p>
                    <p className="truncate text-muted">{o.loses.length ? `Loses ${o.loses.join(", ")}` : "Keeps every synergy tier"}</p>
                  </div>
                  <span className="font-display text-lg font-black tabular-nums">{pct(o.win)}</span>
                  {current ? (
                    <span className="px-2 font-semibold text-gold">on board</span>
                  ) : (
                    <button onClick={() => onApply(o.lineup, label)} className="rounded-md bg-gold px-2.5 py-1 font-bold text-gold-ink">Use</button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-muted">{evo.plan.fights.toLocaleString()} simulated fights.</p>
        </>
      )}
    </section>
  );
}
