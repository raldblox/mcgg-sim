"use client";

import { HERO_BY_ID } from "@/lib/heroes";
import { heroStats } from "@/lib/heroStats";
import { CRYSTAL_SYNERGIES } from "@/lib/crystal";
import { SYNERGIES } from "@/lib/synergies";
import { unitTraits, type Unit, type UnitScore } from "@/lib/score";
import HeroToken from "./HeroToken";

export default function Inspector({
  unit,
  units,
  score,
  onChange,
  onRemove,
  onPair,
  onClose,
}: {
  unit: Unit;
  units: Unit[];
  score?: UnitScore;
  onChange: (patch: Partial<Unit>) => void;
  onRemove: () => void;
  onPair: (riderUid: string | null) => void;
  onClose: () => void;
}) {
  const hero = HERO_BY_ID[unit.heroId];
  const traits = unitTraits(unit);
  const isTitan = traits.includes("Titan");
  const mountFor = units.find((u) => u.mountOf === unit.uid);
  const isFrost = traits.includes("Frostrider");
  // Partners: other fighters with no mount, where one side is a Frostrider.
  const partners = units.filter(
    (u) =>
      u.uid !== unit.uid &&
      !u.mountOf &&
      !units.some((m) => m.mountOf === u.uid) &&
      (isFrost || unitTraits(u).includes("Frostrider")),
  );

  return (
    <section aria-label={`${hero.name} settings`} className="rounded-2xl border border-line bg-panel p-3">
      <div className="flex items-center gap-3">
        <HeroToken hero={hero} size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">{hero.name}</h2>
          <p className="truncate text-xs text-muted">{traits.join(" · ")} · {hero.cost} Gold</p>
        </div>
        <button onClick={onClose} className="rounded-md px-2 py-1 text-sm text-muted hover:text-text" aria-label="Close settings">✕</button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <fieldset className="col-span-2 sm:col-span-3">
          <legend className="mb-1 text-xs text-muted">Star level</legend>
          <div className="flex gap-1">
            {[1, 2, 3].map((s) => (
              <button
                key={s}
                onClick={() => onChange({ star: s as Unit["star"] })}
                aria-pressed={unit.star === s}
                className={`min-h-9 flex-1 rounded-md font-semibold ${unit.star === s ? "bg-gold text-gold-ink" : "bg-panel-2 text-muted"}`}
              >
                {"★".repeat(s)}
              </button>
            ))}
          </div>
        </fieldset>

        <Toggle label="★ Carry" on={!!unit.carry} onClick={() => onChange({ carry: !unit.carry })} />
        <Toggle
          label="✦ Lightstick"
          on={!!unit.lightstick}
          onClick={() => onChange({ lightstick: !unit.lightstick })}
        />
        {isTitan && (
          <Toggle label="⬢ Mech Platform" on={!!unit.mecha} onClick={() => onChange({ mecha: !unit.mecha })} />
        )}

        <label className="col-span-2 flex flex-col gap-1 sm:col-span-3">
          <span className="text-xs text-muted">◆ Magic Crystal (+1 to a synergy)</span>
          <select
            value={unit.crystal ?? ""}
            onChange={(e) => onChange({ crystal: e.target.value || undefined })}
            className="rounded-md border border-line bg-panel-2 px-2 py-2"
          >
            <option value="">None</option>
            <optgroup label="Choice Magic Crystal: this hero's own synergies">
              {hero.traits.filter((t) => CRYSTAL_SYNERGIES.includes(t)).map((t) => (
                <option key={t} value={t}>{t} (counts twice)</option>
              ))}
            </optgroup>
            <optgroup label="Specific crystal (creep drop / random 3rd option)">
              {SYNERGIES.filter((s) => !hero.traits.includes(s.name) && CRYSTAL_SYNERGIES.includes(s.name)).map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </optgroup>
          </select>
        </label>

        {(isFrost || partners.length > 0) && !unit.mountOf && (
          <label className="col-span-2 flex flex-col gap-1 sm:col-span-3">
            <span className="text-xs text-muted">Frostrider mount (shares this tile)</span>
            <select
              value={mountFor?.uid ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                if (mountFor) onPair(null);
                if (v) onPair(v);
              }}
              className="rounded-md border border-line bg-panel-2 px-2 py-2"
            >
              <option value="">No mount</option>
              {mountFor && <option value={mountFor.uid}>{HERO_BY_ID[mountFor.heroId].name}</option>}
              {partners.map((p) => (
                <option key={p.uid} value={p.uid}>{HERO_BY_ID[p.heroId].name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <StatLine heroId={unit.heroId} star={unit.star} />

      {score && (
        <p className="mt-3 rounded-lg bg-panel-2 px-3 py-2 text-xs text-muted">
          Synergies give {hero.name} <b className="text-text">×{score.offense.toFixed(2)}</b> offense and{" "}
          <b className="text-text">×{score.defense.toFixed(2)}</b> survivability.
        </p>
      )}

      <button onClick={onRemove} className="mt-3 w-full rounded-lg border border-red-500/40 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10">
        Remove from board
      </button>
    </section>
  );
}

function StatLine({ heroId, star }: { heroId: string; star: number }) {
  const s = heroStats(heroId, star);
  const cells: [string, string][] = [
    ["HP", s.hp.toLocaleString()],
    ["ATK", String(Math.round(s.atk))],
    ["ATK Speed", String(s.as)],
    ["Range", String(s.range)],
    ["Mana", `${s.mana0} → ${s.mana}`],
    ["Skill", s.skillPct ? `${Math.round(s.skillPct)}% ATK` : "utility"],
  ];
  return (
    <div className="mt-3 rounded-lg bg-panel-2 px-3 py-2 text-xs">
      <p className="mb-1 text-muted">
        {star}★ stats {s.estimated ? "(estimated: not captured from the game yet)" : "from the game"}
        {s.skill ? ` · ${s.skill}` : ""}
      </p>
      <dl className="grid grid-cols-3 gap-x-3 gap-y-1 sm:grid-cols-6">
        {cells.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className={`font-semibold tabular-nums ${s.estimated ? "text-amber-200" : "text-text"}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-10 rounded-md px-2 font-semibold ${on ? "bg-violet/25 text-text ring-1 ring-violet" : "bg-panel-2 text-muted"}`}
    >
      {label}
    </button>
  );
}
