import type { ActiveSynergy } from "@/lib/score";
import { SYNERGY_BY_NAME } from "@/lib/synergies";

/** Active and near-active synergies as compact chips, shown above the board. */
export default function SynergyStrip({ active }: { active: ActiveSynergy[] }) {
  if (!active.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-1" aria-label="Synergy counts">
      {active.map((a) => {
        const s = SYNERGY_BY_NAME[a.name];
        const on = !!a.tier;
        return (
          <li
            key={a.name}
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
            style={on ? { background: s.color, color: "#0c0e13" } : { border: `1px solid ${s.color}`, color: s.color }}
            title={`${a.name}: ${a.count}${a.bonus ? ` (incl. +${a.bonus} blessing)` : ""}${a.next ? ` · next tier at ${a.next.n}` : ""}`}
          >
            <span className="tabular-nums">{a.count}</span>
            {a.name}
            {a.next && <span className={on ? "opacity-60" : "opacity-80"}>/{a.next.n}</span>}
          </li>
        );
      })}
    </ul>
  );
}
