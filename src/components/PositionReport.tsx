"use client";

import type { RepositionReport } from "@/lib/reposition";

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Delta({ a, b, fmt, higherIsBetter = true }: { a: number; b: number; fmt: (x: number) => string; higherIsBetter?: boolean }) {
  const d = b - a;
  const good = higherIsBetter ? d > 0.0001 : d < -0.0001;
  const bad = higherIsBetter ? d < -0.0001 : d > 0.0001;
  return (
    <span className="tabular-nums">
      {fmt(a)} → <b className={good ? "text-emerald-300" : bad ? "text-red-300" : ""}>{fmt(b)}</b>
    </span>
  );
}

/** What Best positions tried, what it found, and whether it changed the board. */
export default function PositionReport({
  report,
  onUndo,
  onClose,
}: {
  report: RepositionReport;
  onUndo?: () => void;
  onClose: () => void;
}) {
  const r = report;
  return (
    <section aria-label="Position report" className="rounded-2xl border border-line bg-panel p-3 text-xs">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-sm font-bold uppercase tracking-wider text-muted">
          Position report · {r.applied ? <span className="text-emerald-300">applied</span> : <span className="text-text">kept your layout</span>}
        </h2>
        {r.applied && onUndo && (
          <button onClick={onUndo} className="rounded-md border border-line px-2 py-1 font-semibold">Undo</button>
        )}
        <button onClick={onClose} className="rounded-md px-2 py-1 text-muted hover:text-text" aria-label="Close report">✕</button>
      </div>
      <p className="mb-2 text-muted">{r.reason}</p>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-3">
        <div><dt className="text-muted">Fights won vs whole collection</dt><dd><Delta a={r.before.collectionWin} b={r.after.collectionWin} fmt={pct} /></dd></div>
        <div><dt className="text-muted">Won with random crits (vs {r.opponents})</dt><dd><Delta a={r.before.randomWin} b={r.after.randomWin} fmt={pct} /></dd></div>
        <div><dt className="text-muted">Core heroes survive</dt><dd><Delta a={r.before.coreLife} b={r.after.coreLife} fmt={(x) => `${x.toFixed(1)} s`} /></dd></div>
      </dl>
      <p className="mt-2 text-muted">
        Searched from {r.applied ? <>the <b className="text-text">{r.start}</b> formation (best of several)</> : "several formations"} against{" "}
        {r.opponents} varied opponents, then checked against the whole collection: {r.fights.toLocaleString()} simulated fights.
      </p>
      {(r.better.length > 0 || r.worse.length > 0) && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {r.better.length > 0 && (
            <p><b className="text-emerald-300">Better against {r.better.length}:</b> <span className="text-muted">{r.better.slice(0, 5).join(" · ")}{r.better.length > 5 ? " …" : ""}</span></p>
          )}
          {r.worse.length > 0 && (
            <p><b className="text-red-300">Worse against {r.worse.length}:</b> <span className="text-muted">{r.worse.slice(0, 5).join(" · ")}{r.worse.length > 5 ? " …" : ""}</span></p>
          )}
        </div>
      )}
    </section>
  );
}
