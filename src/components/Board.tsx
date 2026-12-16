"use client";

import { HERO_BY_ID } from "@/lib/heroes";
import { SYNERGY_BY_NAME } from "@/lib/synergies";
import { COLS, ROWS, inShadeWind, shadeReach, type Unit } from "@/lib/score";
import HeroToken from "./HeroToken";

export default function Board({
  units,
  selectedUid,
  targetTile,
  mechaUid,
  onTileClick,
  onDropHero,
  onDropUnit,
  compact = false,
  heat,
  summon,
}: {
  units: Unit[];
  selectedUid?: string | null;
  targetTile?: string | null;
  mechaUid?: string;
  onTileClick?: (row: number, col: number) => void;
  onDropHero?: (heroId: string, row: number, col: number) => void;
  onDropUnit?: (uid: string, row: number, col: number) => void;
  compact?: boolean;
  /** Optional layer: per-unit value 0..1 (tints the tile) and a short label. */
  heat?: { values: Record<string, { v: number; label: string }>; color: string };
  /** Echomancer's Chrono Wanderer: shown on its tile, not a board unit (no capacity slot). */
  summon?: Unit | null;
}) {
  const fighters = units.filter((u) => !u.mountOf);
  const mountOf = Object.fromEntries(units.filter((u) => u.mountOf).map((u) => [u.mountOf!, u]));
  const at = (r: number, c: number) => fighters.find((u) => u.row === r && u.col === c);
  // Tiles in a Shadeweaver's wind: its column, from its row forward.
  const reach = shadeReach(fighters);
  const windy = (r: number, c: number) => inShadeWind({ uid: "", heroId: "", star: 1, row: r, col: c }, reach);
  const size = compact ? 34 : 42;

  return (
    <div className="w-full">
      <p className="mb-1.5 text-center text-xs uppercase tracking-[0.2em] text-muted">Enemy side</p>
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
        role="grid"
        aria-label="Board, 3 rows by 7 columns, front row first"
      >
        {Array.from({ length: ROWS }).map((_, r) =>
          Array.from({ length: COLS }).map((_, c) => {
            const u = at(r, c);
            const h = u ? HERO_BY_ID[u.heroId] : null;
            const mount = u ? mountOf[u.uid] : undefined;
            const key = `${r}:${c}`;
            const selected = u && u.uid === selectedUid;
            const isTarget = !u && targetTile === key;
            const sm = !u && summon && summon.row === r && summon.col === c ? summon : null;
            return (
              <button
                key={key}
                role="gridcell"
                aria-label={
                  u ? `${h!.name}, row ${r + 1}, column ${c + 1}` : `Empty tile, row ${r + 1}, column ${c + 1}`
                }
                onClick={() => onTileClick?.(r, c)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const hero = e.dataTransfer.getData("hero");
                  const uid = e.dataTransfer.getData("unit");
                  if (hero) onDropHero?.(hero, r, c);
                  else if (uid) onDropUnit?.(uid, r, c);
                }}
                draggable={!!u}
                onDragStart={(e) => u && e.dataTransfer.setData("unit", u.uid)}
                title={u && h ? `${h.name}: ${h.traits.join(" · ")}${u.crystal ? ` · ◆ +1 ${u.crystal} (crystal)` : ""}` : undefined}
                style={u && heat?.values[u.uid] ? { background: `color-mix(in srgb, ${heat.color} ${Math.round(12 + heat.values[u.uid].v * 60)}%, var(--color-panel-2))` } : undefined}
                className={`group relative flex aspect-[0.86] flex-col items-center justify-center gap-1 rounded-lg border text-center transition-colors ${
                  selected
                    ? "border-gold bg-gold/10"
                    : isTarget
                      ? "border-dashed border-gold"
                      : u
                        ? "border-line bg-panel-2 hover:border-muted"
                        : "border-line/60 bg-panel hover:border-line"
                } ${windy(r, c) ? "shadow-[inset_0_0_0_1px_rgba(99,102,241,0.55)]" : ""}`}
              >
                {windy(r, c) && r === 0 && (
                  <span className="pointer-events-none absolute -top-1 left-1/2 h-1 w-6 -translate-x-1/2 rounded bg-indigo-400/70" aria-hidden="true" />
                )}
                {sm && (
                  <span className="pointer-events-none flex flex-col items-center opacity-70" title="Chrono Wanderer (Echomancer summon): random each match, joins at 100 Echo Energy, no capacity slot">
                    <HeroToken hero={HERO_BY_ID[sm.heroId]} size={size - 6} star={sm.star} />
                    <span className="mt-1 text-[10px] font-semibold text-muted">summon</span>
                  </span>
                )}
                {u && h && (
                  <>
                    <span className="relative">
                      <HeroToken hero={h} size={size} star={u.star} />
                      {u.crystal && SYNERGY_BY_NAME[u.crystal] && (
                        // Blessed hero: the crystal's synergy, clipped onto the icon.
                        <span
                          className="absolute -right-3 -top-2 max-w-[72px] truncate rounded-full px-1.5 py-px text-[9px] font-bold leading-tight shadow ring-1 ring-black/40"
                          style={{ background: SYNERGY_BY_NAME[u.crystal].color, color: "#0c0e13" }}
                          title={`Magic Crystal: +1 ${u.crystal}`}
                        >
                          ◆ {u.crystal}
                        </span>
                      )}
                    </span>
                    <span className={`mt-1 w-full truncate px-0.5 font-semibold ${compact ? "text-[10px]" : "text-[11px]"}`}>
                      {h.name}
                    </span>
                    <span className="pointer-events-none absolute left-1 top-1 flex gap-0.5 text-[10px] leading-none">
                      {u.carry && <span title="Carry" className="text-gold">★</span>}
                      {u.lightstick && <span title="Lightstick (Fan)" className="text-pink-400">✦</span>}
                      {u.uid === mechaUid && <span title="Mech Platform" className="text-slate-300">⬢</span>}
                    </span>
                    {heat?.values[u.uid] && (
                      <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-black/50 px-1 text-[9px] font-semibold tabular-nums text-white">
                        {heat.values[u.uid].label}
                      </span>
                    )}
                    {/* Synergies appear on hover/focus only, to keep the board clean. */}
                    <span className="pointer-events-none absolute inset-x-1 bottom-1 hidden flex-wrap justify-center gap-0.5 group-hover:flex group-focus-visible:flex">
                      {[...h.traits, ...(u.crystal && !h.traits.includes(u.crystal) ? [u.crystal] : [])].map((t) => (
                        <span key={t} className="rounded px-1 text-[9px] font-semibold leading-tight" style={{ background: SYNERGY_BY_NAME[t]?.color ?? "#555", color: "#0c0e13" }}>
                          {t === u.crystal ? `◆ ${t}` : t}
                        </span>
                      ))}
                    </span>
                    {mount && (
                      <span className="absolute right-1 top-1 rounded bg-sky-500/20 px-1 text-[9px] font-semibold text-sky-200" title={`Riding ${HERO_BY_ID[mount.heroId].name}`}>
                        +{HERO_BY_ID[mount.heroId].name.split(" ")[0]}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          }),
        )}
      </div>
      <p className="mt-1.5 text-center text-xs uppercase tracking-[0.2em] text-muted">Your side · back row</p>
    </div>
  );
}
