"use client";

import { useMemo, useState } from "react";
import { HEROES } from "@/lib/heroes";
import { SYNERGIES } from "@/lib/synergies";
import HeroToken from "./HeroToken";

export default function HeroPool({
  onPick,
  onBench,
  usedIds,
}: {
  onPick: (heroId: string) => void;
  onBench?: () => void;
  usedIds: Set<string>;
}) {
  const [q, setQ] = useState("");
  const [cost, setCost] = useState<number | null>(null);
  const [trait, setTrait] = useState<string>("");

  const list = useMemo(
    () =>
      HEROES.filter(
        (h) =>
          (!q || h.name.toLowerCase().includes(q.toLowerCase()) ||
            h.traits.some((t) => t.toLowerCase().includes(q.toLowerCase()))) &&
          (cost === null || h.cost === cost) &&
          (!trait || h.traits.includes(trait)),
      ),
    [q, cost, trait],
  );

  return (
    <section
      aria-label="Hero pool"
      className="flex h-full min-h-0 flex-col rounded-2xl border border-line bg-panel"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const uid = e.dataTransfer.getData("unit");
        if (uid && onBench) onBench();
      }}
    >
      <div className="space-y-2 border-b border-line p-3">
        <label className="sr-only" htmlFor="hero-search">Search heroes or synergies</label>
        <input
          id="hero-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search heroes or synergies"
          className="w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm placeholder:text-muted"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by cost">
          {[null, 1, 2, 3, 4, 5, 7].map((c) => (
            <button
              key={String(c)}
              onClick={() => setCost(c)}
              aria-pressed={cost === c}
              className={`min-h-8 rounded-md px-2.5 text-xs font-semibold ${
                cost === c ? "bg-gold text-gold-ink" : "bg-panel-2 text-muted hover:text-text"
              }`}
            >
              {c === null ? "All" : `${c}g`}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="trait-filter">Filter by synergy</label>
        <select
          id="trait-filter"
          value={trait}
          onChange={(e) => setTrait(e.target.value)}
          className="w-full rounded-lg border border-line bg-panel-2 px-2 py-2 text-sm"
        >
          <option value="">All synergies</option>
          {SYNERGIES.map((s) => (
            <option key={s.name} value={s.name}>{s.name}</option>
          ))}
        </select>
      </div>
      <ul className="scroll-thin grid min-h-0 flex-1 grid-cols-1 content-start gap-1 overflow-y-auto p-2">
        {list.map((h) => (
          <li key={h.id}>
            <button
              draggable
              onDragStart={(e) => e.dataTransfer.setData("hero", h.id)}
              onClick={() => onPick(h.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-panel-2 ${
                usedIds.has(h.id) ? "opacity-60" : ""
              }`}
              title={`Add ${h.name}`}
            >
              <HeroToken hero={h} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {h.name}
                  {h.special ? (
                    <span className="ml-1.5 rounded bg-panel-2 px-1 text-[10px] font-medium text-muted">
                      {h.special === "gift" ? "gift" : "summon"}
                    </span>
                  ) : null}
                </span>
                <span className="block truncate text-xs text-muted">{h.traits.join(" · ")}</span>
              </span>
              <span className="text-xs font-semibold text-muted">{h.cost}g</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="p-4 text-sm text-muted">No heroes match.</li>}
      </ul>
    </section>
  );
}
