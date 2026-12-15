"use client";

import { useMemo } from "react";
import { BATTLE, type BattleResult, type FighterState } from "@/lib/battle";
import { fieldFor } from "@/lib/field";
import { HERO_BY_ID } from "@/lib/heroes";
import { duel, type FieldBoard } from "@/lib/meta";
import { ASSUMPTIONS, type Lineup } from "@/lib/score";
import HeroToken from "./HeroToken";
import LineupStrip from "./LineupStrip";

export default function BattleView({
  mine,
  opponentId,
  setOpponentId,
}: {
  mine: Lineup;
  opponentId: string | null;
  setOpponentId: (id: string) => void;
}) {
  const field = fieldFor(mine.level);
  const opp: FieldBoard | undefined = field.find((f) => f.id === opponentId) ?? field[0];
  const res = useMemo(
    () => (opp && mine.units.length ? duel(mine, { ...opp.lineup, level: mine.level }) : null),
    [mine, opp],
  );

  if (!mine.units.length) {
    return <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">Build a board first, then come back to fight.</p>;
  }

  const wins = res ? res.results.filter((r, i) => r.winner === (i === 0 ? 0 : 1)).length : 0;
  const draws = res ? res.results.filter((r) => r.winner === null).length : 0;
  const verdict = wins === 2 ? "You win from both sides" : wins === 1 && !draws ? "Split: one win each" : wins + draws === 0 ? "You lose from both sides" : wins ? "One win, one draw" : draws === 2 ? "Two draws" : "One loss, one draw";
  const tone = wins === 2 ? "text-emerald-300" : wins === 0 && draws === 0 ? "text-red-300" : "text-amber-200";

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-xl font-black">Battle simulator</h1>
            <p className="text-sm text-muted">Your board against a board from the level-{Math.min(10, Math.max(6, mine.level))} field, fought from both sides of the arena.</p>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted">Opponent</span>
            <select
              value={opp?.id ?? ""}
              onChange={(e) => setOpponentId(e.target.value)}
              className="max-w-xs rounded-md border border-line bg-panel-2 px-2 py-2"
            >
              {field.map((f) => <option key={f.id} value={f.id}>{f.focus}: {f.lineup.title}</option>)}
            </select>
          </label>
        </div>
        {opp && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><p className="mb-1 text-xs uppercase tracking-wider text-muted">You</p><LineupStrip lineup={mine} /></div>
            <div><p className="mb-1 text-xs uppercase tracking-wider text-muted">Opponent</p><LineupStrip lineup={opp.lineup} /></div>
          </div>
        )}
      </section>

      {res && (
        <>
          <section className="rounded-2xl border border-line bg-panel p-4">
            <p className={`font-display text-2xl font-black ${tone}`}>{verdict}</p>
            <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              {res.results.map((r, i) => {
                const me = i === 0 ? 0 : 1;
                const won = r.winner === me;
                return (
                  <p key={i} className="rounded-lg bg-panel-2 px-3 py-2">
                    <b>{i === 0 ? "Fight 1" : "Fight 2 (sides swapped)"}:</b>{" "}
                    {r.winner === null ? "draw at time-out" : won ? "win" : "loss"} in {r.time} s ·{" "}
                    {r.survivors[me]} of yours and {r.survivors[me === 0 ? 1 : 0]} of theirs left
                    {r.winner !== null && <> · loser&apos;s commander takes {r.commanderDamage}</>}
                  </p>
                );
              })}
            </div>
          </section>
          <FightDetail r={res.results[0]} />
        </>
      )}

      <p className="text-[11px] text-muted">
        Simulator assumptions (the game doesn&apos;t publish these): heroes move {BATTLE.moveSpeed} tiles/s to the
        nearest enemy; {ASSUMPTIONS.manaPerAttack} mana per attack and {BATTLE.manaPerHitTaken} per hit taken; skills
        hit the target fully and enemies within {BATTLE.splashRadius} tile for {BATTLE.splashShare * 100}%; base Hybrid
        DEF {BATTLE.baseDef}; crits use their average; Battle Acceleration from {BATTLE.accelFrom} s adds{" "}
        {BATTLE.accelPerSec * 100}% damage and attack speed per second. Items, Go Go Cards, summons and stuns other
        than skill stun rows and Shadeweaver knock-ups are not modelled.
      </p>
    </div>
  );
}

function FightDetail({ r }: { r: BattleResult }) {
  const mine = r.fighters.filter((f) => f.side === 0).sort((a, b) => b.dealt - a.dealt);
  const theirs = r.fighters.filter((f) => f.side === 1).sort((a, b) => b.dealt - a.dealt);
  const max = Math.max(1, ...r.fighters.map((f) => Math.max(f.dealt, f.taken)));
  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-muted">Fight 1, hero by hero</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <UnitTable title="Your heroes" units={mine} max={max} />
        <UnitTable title="Their heroes" units={theirs} max={max} />
      </div>
      {r.timeline.length > 0 && (
        <div className="mt-3">
          <h3 className="mb-1 text-xs uppercase tracking-wider text-muted">Who fell when</h3>
          <ol className="flex flex-wrap gap-1.5 text-xs">
            {r.timeline.map((e) => (
              <li key={e.uid} className={`rounded-md px-2 py-1 ${e.side === 0 ? "bg-red-500/15 text-red-200" : "bg-emerald-500/15 text-emerald-200"}`}>
                {e.t.toFixed(1)} s {e.name}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function UnitTable({ title, units, max }: { title: string; units: FighterState[]; max: number }) {
  return (
    <div>
      <h3 className="mb-1 text-xs uppercase tracking-wider text-muted">{title}</h3>
      <ul className="space-y-1.5">
        {units.map((f) => (
          <li key={f.uid} className={`flex items-center gap-2 ${f.alive ? "" : "opacity-60"}`}>
            <HeroToken hero={HERO_BY_ID[f.heroId]} size={28} star={f.star} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-xs">
                <span className="truncate font-semibold">{f.name}{f.carry ? " ★" : ""}</span>
                <span className="tabular-nums text-muted">
                  {Math.round(f.dealt).toLocaleString()} dealt · {Math.round(f.taken).toLocaleString()} taken · {f.alive ? "alive" : `fell at ${f.diedAt?.toFixed(1)} s`}
                </span>
              </div>
              <div className="mt-0.5 flex h-1.5 gap-0.5" aria-hidden="true">
                <div className="rounded-full bg-[#ff7a59]" style={{ width: `${(f.dealt / max) * 100}%` }} />
              </div>
              <div className="mt-0.5 flex h-1.5" aria-hidden="true">
                <div className="rounded-full bg-[#4fb286]/70" style={{ width: `${(f.taken / max) * 100}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
