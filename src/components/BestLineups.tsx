"use client";

import { useEffect, useMemo, useState } from "react";
import { fieldFor } from "@/lib/field";
import { HERO_BY_ID } from "@/lib/heroes";
import { analyze, archetype, boardName, tournament, type FieldBoard, type Ranked } from "@/lib/meta";
import { maxShopCost } from "@/lib/rules";
import { scoreLineup, type Lineup } from "@/lib/score";
import { SYNERGIES } from "@/lib/synergies";
import { GRADE_COLORS } from "./ScorePanel";
import LineupStrip from "./LineupStrip";

const MINE = "Your board";
const tick = () => new Promise((r) => setTimeout(r, 0));

export default function BestLineups({
  level,
  mine,
  onLoad,
  onBattle,
}: {
  level: number;
  mine: Lineup;
  onLoad: (l: Lineup) => void;
  onBattle: (opponent: FieldBoard) => void;
}) {
  const [aroundMine, setAroundMine] = useState(false);
  const [ranked, setRanked] = useState<Ranked[] | null>(null);
  const [progress, setProgress] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [onlySyn, setOnlySyn] = useState("");

  const myHeroes = useMemo(() => [...new Set(mine.units.filter((u) => !u.mountOf).map((u) => u.heroId))], [mine.units]);
  const myKey = myHeroes.join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRanked(null);
      let field: FieldBoard[];
      if (aroundMine && myHeroes.length) {
        field = [];
        const syns = SYNERGIES.filter((s) => s.name !== "Chrono Wanderer");
        for (let i = 0; i < syns.length; i++) {
          if (cancelled) return;
          setProgress(`Building boards around your heroes: ${i + 1}/${syns.length}`);
          await tick();
          const l = archetype(level, syns[i].name, { locked: myHeroes, maxCost: maxShopCost(level) });
          if (l && !field.some((f) => f.lineup.units.map((u) => u.heroId).sort().join() === l.units.map((u) => u.heroId).sort().join())) {
            field.push({ id: `mine-${syns[i].name}`, focus: syns[i].name, lineup: { ...l, level } });
          }
        }
      } else {
        field = fieldFor(level).map((f) => ({ ...f, lineup: { ...f.lineup, level } }));
      }
      if (mine.units.length >= 3 && mine.units.length <= level) field = [{ id: "mine", focus: MINE, lineup: { ...mine, title: mine.title || MINE } }, ...field];
      setProgress(`Simulating ${(field.length * (field.length - 1))} fights…`);
      await tick();
      if (cancelled) return;
      const r = tournament(field);
      if (!cancelled) {
        setRanked(r);
        setProgress("");
      }
    })();
    return () => {
      cancelled = true;
    };
    // myKey stands in for myHeroes; mine.units changes identity on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, aroundMine, myKey]);

  const shown = (ranked ?? []).filter(
    (r) => !onlySyn || r.lineup.units.some((u) => HERO_BY_ID[u.heroId].traits.includes(onlySyn)),
  );

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-panel p-4">
        <h1 className="font-display text-xl font-black">Best lineups at level {level}</h1>
        <p className="mt-1 text-sm text-muted">
          One strong board per synergy, built only from heroes the shop can roll at level {level} (up to{" "}
          {maxShopCost(level)} Gold), all at 2★. Every board fights every other board from both sides in the battle
          simulator; the ranking is the share of fights won.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={aroundMine}
              disabled={!myHeroes.length}
              onChange={(e) => setAroundMine(e.target.checked)}
            />
            Build around my {myHeroes.length} heroes
          </label>
          <label className="flex items-center gap-2">
            <span className="text-muted">Show boards with</span>
            <select value={onlySyn} onChange={(e) => setOnlySyn(e.target.value)} className="rounded-md border border-line bg-panel-2 px-2 py-1.5">
              <option value="">any synergy</option>
              {SYNERGIES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </label>
        </div>
      </section>

      {mine.units.length > level && (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Your board has {mine.units.length} heroes, more than level {level} allows, so it isn&apos;t ranked here. Remove{" "}
          {mine.units.length - level} or raise the level to compare it.
        </p>
      )}
      {!ranked ? (
        <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted" role="status">{progress || "Working…"}</p>
      ) : (
        <ol className="space-y-2">
          {shown.map((r) => {
            const rank = ranked.indexOf(r) + 1;
            const isMine = r.focus === MINE;
            const s = scoreLineup(r.lineup);
            const expanded = open === r.id;
            return (
              <li key={r.id} className={`rounded-2xl border bg-panel p-3 ${isMine ? "border-gold" : "border-line"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-8 text-center font-display text-2xl font-black text-muted">{rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold">
                      {isMine ? `${MINE}: ${boardName(r.lineup)}` : r.lineup.title || boardName(r.lineup)}
                    </p>
                    <p className="text-xs text-muted">
                      {isMine ? "" : r.focus === "Highest power" ? "Highest power score · " : `Built around ${r.focus} · `}
                      {r.record.wins}W {r.record.draws ? `${r.record.draws}D ` : ""}{r.record.losses}L · power {s.power}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-black tabular-nums">{Math.round(r.winRate * 100)}%</p>
                    <p className="text-[11px] text-muted">fights won</p>
                  </div>
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-lg font-display text-lg font-black"
                    style={{ background: GRADE_COLORS[s.grade], color: "#0c0e13" }}
                    title={`Grade ${s.grade}`}
                  >
                    {s.grade}
                  </span>
                </div>
                <div className="mt-2 pl-11">
                  <LineupStrip lineup={r.lineup} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!isMine && (
                      <button onClick={() => onLoad(r.lineup)} className="rounded-md bg-gold px-3 py-1.5 text-xs font-bold text-gold-ink">
                        Load into builder
                      </button>
                    )}
                    {!isMine && (
                      <button onClick={() => onBattle(r)} className="rounded-md bg-violet px-3 py-1.5 text-xs font-semibold text-white">
                        Battle vs my board
                      </button>
                    )}
                    <button
                      onClick={() => setOpen(expanded ? null : r.id)}
                      aria-expanded={expanded}
                      className="rounded-md bg-panel-2 px-3 py-1.5 text-xs font-semibold"
                    >
                      {expanded ? "Hide details" : "Strengths & weaknesses"}
                    </button>
                  </div>
                  {expanded && <Details board={r} field={ranked} />}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function Details({ board, field }: { board: Ranked; field: Ranked[] }) {
  const a = useMemo(() => analyze(board.lineup, field.filter((f) => f.id !== board.id)), [board, field]);
  return (
    <div className="mt-3 grid gap-3 rounded-xl bg-panel-2 p-3 text-xs sm:grid-cols-2">
      <div>
        <h3 className="mb-1 font-semibold text-emerald-200">Strengths</h3>
        <ul className="space-y-1">
          {a.strengths.length ? a.strengths.map((s) => <li key={s}>▲ {s}</li>) : <li className="text-muted">Nothing stands out.</li>}
        </ul>
        {board.beats.length > 0 && <p className="mt-2 text-muted"><b className="text-text">Beats:</b> {board.beats.join(", ")}</p>}
      </div>
      <div>
        <h3 className="mb-1 font-semibold text-amber-200">Weaknesses</h3>
        <ul className="space-y-1">
          {a.weaknesses.length ? a.weaknesses.map((s) => <li key={s}>▼ {s}</li>) : <li className="text-muted">No clear weak spot in the field.</li>}
        </ul>
        {board.losesTo.length > 0 && <p className="mt-2 text-muted"><b className="text-text">Loses to:</b> {board.losesTo.join(", ")}</p>}
      </div>
    </div>
  );
}
