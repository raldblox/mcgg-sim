"use client";

import { useState } from "react";
import { FACTIONS, GALLERY, ROLES, SPECIAL_HEROES } from "@/lib/gallery";
import { HERO_BY_ID } from "@/lib/heroes";
import { shopOdds } from "@/lib/rules";
import type { ActiveSynergy } from "@/lib/score";
import { SYNERGY_BY_NAME } from "@/lib/synergies";
import HeroToken from "./HeroToken";

const SHORT: Record<string, string> = {
  Shadeweaver: "Shade", Echomancer: "Echo", "FAIRY TAIL": "Fairy Tail", Frostrider: "Frost",
  Starbelle: "Starbelle", Dragonslayer: "Dragon", Mistbender: "Mist", Dawnbringer: "Dawn",
  "Weapon Master": "Weapon M.", Phasewarper: "Phase", Scavenger: "Scav.",
};

/** The game's Gallery table (factions × roles) as a hero picker. */
export default function GalleryTable({
  level,
  usedIds,
  active,
  hints,
  onPick,
}: {
  level: number;
  usedIds: Set<string>;
  active: ActiveSynergy[];
  hints: Map<string, number>; // heroId -> power gain of the best move with that hero
  onPick: (heroId: string) => void;
}) {
  const byName = new Map(active.map((a) => [a.name, a]));
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const matches = (id: string) => {
    if (!needle) return true;
    const h = HERO_BY_ID[id];
    return h.name.toLowerCase().includes(needle) || h.traits.some((t) => t.toLowerCase().includes(needle));
  };

  const Header = ({ name, vertical }: { name: string; vertical?: boolean }) => {
    const a = byName.get(name);
    const s = SYNERGY_BY_NAME[name];
    const on = !!a?.tier;
    return (
      <div
        className={`flex items-center gap-1 ${vertical ? "justify-start" : "flex-col justify-end"} text-[10px] font-semibold leading-tight`}
        title={`${name}${a ? `: ${a.count}${a.next ? ` (next tier at ${a.next.n})` : ""}` : ""}`}
      >
        <span className={on ? "text-text" : "text-muted"}>{SHORT[name] ?? name}</span>
        {a && (
          <span
            className="rounded px-1 tabular-nums"
            style={on ? { background: s.color, color: "#0c0e13" } : { background: "var(--color-panel-2)" }}
          >
            {a.count}
          </span>
        )}
      </div>
    );
  };

  const Cell = ({ id }: { id: string }) => {
    const h = HERO_BY_ID[id];
    const used = usedIds.has(id);
    const gain = hints.get(id);
    const odds = h.special ? null : shopOdds(level, h.cost);
    const locked = odds === 0;
    return (
      <button
        draggable
        onDragStart={(e) => e.dataTransfer.setData("hero", id)}
        onClick={() => onPick(id)}
        className={`relative rounded-md p-0.5 transition ${used ? "ring-2 ring-gold" : "hover:bg-panel-2"} ${
          !matches(id) ? "opacity-15" : locked && !used ? "opacity-35" : ""
        }`}
        title={`${h.name} · ${h.cost} Gold · ${h.traits.join(", ")}${odds !== null ? ` · ${odds}% shop odds at capacity ${level}` : ""}${
          gain ? ` · +${gain} power` : ""
        }`}
        aria-label={`Add ${h.name}`}
      >
        <HeroToken hero={h} size={30} />
        {gain !== undefined && gain > 0 && !used && (
          <span className="absolute -right-1 -top-1 rounded bg-emerald-500 px-0.5 text-[9px] font-bold leading-tight text-black">
            +{gain}
          </span>
        )}
      </button>
    );
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-3" aria-label="Hero table">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-muted">Heroes</h2>
        <label className="sr-only" htmlFor="hero-search">Search heroes or synergies</label>
        <input
          id="hero-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search hero or synergy"
          className="w-48 rounded-md border border-line bg-panel-2 px-2 py-1 text-sm placeholder:text-muted"
        />
        <p className="text-[11px] text-muted">
          In-game Gallery layout. Green = power gained. Faded = not in the shop at capacity {level}.
        </p>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[620px] border-separate border-spacing-0.5">
          <thead>
            <tr>
              <th className="w-16" />
              {FACTIONS.map((f) => (
                <th key={f} scope="col" className="pb-1 align-bottom font-normal">
                  <Header name={f} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROLES.map((r) => (
              <tr key={r}>
                <th scope="row" className="pr-1 text-left font-normal">
                  <Header name={r} vertical />
                </th>
                {FACTIONS.map((f) => (
                  <td key={f} className="h-10 rounded-md bg-panel-2/40 text-center align-middle">
                    <div className="flex justify-center gap-0.5">
                      {GALLERY[r][f].map((h) => <Cell key={h.id} id={h.id} />)}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <span>Gift and summon only:</span>
        {SPECIAL_HEROES.map((h) => <Cell key={h.id} id={h.id} />)}
      </div>
    </section>
  );
}
