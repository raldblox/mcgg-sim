"use client";

import { useState } from "react";
import { HERO_BY_ID } from "@/lib/heroes";
import { optimize, type Suggestion } from "@/lib/optimize";
import { maxShopCost } from "@/lib/rules";
import { scoreLineup, type Lineup } from "@/lib/score";
import { SYNERGY_BY_NAME } from "@/lib/synergies";
import Modal from "./Modal";
import { GRADE_COLORS } from "./ScorePanel";

export default function OptimizerModal({
  lineup,
  onUse,
  onClose,
}: {
  lineup: Lineup;
  onUse: (l: Lineup) => void;
  onClose: () => void;
}) {
  const [level, setLevel] = useState(lineup.level);
  const [keep, setKeep] = useState(lineup.units.length > 0);
  const [star, setStar] = useState<1 | 2 | 3>(2);
  // Default to what the shop can actually roll at this level.
  const [maxCost, setMaxCost] = useState(maxShopCost(lineup.level));
  const [special, setSpecial] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Suggestion[] | null>(null);

  const locked = [...new Set(lineup.units.map((u) => u.heroId))];

  const run = () => {
    setBusy(true);
    setResults(null);
    setTimeout(() => {
      const r = optimize({
        level,
        locked: keep ? locked : [],
        banned: [],
        bonus: lineup.bonus,
        lightstickCounts: lineup.lightstickCounts,
        star,
        includeSpecial: special,
        maxCost,
      });
      setResults(r);
      setBusy(false);
    }, 30);
  };

  return (
    <Modal title="Find the strongest lineup" onClose={onClose} wide>
      <p className="mb-3 text-sm text-muted">
        Searches the hero pool for the board with the highest power at your level, using the same scoring as the
        builder. Your blessings ({Object.keys(lineup.bonus).length ? Object.entries(lineup.bonus).map(([k, v]) => `${k} +${v}`).join(", ") : "none"}) are included.
      </p>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Board size (level)</span>
          <select value={level} onChange={(e) => { setLevel(+e.target.value); setMaxCost(maxShopCost(+e.target.value)); }} className="rounded-md border border-line bg-panel-2 px-2 py-2">
            {Array.from({ length: 11 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Assume star level</span>
          <select value={star} onChange={(e) => setStar(+e.target.value as 1 | 2 | 3)} className="rounded-md border border-line bg-panel-2 px-2 py-2">
            <option value={1}>1★</option><option value={2}>2★</option><option value={3}>3★</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Highest cost allowed</span>
          <select value={maxCost} onChange={(e) => setMaxCost(+e.target.value)} className="rounded-md border border-line bg-panel-2 px-2 py-2">
            {[3, 4, 5, 7].map((c) => <option key={c} value={c}>{c} Gold</option>)}
          </select>
        </label>
        <div className="flex flex-col justify-end gap-1.5 text-xs">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} disabled={!locked.length} />
            Keep my current {locked.length} heroes
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={special} onChange={(e) => setSpecial(e.target.checked)} />
            Allow gift/summon heroes
          </label>
        </div>
      </div>
      <button
        onClick={run}
        disabled={busy}
        className="mt-4 w-full rounded-xl bg-gold py-3 font-display text-base font-bold text-gold-ink disabled:opacity-60"
      >
        {busy ? "Searching…" : "Search lineups"}
      </button>

      {results && (
        <ol className="mt-4 space-y-2">
          {results.map((r, i) => {
            const s = scoreLineup(r.lineup);
            return (
              <li key={i} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg font-display text-xl font-black" style={{ background: GRADE_COLORS[s.grade], color: "#0c0e13" }}>
                    {s.grade}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">#{i + 1} · Power {s.power}</p>
                    <p className="truncate text-xs text-muted">
                      {r.lineup.units.map((u) => HERO_BY_ID[u.heroId].name).join(", ")}
                    </p>
                  </div>
                  <button onClick={() => onUse({ ...r.lineup, title: lineup.title })} className="rounded-lg bg-violet px-3 py-2 text-sm font-semibold text-white">
                    Use
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {s.active.filter((a) => a.tier).map((a) => (
                    <span key={a.name} className="rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: SYNERGY_BY_NAME[a.name].color, color: "#0c0e13" }}>
                      {a.name} {a.count}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
