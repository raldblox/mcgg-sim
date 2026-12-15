"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fieldFor } from "@/lib/field";
import { HERO_BY_ID } from "@/lib/heroes";
import { analyze, boardName, buildFieldAsync, tournament, type FieldBoard, type Ranked } from "@/lib/meta";
import { optimizePositions } from "@/lib/position";
import { maxShopCost, rarityCaps } from "@/lib/rules";
import { scoreLineup, type Lineup } from "@/lib/score";
import { SYNERGIES } from "@/lib/synergies";
import { GRADE_COLORS } from "./ScorePanel";
import LineupStrip from "./LineupStrip";
import ThreeStarList from "./ThreeStarList";

const MINE = "Your board";
const tick = () => new Promise((r) => setTimeout(r, 0));

type Source = { kind: "preset" } | { kind: "live"; seed: number; aroundMine: boolean };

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
  const [source, setSource] = useState<Source>({ kind: "preset" });
  const [field, setField] = useState<FieldBoard[] | null>(null);
  const [ranked, setRanked] = useState<Ranked[] | null>(null);
  const [progress, setProgress] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [onlySyn, setOnlySyn] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const run = useRef(0);

  const myHeroes = useMemo(() => [...new Set(mine.units.filter((u) => !u.mountOf).map((u) => u.heroId))], [mine.units]);
  const myKey = myHeroes.join(",");
  const mineFits = mine.units.length >= 2 && mine.units.length <= level;

  // Build (or load) the collection whenever the capacity or source changes.
  useEffect(() => {
    const id = ++run.current;
    const cancelled = () => run.current !== id;
    (async () => {
      setRanked(null);
      setField(null);
      let boards: FieldBoard[] | null;
      if (source.kind === "preset") {
        boards = fieldFor(level).map((f) => ({ ...f, lineup: { ...f.lineup, level } }));
      } else {
        boards = await buildFieldAsync(
          level,
          { seed: source.seed || undefined, locked: source.aroundMine ? myHeroes : undefined },
          (d, t) => setProgress(`Building lineups: ${d}/${t}`),
          cancelled,
        );
      }
      if (!boards || cancelled()) return;
      setField(boards);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, source, source.kind === "live" && source.aroundMine ? myKey : ""]);

  // Rank the collection (plus your board) by simulated fights.
  useEffect(() => {
    if (!field) return;
    const id = ++run.current;
    (async () => {
      const all = mineFits ? [{ id: "mine", focus: MINE, lineup: { ...mine, level } }, ...field] : field;
      setProgress(`Simulating ${all.length * (all.length - 1)} fights…`);
      await tick();
      if (run.current !== id) return;
      const r = tournament(all);
      if (run.current === id) {
        setRanked(r);
        setProgress("");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, mineFits ? JSON.stringify(mine.units) : ""]);

  const optimizeBoard = async (r: Ranked) => {
    if (!field || !ranked) return;
    setBusyId(r.id);
    const opponents = ranked.filter((x) => x.id !== r.id).slice(0, 6);
    const res = await optimizePositions(r.lineup, opponents, {
      steps: 100, yieldEvery: 10,
      onProgress: (p) => setProgress(`Optimizing positions for ${r.lineup.title}: ${p.step}/${p.steps}`),
    });
    setBusyId(null);
    setProgress("");
    if (r.id === "mine") onLoad({ ...res.lineup, title: mine.title });
    else setField(field.map((f) => (f.id === r.id ? { ...f, lineup: res.lineup } : f)));
  };

  const shown = (ranked ?? []).filter(
    (r) => !onlySyn || r.lineup.units.some((u) => HERO_BY_ID[u.heroId].traits.includes(onlySyn) || u.crystal === onlySyn),
  );
  const caps = rarityCaps(level);

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-xl font-black">Best lineups at capacity {level}</h1>
            <p className="mt-1 text-sm text-muted">
              A collection of different boards: the best board around each synergy plus a variant, from heroes the
              shop offers at capacity {level} (up to {maxShopCost(level)} Gold, at most {caps[4]}× 4-Gold and{" "}
              {caps[5]}× 5-Gold), all at 2★ with one Magic Crystal (+1 synergy). Every board fights every other board
              from both sides; the ranking is the share of fights won.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSource({ kind: "live", seed: Math.floor(Math.random() * 1e9) + 1, aroundMine: false })}
              className="rounded-md bg-violet px-3 py-1.5 text-sm font-semibold text-white"
              title="New collection: different support heroes are held back"
            >
              ⟳ Reroll
            </button>
            <button
              onClick={() => setSource({ kind: "live", seed: 0, aroundMine: false })}
              className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold"
              title="Rebuild the default collection with the current data"
            >
              Regenerate
            </button>
            <button
              onClick={() => setSource({ kind: "live", seed: 0, aroundMine: true })}
              disabled={!myHeroes.length}
              className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
              title="Every board keeps the heroes you already have"
            >
              Build around my {myHeroes.length} heroes
            </button>
            {source.kind === "live" && (
              <button onClick={() => setSource({ kind: "preset" })} className="rounded-md px-2 py-1.5 text-sm text-muted underline">
                Reset
              </button>
            )}
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <span className="text-muted">Show boards with</span>
          <select value={onlySyn} onChange={(e) => setOnlySyn(e.target.value)} className="rounded-md border border-line bg-panel-2 px-2 py-1.5">
            <option value="">any synergy</option>
            {SYNERGIES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
          {ranked && <span className="text-xs text-muted">{shown.length} boards</span>}
        </label>
      </section>

      {level > 10 && (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Collections go up to capacity 10, so at capacity {level} you&apos;re compared with 10-hero boards: an extra
          hero is an advantage the ranking doesn&apos;t correct for.
        </p>
      )}
      {mine.units.length > level && (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Your board has {mine.units.length} heroes, more than capacity {level}, so it isn&apos;t ranked here. Remove{" "}
          {mine.units.length - level} or raise the capacity to compare it.
        </p>
      )}
      {progress && <p className="rounded-xl bg-panel px-3 py-2 text-sm text-muted" role="status">{progress}</p>}

      {!ranked ? (
        !progress && <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">Working…</p>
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
                      {isMine ? `${MINE}: ${boardName(r.lineup)}` : boardName(r.lineup)}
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
                      onClick={() => optimizeBoard(r)}
                      disabled={!!busyId}
                      className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                      title="Try other tile positions in simulated fights and keep the best"
                    >
                      {busyId === r.id ? "Optimizing…" : "Optimize positions"}
                    </button>
                    <button
                      onClick={() => setOpen(expanded ? null : r.id)}
                      aria-expanded={expanded}
                      className="rounded-md bg-panel-2 px-3 py-1.5 text-xs font-semibold"
                    >
                      {expanded ? "Hide details" : "Strengths, weaknesses & 3★"}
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
    <div className="mt-3 grid gap-3 rounded-xl bg-panel-2 p-3 text-xs md:grid-cols-3">
      <div>
        <h3 className="mb-1 font-semibold text-emerald-200">Strengths</h3>
        <ul className="space-y-1">
          {a.strengths.length ? a.strengths.map((s) => <li key={s}>▲ {s}</li>) : <li className="text-muted">Nothing stands out.</li>}
        </ul>
        {board.beats.length > 0 && <p className="mt-2 text-muted"><b className="text-text">Beats:</b> {[...new Set(board.beats)].join(", ")}</p>}
      </div>
      <div>
        <h3 className="mb-1 font-semibold text-amber-200">Weaknesses</h3>
        <ul className="space-y-1">
          {a.weaknesses.length ? a.weaknesses.map((s) => <li key={s}>▼ {s}</li>) : <li className="text-muted">No clear weak spot in the field.</li>}
        </ul>
        {board.losesTo.length > 0 && <p className="mt-2 text-muted"><b className="text-text">Loses to:</b> {[...new Set(board.losesTo)].join(", ")}</p>}
      </div>
      <ThreeStarList lineup={board.lineup} compact />
    </div>
  );
}
