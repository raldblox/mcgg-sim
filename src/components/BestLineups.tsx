"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { rankWithMine, rankedFor } from "@/lib/field";
import { HERO_BY_ID } from "@/lib/heroes";
import { analyze, boardName, buildFieldAsync, shapeOf, tournamentAsync, type FieldBoard, type Ranked } from "@/lib/meta";
import { optimizePositions } from "@/lib/position";
import { maxShopCost, rarityCaps } from "@/lib/rules";
import { scoreLineup, type Lineup } from "@/lib/score";
import { SYNERGIES } from "@/lib/synergies";
import { GRADE_COLORS } from "./ScorePanel";
import LineupStrip from "./LineupStrip";
import ThreeStarList from "./ThreeStarList";
import WholeGame from "./WholeGame";

const MINE = "Your board";
const tick = () => new Promise((r) => setTimeout(r, 0));

type Source = { kind: "preset" } | { kind: "live"; seed: number; aroundMine: boolean };

type Props = {
  level: number;
  mine: Lineup;
  onLoad: (l: Lineup) => void;
  onBattle: (opponent: FieldBoard) => void;
};

export default function BestLineups(props: Props) {
  const [mode, setMode] = useState<"fights" | "game">("fights");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1 text-sm" role="tablist">
        {([["fights", `Fights at capacity ${props.level}`], ["game", "Whole game (round 1 → end)"]] as const).map(([m, label]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`flex-1 rounded-lg px-3 py-1.5 font-semibold ${mode === m ? "bg-panel-2 text-text" : "text-muted"}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === "fights" ? <FightsView {...props} /> : <WholeGame mine={props.mine} onLoad={props.onLoad} />}
    </div>
  );
}

function FightsView({ level, mine, onLoad, onBattle }: Props) {
  const [roll, setRoll] = useState<"all" | "high" | "low">("all");
  const [source, setSource] = useState<Source>({ kind: "preset" });
  const [ranked, setRanked] = useState<Ranked[] | null>(null);
  const [progress, setProgress] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [onlySyn, setOnlySyn] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const run = useRef(0);

  const myHeroes = useMemo(() => [...new Set(mine.units.filter((u) => !u.mountOf).map((u) => u.heroId))], [mine.units]);
  const myKey = myHeroes.join(",");
  const mineFits = mine.units.length >= 2 && mine.units.length <= level;

  // The collection's own ranking: precomputed for the default collection, simulated live after a reroll.
  const [base, setBase] = useState<Ranked[] | null>(null);
  useEffect(() => {
    const id = ++run.current;
    const cancelled = () => run.current !== id;
    (async () => {
      setRanked(null);
      setBase(null);
      if (source.kind === "preset") {
        setBase(rankedFor(level).map((r) => ({ ...r, lineup: { ...r.lineup, level } })));
        return;
      }
      const boards = await buildFieldAsync(
        level,
        { seed: source.seed || undefined, locked: source.aroundMine ? myHeroes : undefined, variants: 2 },
        (d, t) => setProgress(`Building lineups: ${d}/${t}`),
        cancelled,
      );
      if (!boards || cancelled()) return;
      const r = await tournamentAsync(boards, (d, t) => setProgress(`Battling ${boards.length} lineups: ${d}/${t}`), cancelled);
      if (!r || cancelled()) return;
      setBase(r);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, source, source.kind === "live" && source.aroundMine ? myKey : ""]);

  // Your board fights every board in the collection (both sides) and joins the ranking.
  useEffect(() => {
    if (!base) return;
    const id = ++run.current;
    const cancelled = () => run.current !== id;
    (async () => {
      if (!mineFits) {
        setRanked(base);
        setProgress("");
        return;
      }
      const r = await rankWithMine(base, { ...mine, level }, (d, t) => setProgress(`Your board vs the collection: ${d}/${t}`), cancelled);
      if (!r || cancelled()) return;
      setRanked(r);
      setProgress("");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, mineFits ? JSON.stringify(mine.units) : ""]);

  const optimizeBoard = async (r: Ranked) => {
    if (!ranked) return;
    setBusyId(r.id);
    const opponents = ranked.filter((x) => x.id !== r.id).slice(0, 6);
    const res = await optimizePositions(r.lineup, opponents, {
      steps: 100, yieldEvery: 10,
      onProgress: (p) => setProgress(`Optimizing positions for ${r.lineup.title}: ${p.step}/${p.steps}`),
    });
    setBusyId(null);
    setProgress("");
    if (r.id === "mine") onLoad({ ...res.lineup, title: mine.title });
    else if (base) setBase(base.map((f) => (f.id === r.id ? { ...f, lineup: res.lineup } : f)));
  };

  const shown = (ranked ?? []).filter(
    (r) => (!onlySyn || r.lineup.units.some((u) => HERO_BY_ID[u.heroId].traits.includes(onlySyn) || u.crystal === onlySyn)) &&
      (roll === "all" || (roll === "low") === (r.roll === "low")),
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
              {caps[5]}× 5-Gold), at 2★ with one Magic Crystal (+1 synergy) — the high roll. Low-roll boards
              (capacity 5–8) reroll cheap heroes to 3★ instead; shape boards (capacity 7+) force two deep synergies
              (6-6, 6-4, 4-4). Every board fights every other board from both sides; the ranking is the share of
              fights won. For economy and survival over a whole match, see Whole game.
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
          <span className="ml-2 flex gap-1">
            {(["all", "high", "low"] as const).map((f) => (
              <button key={f} onClick={() => setRoll(f)} aria-pressed={roll === f}
                className={`rounded-md px-2 py-1 text-xs font-semibold ${roll === f ? "bg-gold text-gold-ink" : "border border-line"}`}>
                {f === "all" ? "All" : f === "high" ? "High roll" : "Low roll"}
              </button>
            ))}
          </span>
          {ranked && <span className="text-xs text-muted">{shown.length} boards</span>}
        </label>
      </section>

      {ranked && <Shapes ranked={ranked} />}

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
                      {r.roll === "low" && (
                        <span className="mr-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-200"
                          title="Reroll board: cheap heroes at 3★, few expensive heroes">
                          Low roll · 3★ {r.lineup.units.filter((u) => u.star === 3).map((u) => HERO_BY_ID[u.heroId].name).join(", ")}
                        </span>
                      )}
                      <span className="mr-1 rounded bg-panel-2 px-1.5 py-0.5 font-semibold tabular-nums" title="Shape: the board's top synergy tiers">{shapeOf(r.lineup)}</span>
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

/** Which shape wins more: one deep synergy with 2s (6-2-2), two deep ones (6-4, 6-6), or a spread (4-4-2). */
function Shapes({ ranked }: { ranked: Ranked[] }) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => {
    const m = new Map<string, Ranked[]>();
    for (const r of ranked) {
      if (r.focus === MINE || r.roll === "low") continue;
      const k = shapeOf(r.lineup);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()]
      .map(([shape, rs]) => ({
        shape, n: rs.length,
        best: rs.reduce((a, b) => (b.winRate > a.winRate ? b : a)),
        avg: rs.reduce((t, r) => t + r.winRate, 0) / rs.length,
      }))
      .filter((g) => g.n >= 1)
      .sort((a, b) => b.best.winRate - a.best.winRate);
  }, [ranked]);
  if (groups.length < 2) return null;
  return (
    <section className="rounded-2xl border border-line bg-panel p-3">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span className="font-display text-sm font-bold">Synergy shapes: deep (6-6, 6-4) vs one big + 2s (6-2-2) vs spread (4-4-2)</span>
        <span className="text-xs text-muted">{open ? "Hide" : `Best: ${groups[0].shape} (${Math.round(groups[0].best.winRate * 100)}%)`}</span>
      </button>
      {open && (
        <table className="mt-2 w-full text-xs">
          <thead className="text-muted">
            <tr><th className="py-1 text-left font-normal">Shape</th><th className="text-right font-normal">Boards</th><th className="text-right font-normal">Best</th><th className="text-right font-normal">Average</th><th className="pl-3 text-left font-normal">Best board</th></tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.shape} className="border-t border-line">
                <td className="py-1 font-semibold tabular-nums">{g.shape}</td>
                <td className="text-right tabular-nums">{g.n}</td>
                <td className="text-right tabular-nums">{Math.round(g.best.winRate * 100)}%</td>
                <td className="text-right tabular-nums">{Math.round(g.avg * 100)}%</td>
                <td className="truncate pl-3 text-muted">{boardName(g.best.lineup)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && <p className="mt-2 text-[11px] text-muted">High-roll boards only, win share against the whole collection at this capacity.</p>}
    </section>
  );
}
