"use client";

import { useEffect, useMemo, useState } from "react";
import type { BattleResult } from "@/lib/battle";
import { HERO_BY_ID } from "@/lib/heroes";

const T = 100; // svg units per tile
const W = 7 * T;
const H = 6 * T;

/** Replays a recorded fight on the 7×6 arena: your side at the bottom, theirs at the top. */
export default function Arena({ result, mySide }: { result: BattleResult; mySide: 0 | 1 }) {
  const frames = result.frames ?? [];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);

  useEffect(() => {
    setI(0);
    setPlaying(true);
  }, [result]);

  useEffect(() => {
    if (!playing || !frames.length) return;
    const id = setInterval(() => {
      setI((n) => {
        if (n >= frames.length - 1) {
          setPlaying(false);
          return n;
        }
        return n + 1;
      });
    }, 200 / speed);
    return () => clearInterval(id);
  }, [playing, speed, frames.length]);

  const info = useMemo(() => new Map(result.fighters.map((f) => [f.uid, f])), [result]);
  if (!frames.length) return null;
  const fr = frames[Math.min(i, frames.length - 1)];
  // Flip vertically when you were side 1, so your board is always at the bottom.
  const Y = (y: number) => (mySide === 0 ? y : 5 - y);
  const X = (x: number) => (mySide === 0 ? x : 6 - x);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl bg-[#10131a]" role="img" aria-label={`Fight replay at ${fr.t} seconds`}>
        <defs>
          <clipPath id="arena-clip"><circle cx="0" cy="0" r="34" /></clipPath>
        </defs>
        {Array.from({ length: 6 }).map((_, r) =>
          Array.from({ length: 7 }).map((_, c) => (
            <rect
              key={`${r}${c}`} x={c * T + 3} y={r * T + 3} width={T - 6} height={T - 6} rx="12"
              fill={r < 3 ? "#1a1416" : "#131a1f"} stroke="#232a36"
            />
          )),
        )}
        <line x1="0" x2={W} y1={3 * T} y2={3 * T} stroke="#3a4252" strokeDasharray="8 8" />
        {fr.u.map((u) => {
          const f = info.get(u.uid);
          if (!f) return null;
          const h = HERO_BY_ID[f.heroId];
          const mine = f.side === mySide;
          const cx = X(u.x) * T + T / 2;
          const cy = Y(u.y) * T + T / 2;
          return (
            <g key={u.uid} transform={`translate(${cx} ${cy})`} opacity={u.alive ? 1 : 0.18}>
              <circle r="38" fill={u.cast ? "#8b7cff" : "#0c0e13"} stroke={mine ? "#38bdf8" : "#f87171"} strokeWidth="4" />
              <image href={`/heroes/${f.heroId}.png`} x="-34" y="-34" width="68" height="68" clipPath="url(#arena-clip)" preserveAspectRatio="xMidYMid slice" />
              <title>{`${h.name}: ${Math.round(u.hp * 100)}% HP`}</title>
              <rect x="-38" y="-50" width="76" height="8" rx="3" fill="#2a3140" />
              <rect x="-38" y="-50" width={76 * u.hp} height="8" rx="3" fill={mine ? "#4ade80" : "#f87171"} />
              {u.sh > 0 && <rect x="-38" y="-50" width={Math.min(76, 76 * u.sh)} height="3" fill="#e5e7eb" />}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <button onClick={() => { if (!playing && i >= frames.length - 1) setI(0); setPlaying((p) => !p); }} className="rounded-md bg-panel-2 px-3 py-1.5 font-semibold">
          {playing ? "Pause" : "Play"}
        </button>
        <button onClick={() => { setI(0); setPlaying(true); }} className="rounded-md bg-panel-2 px-3 py-1.5">Restart</button>
        <label className="flex items-center gap-1 text-xs text-muted">
          Speed
          <select value={speed} onChange={(e) => setSpeed(+e.target.value)} className="rounded border border-line bg-panel-2 px-1 py-1">
            <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
          </select>
        </label>
        <input
          type="range" min={0} max={frames.length - 1} value={i}
          onChange={(e) => { setI(+e.target.value); setPlaying(false); }}
          className="min-w-0 flex-1" aria-label="Fight time"
        />
        <span className="w-14 text-right tabular-nums text-muted">{fr.t.toFixed(1)} s</span>
      </div>
      <p className="mt-1 text-[11px] text-muted">Blue ring = yours (bottom), red = theirs. Purple fill = casting. White line on the HP bar = shield.</p>
    </div>
  );
}
