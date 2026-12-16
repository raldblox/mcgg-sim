"use client";

import { useMemo, useRef, useState } from "react";
import data from "@/data/s8/games.json";
import { GAME, aggregate, playGame, roundLabel, type GameResult, type Plan, type PlayerResult } from "@/lib/game";
import { HERO_BY_ID } from "@/lib/heroes";
import { boardName } from "@/lib/meta";
import type { Lineup } from "@/lib/score";
import { decodeLineup } from "@/lib/share";
import HeroToken from "./HeroToken";
import LineupStrip from "./LineupStrip";

type Snap = { s: number; hp: number; lv: number; g: number; d: number; b: string[] };
type Row = {
  id: string; cap: number; roll: "high" | "low"; focus: string; code: string; games: number;
  avgPlace: number; top4: number; first: number; online: number | null; hp: number[]; path: Snap[];
  summon?: number | null; summonShare?: number;
};
const ROWS = (data as { games: number; plans: Row[] }).plans;
const GAMES = (data as { games: number }).games;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const tick = () => new Promise((r) => setTimeout(r, 0));

/** Low roll = the board has at least two 3★ heroes of 3 Gold or less. */
export function rollOf(l: Lineup): "high" | "low" {
  return l.units.filter((u) => u.star === 3 && HERO_BY_ID[u.heroId].cost <= 3).length >= 2 ? "low" : "high";
}

export default function WholeGame({ mine, onLoad }: { mine: Lineup; onLoad: (l: Lineup) => void }) {
  const [filter, setFilter] = useState<"all" | "high" | "low">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [mineRow, setMineRow] = useState<Row | null>(null);
  const [busy, setBusy] = useState("");
  const [chou, setChou] = useState(mine.commander?.id === "chou");
  const run = useRef(0);
  const lineups = useMemo(() => new Map(ROWS.map((r) => [r.id, decodeLineup(r.code)])), []);

  const rows = [...ROWS, ...(mineRow ? [mineRow] : [])]
    .filter((r) => filter === "all" || r.roll === filter)
    .sort((a, b) => a.avgPlace - b.avgPlace);

  const playMine = async () => {
    const id = ++run.current;
    const n = 32;
    const roll = rollOf(mine);
    const me: Plan = { id: "mine", focus: "Your board", target: mine, roll };
    const others: Plan[] = ROWS.map((r) => ({ id: r.id, focus: r.focus, target: lineups.get(r.id)!, roll: r.roll })).filter((p) => p.target);
    const results: GameResult[] = [];
    for (let g = 0; g < n; g++) {
      if (run.current !== id) return;
      setBusy(`Playing whole games with your board: ${g + 1}/${n}`);
      const lobby = [...others].sort(() => Math.random() - 0.5).slice(0, GAME.players - 1);
      results.push(playGame([me, ...lobby], { seed: Math.floor(Math.random() * 1e9) + 1, commander: chou ? { win: 2, loss: mine.commander?.level === 2 ? 2 : 0 } : undefined }));
      await tick();
    }
    const s = aggregate(results).get("mine")!;
    const mineGames = results.map((g) => g.players.find((p) => p.planId === "mine")!);
    const typical = mineGames.reduce((t: PlayerResult | null, p) => (!t || Math.abs(p.place - s.avgPlace) < Math.abs(t.place - s.avgPlace) ? p : t), null)!;
    setMineRow({
      id: "mine", cap: mine.level, roll, focus: "Your board", code: "", games: s.games,
      avgPlace: s.avgPlace, top4: s.top4, first: s.first, online: s.avgOnline, hp: s.hpByStage.map(Math.round),
      summon: s.avgSummon, summonShare: s.summonShare,
      path: typical.snapshots.map((x) => ({ s: x.stage, hp: x.hp, lv: x.level, g: x.gold, d: x.done, b: x.board.map((u) => `${u.heroId}:${u.star}`) })),
    });
    setOpen("mine");
    setBusy("");
  };

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-panel p-4">
        <h1 className="font-display text-xl font-black">Whole game: which lineup survives round 1 to the end</h1>
        <p className="mt-1 text-sm text-muted">
          {GAMES} simulated 8-player matches. Every player follows one plan from the collections and starts like you do: level 3,
          2 gold, 1★ heroes from a shared pool (copies run out when others take them). They earn gold (base, interest up to 20 gold,
          streaks), buy EXP, roll shops at the real odds and fight each round with whatever they have; 3 copies make a 2★, 9 a 3★.
          <b className="text-text"> High roll</b> plans save, level fast and roll at 8 for a 2★ capacity 8–11 board.
          <b className="text-text"> Low roll</b> plans stop at capacity 5–8 and reroll cheap heroes to 3★. Losing costs HP
          (stage damage + star levels of the enemy&apos;s survivors). Ranked by average placement.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {(["all", "high", "low"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={`rounded-md px-3 py-1.5 font-semibold ${filter === f ? "bg-gold text-gold-ink" : "border border-line"}`}>
              {f === "all" ? "All plans" : f === "high" ? "High roll" : "Low roll"}
            </button>
          ))}
          <span className="flex-1" />
          <label className="flex items-center gap-1.5 text-xs text-muted">
            <input type="checkbox" checked={chou} onChange={(e) => setChou(e.target.checked)} /> I play Chou (+2 gold per win)
          </label>
          <button onClick={playMine} disabled={!!busy || mine.units.length < 3}
            className="rounded-md bg-violet px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            title="Your board becomes a plan and plays 32 whole games against plans from the list">
            ▶ Play my board through 32 games
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Assumed (not published in game): starting HP {GAME.startHp}; stage I is {GAME.stage1Rounds} creep rounds, later stages{" "}
          {GAME.roundsPerStage - 1} player rounds + 1 creep round ({GAME.creepGold} gold); bench {GAME.bench}; the Chrono Wanderer
          joins 1★ at 100 Echo Energy and grows to 2★ at {GAME.wandererGrowsAt}; plans that keep it open with Echomancer{" "}
          {GAME.openerEchomancers}, sell the extras at 2★ and keep Echomancer 2 with one Echomancer + blessing; the players&apos;
          leveling/rolling habits. Bots have no commander. No items.
        </p>
      </section>
      {busy && <p className="rounded-xl bg-panel px-3 py-2 text-sm text-muted" role="status">{busy}</p>}
      {!ROWS.length && <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">No game data yet: run <code>npm run games</code>.</p>}

      <ol className="space-y-2">
        {rows.map((r, i) => {
          const l = r.id === "mine" ? mine : lineups.get(r.id);
          if (!l) return null;
          const expanded = open === r.id;
          return (
            <li key={r.id} className={`rounded-2xl border bg-panel p-3 ${r.id === "mine" ? "border-gold" : "border-line"}`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-8 text-center font-display text-2xl font-black text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-bold">
                    {r.id === "mine" ? `Your board: ${boardName(l)}` : boardName(l)}
                  </p>
                  <p className="text-xs text-muted">
                    <span className={`mr-1 rounded px-1.5 py-0.5 font-semibold ${r.roll === "low" ? "bg-emerald-500/15 text-emerald-200" : "bg-violet/20 text-violet-200"}`}>
                      {r.roll === "low" ? "Low roll" : "High roll"}
                    </span>
                    capacity {r.cap} · top 4 in {pct(r.top4)} · 1st in {pct(r.first)} · {r.games} games
                    {r.online !== null ? ` · full board out by ~${roundLabel(Math.round(r.online))}` : " · full board rarely completed"}
                  </p>
                  {r.summon != null && (
                    <p className="mt-0.5 text-xs text-teal-200" title="Opens with Echomancer 4 (cheap Echomancers) to build Echo Energy, sells them once the Chrono Wanderer is 2★, then keeps Echomancer 2 (one Echomancer + blessing) for the real lineup">
                      Echomancer opener → 2★ summon by ~{roundLabel(Math.round(r.summon))}
                      {r.summonShare !== undefined && r.summonShare < 0.95 ? ` (in ${pct(r.summonShare)} of games)` : ""}, then sell and pivot
                    </p>
                  )}
                </div>
                <HpBars hp={r.hp} />
                <div className="text-right">
                  <p className="font-display text-2xl font-black tabular-nums">{r.avgPlace.toFixed(1)}</p>
                  <p className="text-[11px] text-muted">avg place</p>
                </div>
              </div>
              <div className="mt-2 pl-11">
                <LineupStrip lineup={l} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.id !== "mine" && (
                    <button onClick={() => onLoad(l)} className="rounded-md bg-gold px-3 py-1.5 text-xs font-bold text-gold-ink">Load into builder</button>
                  )}
                  <button onClick={() => setOpen(expanded ? null : r.id)} aria-expanded={expanded}
                    className="rounded-md bg-panel-2 px-3 py-1.5 text-xs font-semibold">
                    {expanded ? "Hide game path" : "Game path: board, gold and HP by stage"}
                  </button>
                </div>
                {expanded && <Path path={r.path} />}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function HpBars({ hp }: { hp: number[] }) {
  const last = hp.findLastIndex((x) => x > 0.5);
  const shown = hp.slice(1, Math.max(5, last + 2));
  return (
    <div className="flex items-end gap-0.5" title={`Average HP at the end of stages ${shown.map((x, i) => `${i + 2}: ${x}`).join(", ")}`} aria-label="Average HP by stage">
      {shown.map((x, i) => (
        <div key={i} className="flex flex-col items-center gap-0.5">
          <div className="w-3 rounded-sm bg-emerald-400/80" style={{ height: Math.max(2, (x / GAME.startHp) * 32) }} />
          <span className="text-[9px] text-muted">{i + 2}</span>
        </div>
      ))}
    </div>
  );
}

function Path({ path }: { path: Snap[] }) {
  if (!path.length) return null;
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-panel-2 p-3 text-xs">
      <p className="text-muted">One typical game for this plan (the one closest to its average placement): the board it fielded at the end of each stage.</p>
      {path.map((p) => (
        <div key={p.s} className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 font-semibold">
            Stage {p.s} <span className="font-normal text-muted">cap {p.lv}</span>
          </span>
          <span className="w-28 shrink-0 text-muted">HP {p.hp} · {p.g} gold · plan {pct(p.d)}</span>
          <span className="flex flex-wrap gap-1">
            {p.b.map((x, i) => {
              const [id, st] = x.split(":");
              const h = HERO_BY_ID[id];
              return h ? <span key={i} title={`${h.name} ${st}★`}><HeroToken hero={h} size={24} star={Number(st)} /></span> : null;
            })}
          </span>
        </div>
      ))}
    </div>
  );
}
