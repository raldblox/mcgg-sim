"use client";

import { HERO_BY_ID } from "@/lib/heroes";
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
}: {
  units: Unit[];
  selectedUid?: string | null;
  targetTile?: string | null;
  mechaUid?: string;
  onTileClick?: (row: number, col: number) => void;
  onDropHero?: (heroId: string, row: number, col: number) => void;
  onDropUnit?: (uid: string, row: number, col: number) => void;
  compact?: boolean;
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
                className={`relative flex aspect-[0.86] flex-col items-center justify-center gap-1 rounded-lg border text-center transition-colors ${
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
                {u && h && (
                  <>
                    <HeroToken hero={h} size={size} star={u.star} />
                    <span className={`mt-1 w-full truncate px-0.5 font-semibold ${compact ? "text-[10px]" : "text-[11px]"}`}>
                      {h.name}
                    </span>
                    <span className="pointer-events-none absolute left-1 top-1 flex gap-0.5 text-[10px] leading-none">
                      {u.carry && <span title="Carry" className="text-gold">★</span>}
                      {u.lightstick && <span title="Lightstick (Fan)" className="text-pink-400">✦</span>}
                      {u.uid === mechaUid && <span title="Mech Platform" className="text-slate-300">⬢</span>}
                      {u.crystal && <span title={`Crystal: ${u.crystal}`} className="text-cyan-300">◆</span>}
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
