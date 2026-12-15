"use client";

import type { Score } from "@/lib/score";

export const GRADE_COLORS: Record<Score["grade"], string> = {
  S: "#ffb547",
  A: "#8b7cff",
  B: "#38bdf8",
  C: "#9aa3b5",
  D: "#6b7280",
};

export default function ScorePanel({
  score,
  level,
  onHowItWorks,
}: {
  score: Score;
  level: number;
  onHowItWorks: () => void;
}) {
  const max = Math.max(score.offense, score.defense, 1);
  return (
    <section aria-label="Lineup score" className="rounded-2xl border border-line bg-panel p-3">
      <div className="flex items-center gap-3">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-xl font-display text-3xl font-black"
          style={{ background: GRADE_COLORS[score.grade], color: "#0c0e13" }}
          aria-label={`Grade ${score.grade}`}
        >
          {score.grade}
        </div>
        <div className="flex-1">
          <p className="text-xs uppercase tracking-wider text-muted">Power · capacity {level}</p>
          <p className="font-display text-3xl font-black tabular-nums">{score.power}</p>
        </div>
      </div>

      <dl className="mt-3 space-y-2 text-sm">
        <Bar label="Offense" value={score.offense} max={max} color="#ff7a59" gain={score.offenseGain} />
        <Bar label="Defense" value={score.defense} max={max} color="#4fb286" gain={score.defenseGain} />
        <div className="flex justify-between text-xs text-muted">
          <dt>Utility (gold, items, crowd control)</dt>
          <dd className="font-semibold text-text">{score.utility}</dd>
        </div>
      </dl>

      {score.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200">
          {score.warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}

      <button onClick={onHowItWorks} className="mt-3 text-xs text-muted underline underline-offset-2 hover:text-text">
        How the score works, and what it can&apos;t tell you
      </button>
    </section>
  );
}

function Bar({ label, value, max, color, gain }: { label: string; value: number; max: number; color: string; gain: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs">
        <dt className="text-muted">{label}</dt>
        <dd className="tabular-nums">
          <span className="font-semibold">{value}</span>
          <span className="ml-1.5 text-muted">synergies ×{gain.toFixed(2)}</span>
        </dd>
      </div>
      <div className="mt-1 h-2 rounded-full bg-panel-2" aria-hidden="true">
        <div className="h-2 rounded-full" style={{ width: `${(value / max) * 100}%`, background: color }} />
      </div>
    </div>
  );
}
