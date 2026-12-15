import { simulate } from "./battle";
import type { FieldBoard } from "./meta";
import { inShadeWind, shadeReach, type Lineup } from "./score";

// Board layers: what each hero does in simulated fights against the strongest boards
// (both sides of the arena), so positions can be read at a glance.

export type LayerKind = "none" | "dealt" | "taken" | "survival" | "wind";

export const LAYERS: { id: LayerKind; label: string; color: string; hint: string }[] = [
  { id: "none", label: "No layer", color: "#000", hint: "" },
  { id: "dealt", label: "Damage dealt", color: "#ff7a59", hint: "Average damage each hero deals per fight" },
  { id: "taken", label: "Damage taken", color: "#f43f5e", hint: "Average damage each hero takes per fight: where the enemy hits" },
  { id: "survival", label: "Survival", color: "#4ade80", hint: "Share of the fight each hero stays alive" },
  { id: "wind", label: "Shadeweaver wind", color: "#818cf8", hint: "Heroes in a Shadeweaver column (ATK Speed)" },
];

export type LayerData = Record<Exclude<LayerKind, "none">, Record<string, { v: number; label: string }>>;

const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));

export function boardLayers(l: Lineup, opponents: FieldBoard[]): LayerData {
  const dealt: Record<string, number> = {}, taken: Record<string, number> = {}, alive: Record<string, number> = {};
  let fights = 0;
  for (const o of opponents) {
    const opp = { ...o.lineup, level: l.level };
    for (const [a, b, me] of [[l, opp, 0], [opp, l, 1]] as const) {
      const r = simulate(a, b);
      fights++;
      for (const f of r.fighters) {
        if (f.side !== me) continue;
        const uid = f.uid.slice(2);
        dealt[uid] = (dealt[uid] ?? 0) + f.dealt;
        taken[uid] = (taken[uid] ?? 0) + f.taken;
        alive[uid] = (alive[uid] ?? 0) + (f.diedAt ?? r.time) / Math.max(1, r.time);
      }
    }
  }
  const norm = (m: Record<string, number>, fmt: (x: number) => string) => {
    const max = Math.max(1e-9, ...Object.values(m).map((x) => x / fights));
    return Object.fromEntries(Object.entries(m).map(([u, x]) => [u, { v: x / fights / max, label: fmt(x / fights) }]));
  };
  const reach = shadeReach(l.units);
  const wind = Object.fromEntries(
    l.units.filter((u) => !u.mountOf && inShadeWind(u, reach)).map((u) => [u.uid, { v: 1, label: "wind" }]),
  );
  return {
    dealt: norm(dealt, k),
    taken: norm(taken, k),
    survival: Object.fromEntries(Object.entries(alive).map(([u, x]) => [u, { v: x / fights, label: `${Math.round((x / fights) * 100)}%` }])),
    wind,
  };
}
