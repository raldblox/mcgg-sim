"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { HERO_BY_ID, defaultRow } from "@/lib/heroes";
import { newUid } from "@/lib/optimize";
import { boardLayers, LAYERS, type LayerKind } from "@/lib/layers";
import {
  emptyLineup, mechaUnit, scoreLineup, type Lineup, type Unit, summonUnit, CHRONO_WANDERERS, TYPICAL_WANDERER } from "@/lib/score";
import { decodeLineup, encodeLineup } from "@/lib/share";
import { topOpponents } from "@/lib/field";
import { analyze } from "@/lib/meta";
import { exposureNotes } from "@/lib/position";
import { reposition, type RepositionReport } from "@/lib/reposition";
import { buildEvolutionPath, planNextCapacity, planPrevCapacity, type EvolutionPath } from "@/lib/transition";
import { applyMove, autoArrange, fillBoard, suggestMoves } from "@/lib/suggest";
import { SYNERGIES } from "@/lib/synergies";
import Board from "./Board";
import CommanderPanel from "./CommanderPanel";
import ExportModal from "./ExportModal";
import GalleryTable from "./GalleryTable";
import AnalysisPanel from "./AnalysisPanel";
import BattleView from "./BattleView";
import BestLineups from "./BestLineups";
import HowItWorks from "./HowItWorks";
import Inspector from "./Inspector";
import EvolutionPanel, { type Evolution } from "./Evolution";
import ScorePanel from "./ScorePanel";
import SuggestPanel from "./SuggestPanel";
import SynergyPanel from "./SynergyPanel";
import SynergyStrip from "./SynergyStrip";
import PositionReport from "./PositionReport";
import ItemSuggestions from "./ItemSuggestions";
import ThreeStarList from "./ThreeStarList";

const STORAGE_KEY = "ll-lineup-v1";
const ORDER = [3, 2, 4, 1, 5, 0, 6];

export default function Builder() {
  const [lineup, setLineup] = useState<Lineup>(emptyLineup);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [modal, setModal] = useState<null | "how" | "export">(null);
  const [blessing, setBlessing] = useState("");
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState<"build" | "best" | "battle">("build");
  const [opponentId, setOpponentId] = useState<string | null>(null);
  const [posBusy, setPosBusy] = useState<string | undefined>();

  // Load from a share link first, then from this browser.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("l");
    const fromUrl = code ? decodeLineup(code) : null;
    if (fromUrl) setLineup(fromUrl);
    else {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const l = saved ? decodeLineup(saved) : null;
        if (l) setLineup(l);
      } catch {}
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, encodeLineup(lineup));
    } catch {}
  }, [lineup, loaded]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), Math.max(2500, toast.length * 70));
    return () => clearTimeout(t);
  }, [toast]);

  const score = useMemo(() => scoreLineup(lineup), [lineup]);
  // Suggestions re-score every candidate move, so compute them off the urgent path.
  const deferred = useDeferredValue(lineup);
  const allMoves = useMemo(() => suggestMoves(deferred, { limit: 80 }), [deferred]);
  const hints = useMemo(() => {
    const m = new Map<string, number>();
    for (const mv of allMoves) if (!m.has(mv.hero.id)) m.set(mv.hero.id, mv.delta);
    return m;
  }, [allMoves]);
  // Heading and list must describe the same board as the (possibly lagging) suggestions.
  const boardFull = deferred.units.length >= deferred.level;
  const staleMoves = deferred !== lineup;
  const mecha = mechaUnit(lineup);
  const usedIds = useMemo(() => new Set(lineup.units.map((u) => u.heroId)), [lineup.units]);
  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}${window.location.pathname}?l=${encodeLineup(lineup)}`;
  }, [lineup]);

  const fighters = lineup.units.filter((u) => !u.mountOf);
  const occupied = (r: number, c: number) => fighters.find((u) => u.row === r && u.col === c);
  const firstFree = (row: number): [number, number] | null => {
    const rows = row === 0 ? [0, 1, 2] : row === 1 ? [1, 0, 2] : [2, 1, 0];
    for (const r of rows) for (const c of ORDER) if (!occupied(r, c)) return [r, c];
    return null;
  };

  const update = (fn: (l: Lineup) => Lineup) => setLineup((l) => fn(l));

  const addHero = (heroId: string, at?: [number, number]) => {
    const h = HERO_BY_ID[heroId];
    let spot: [number, number] | null = null;
    if (at && !occupied(at[0], at[1])) spot = at;
    else if (target) {
      const [r, c] = target.split(":").map(Number);
      if (!occupied(r, c)) spot = [r, c];
    }
    spot ??= firstFree(defaultRow(h));
    if (!spot) {
      setToast("The board is full.");
      return;
    }
    const u: Unit = { uid: newUid(), heroId, star: 2, row: spot[0], col: spot[1] };
    update((l) => ({ ...l, units: [...l.units, u] }));
    setTarget(null);
    setSelected(u.uid);
  };

  const moveUnit = (uid: string, r: number, c: number) => {
    update((l) => {
      const mover = l.units.find((u) => u.uid === uid);
      if (!mover) return l;
      const rider = mover.mountOf ? l.units.find((u) => u.uid === mover.mountOf)! : mover;
      const other = l.units.find((u) => !u.mountOf && u.row === r && u.col === c && u.uid !== rider.uid);
      const from = { row: rider.row, col: rider.col };
      return {
        ...l,
        units: l.units.map((u) => {
          if (u.uid === rider.uid || u.mountOf === rider.uid) return { ...u, row: r, col: c };
          if (other && (u.uid === other.uid || u.mountOf === other.uid)) return { ...u, ...from };
          return u;
        }),
      };
    });
  };

  const onTileClick = (r: number, c: number) => {
    const occ = occupied(r, c);
    if (selected && (!occ || occ.uid !== selected)) {
      moveUnit(selected, r, c);
      return;
    }
    if (occ) {
      setSelected(occ.uid === selected ? null : occ.uid);
      setTarget(null);
    } else {
      const key = `${r}:${c}`;
      setTarget(target === key ? null : key);
    }
  };

  const patchUnit = (uid: string, patch: Partial<Unit>) =>
    update((l) => ({
      ...l,
      units: l.units.map((u) => {
        if (u.uid === uid) return { ...u, ...patch };
        if (patch.lightstick && u.lightstick) return { ...u, lightstick: false };
        if (patch.mecha && u.mecha) return { ...u, mecha: false };
        return u;
      }),
    }));

  const removeUnit = (uid: string) => {
    update((l) => {
      const u = l.units.find((x) => x.uid === uid);
      if (!u) return l;
      let units = l.units.filter((x) => x.uid !== uid);
      const mount = units.find((x) => x.mountOf === uid);
      if (mount) {
        units = units.map((x) => (x.uid === mount.uid ? { ...x, mountOf: undefined } : x));
      }
      return { ...l, units };
    });
    setSelected(null);
  };

  const pair = (riderUid: string, partnerUid: string | null) => {
    update((l) => {
      if (partnerUid === null) {
        const mount = l.units.find((u) => u.mountOf === riderUid);
        if (!mount) return l;
        const taken = new Set(l.units.filter((u) => !u.mountOf).map((u) => `${u.row}:${u.col}`));
        let spot: [number, number] | null = null;
        for (const r of [0, 1, 2]) for (const c of ORDER) if (!spot && !taken.has(`${r}:${c}`)) spot = [r, c];
        if (!spot) return l;
        return {
          ...l,
          units: l.units.map((u) => (u.uid === mount.uid ? { ...u, mountOf: undefined, row: spot![0], col: spot![1] } : u)),
        };
      }
      const rider = l.units.find((u) => u.uid === riderUid)!;
      return {
        ...l,
        units: l.units.map((u) =>
          u.uid === partnerUid ? { ...u, mountOf: riderUid, row: rider.row, col: rider.col, carry: false } : u,
        ),
      };
    });
  };

  const sel = lineup.units.find((u) => u.uid === selected) ?? null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast("Share link copied.");
    } catch {
      setToast("Couldn't copy. Use the creator card dialog.");
    }
  };

  const addBlessing = () => {
    if (!blessing) return;
    update((l) => ({ ...l, bonus: { ...l.bonus, [blessing]: (l.bonus[blessing] ?? 0) + 1 } }));
    setBlessing("");
  };

  // ---- Positioning, fill and layers (on the board toolbar) ----------------
  const lineupRef = useRef(lineup);
  lineupRef.current = lineup;
  const [report, setReport] = useState<{ r: RepositionReport; prev: Lineup } | null>(null);
  const bestPositions = async (start: Lineup, auto = false) => {
    if (start.units.length < 2 || posBusy) return;
    setPosBusy(auto ? "Auto-positioning…" : "Testing…");
    const r = await reposition(start, {
      light: auto,
      onProgress: (msg) => setPosBusy(msg),
    });
    setPosBusy(undefined);
    if (!r) return;
    // Only apply if the board hasn't changed meanwhile.
    const unchanged = lineupRef.current === start;
    const applied = r.applied && unchanged;
    if (applied) setLineup(r.lineup);
    if (!auto || applied) {
      setReport({
        r: applied || !r.applied ? r : { ...r, applied: false, reason: "Your board changed while testing, so nothing was applied. Run it again." },
        prev: start,
      });
    }
    const notes = exposureNotes(r.lineup);
    if (notes.length && !auto) setToast(`Weak spot: ${notes.join(" ")}`);
  };

  const fill = () => {
    const next = fillBoard(lineup);
    if (!next) return;
    setLineup(next);
    setSelected(null);
    setToast(`Filled to capacity ${lineup.level}: power ${score.power} → ${scoreLineup(next).power}.`);
  };

  // Auto-position: re-optimize a moment after the heroes change (not when only positions change).
  const [autoPos, setAutoPos] = useState(false);
  useEffect(() => {
    try { setAutoPos(localStorage.getItem("ll-autopos") === "1"); } catch {}
  }, []);
  const compKey = lineup.units
    .map((u) => `${u.heroId}${u.star}${u.crystal ?? ""}${u.carry ? "*" : ""}${u.mountOf ? "m" : ""}`)
    .sort()
    .join(",") + `|${lineup.level}`;
  useEffect(() => {
    if (!autoPos || !loaded || lineup.units.length < 2) return;
    const t = setTimeout(() => { void bestPositions(lineupRef.current, true); }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compKey, autoPos, loaded]);

  const [layer, setLayer] = useState<LayerKind>("none");
  const layerData = useMemo(
    () => (layer === "none" || deferred.units.length < 2 ? null : boardLayers(deferred, topOpponents(deferred.level))),
    [layer, deferred],
  );
  const layerInfo = LAYERS.find((x) => x.id === layer)!;

  // ---- Evolution: capacity +1 / −1 keeping the board ----------------------
  const [evo, setEvo] = useState<Evolution | null>(null);
  const [evoBusy, setEvoBusy] = useState<string | undefined>();
  const [history, setHistory] = useState<Lineup[]>([]);
  // Pinned lineup: its evolution path (capacity 3–11) makes ±1 consistent both ways.
  const [pin, setPin] = useState<{ lineup: Lineup; path: EvolutionPath | null } | null>(null);
  const [pinBusy, setPinBusy] = useState<string | undefined>();
  const pinRun = useRef(0);
  const pinRef = useRef<EvolutionPath | null>(null);
  const mapPath = async (l: Lineup): Promise<EvolutionPath | null> => {
    const id = ++pinRun.current;
    pinRef.current = null;
    setPin({ lineup: l, path: null });
    const path = await buildEvolutionPath(l, { onProgress: (m) => setPinBusy(m), isCancelled: () => pinRun.current !== id });
    if (pinRun.current !== id) return null;
    setPinBusy(undefined);
    pinRef.current = path;
    setPin({ lineup: l, path });
    return path;
  };
  const pinBoard = (l: Lineup, note = true) => {
    try { localStorage.setItem("ll-pin", encodeLineup(l)); } catch {}
    void mapPath(l);
    if (note) setToast("Pinned. Mapping its evolution path for capacity 3–11…");
  };
  const pinCurrent = () => pinBoard(lineupRef.current);
  // A board's identity for path matching: which heroes, stars, crystals and mount pairs — not tiles,
  // so Auto-position moving heroes around doesn't count as leaving the path.
  const boardKey = (l: Lineup) => {
    const hero = new Map(l.units.map((u) => [u.uid, u.heroId]));
    return l.units
      .map((u) => `${u.heroId}*${u.star}${u.crystal ?? ""}${u.mountOf ? `>${hero.get(u.mountOf)}` : ""}`)
      .sort()
      .join("|");
  };
  const onPath = (path: EvolutionPath, l: Lineup) => Object.values(path.boards).some((b) => boardKey(b) === boardKey(l));
  const unpin = () => {
    pinRun.current++;
    setPin(null);
    setPinBusy(undefined);
    try { localStorage.removeItem("ll-pin"); } catch {}
    setEvo((e) => (e?.dir === "path" ? null : e));
  };
  useEffect(() => {
    if (!loaded) return;
    try {
      const code = localStorage.getItem("ll-pin");
      const l = code ? decodeLineup(code) : null;
      if (l) void mapPath(l);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  const jumpTo = (capacity: number, pathArg?: EvolutionPath | null) => {
    const path = pathArg ?? pinRef.current;
    const board = path?.boards[capacity];
    if (!board || !path) return false;
    const now = lineupRef.current;
    if (now.units.length !== board.units.length || now.level !== capacity || encodeLineup(now) !== encodeLineup(board)) {
      setHistory((h) => [...h, now]);
      setLineup({ ...board, title: now.title, commander: now.commander });
    }
    setSelected(null);
    setEvo({ dir: "path", path, capacity });
    return true;
  };

  const evolve = async (dir: "up" | "down", from?: Lineup, explore = false) => {
    const start = from ?? lineupRef.current;
    // With a pin, ±1 follows its path (unless exploring alternatives). If the board has left the
    // path (loaded another lineup, edited it, used an alternative), pin the current board first.
    if (!explore && pin) {
      let path = pinRef.current;
      if (!path || !onPath(path, start)) {
        try { localStorage.setItem("ll-pin", encodeLineup(start)); } catch {}
        setToast("Your board changed since pinning, so it's pinned now and its path is being mapped…");
        path = await mapPath(start);
      }
      const cur = Math.max(start.level, start.units.length);
      if (path && jumpTo(dir === "up" ? cur + 1 : Math.max(3, Math.min(cur, start.units.length) - 1), path)) return;
    }
    if (evoBusy || start.units.length < (dir === "up" ? 1 : 2)) return;
    setEvo({ dir, plan: null } as Evolution);
    setEvoBusy("Working…");
    const onProgress = (m: string) => setEvoBusy(m);
    if (dir === "up") {
      const plan = await planNextCapacity(start, { onProgress });
      setEvoBusy(undefined);
      if (!plan) return;
      const top = plan.options[0];
      if (top && lineupRef.current === start) {
        const label = top.kind === "add" ? `Add ${top.add.name}` : `Add ${top.add.name}, swap ${top.swapOut!.name} → ${top.swapIn!.name}`;
        setHistory((h) => [...h, start]);
        setLineup({ ...top.lineup, level: plan.capacity });
        setSelected(null);
        setEvo({ dir, plan, applied: label });
      } else {
        setEvo({ dir, plan });
        if (!plan.options.length) setToast(`The board already has ${start.units.length} heroes; capacity 11 is the most.`);
      }
    } else {
      const plan = await planPrevCapacity(start, { onProgress });
      setEvoBusy(undefined);
      if (!plan) return;
      const top = plan.options[0];
      if (top && lineupRef.current === start) {
        setHistory((h) => [...h, start]);
        setLineup(top.lineup);
        setSelected(null);
        const parts = [
          ...plan.replaced.map((r) => `${r.out.name} → ${r.in.name}`),
          ...(top.removed.length ? [`drop ${top.removed.map((h) => h.name).join(", ")}`] : []),
        ];
        setEvo({ dir, plan, applied: top.removed.length ? `Drop ${top.removed.map((h) => h.name).join(", ")}` : "Keep every hero" });
        if (parts.length) setToast(`Capacity ${plan.capacity}: ${parts.join("; ")}.`);
      } else setEvo({ dir, plan });
    }
  };

  const levelSelect = (
    <label className="flex items-center gap-1.5 text-sm">
      <span className="text-muted">Capacity</span>
      <select
        value={lineup.level}
        onChange={(e) => {
          const v = +e.target.value;
          if (pinRef.current && onPath(pinRef.current, lineup) && jumpTo(v)) return;
          const full = lineup.units.length >= lineup.level;
          if (v === lineup.level + 1 && full && lineup.units.length > 0) { void evolve("up"); return; }
          if (v === lineup.level - 1 && full && lineup.units.length > 1) { void evolve("down"); return; }
          update((l) => ({ ...l, level: v }));
        }}
        className="rounded-md border border-line bg-panel-2 px-2 py-1.5"
      >
        {Array.from({ length: 9 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );

  return (
    <div className="mx-auto flex min-h-screen max-w-[1400px] flex-col gap-3 p-3 lg:p-4">
      <header className="sticky top-0 z-20 -mx-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-ink/95 px-3 py-2 backdrop-blur lg:-mx-4 lg:px-4">
        <div className="flex items-center gap-2.5">
          <div className="hex flex h-9 w-9 items-center justify-center bg-gold font-display text-sm font-black text-gold-ink" aria-hidden="true">LL</div>
          <div className="hidden sm:block">
            <p className="font-display text-lg font-black leading-none">Lineup Lab</p>
            <p className="text-xs text-muted">Magic Chess: Go Go · S8</p>
          </div>
        </div>
        <nav aria-label="Sections" className="flex rounded-lg bg-panel p-1">
          {([
            ["build", "Build"],
            ["best", "Best lineups"],
            ["battle", "Battle"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === id ? "bg-gold text-gold-ink" : "text-muted hover:text-text"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {levelSelect}
          <button onClick={copyLink} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold">Share</button>
          <button onClick={() => setModal("export")} className="rounded-lg bg-gold px-3 py-1.5 text-sm font-bold text-gold-ink">Creator card</button>
        </div>
      </header>

      {tab === "build" && (
        <main className="grid flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-3">
            <section className="rounded-2xl border border-line bg-panel p-3" aria-label="Board">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <label className="sr-only" htmlFor="title">Lineup name</label>
                <input
                  id="title"
                  value={lineup.title}
                  onChange={(e) => update((l) => ({ ...l, title: e.target.value.slice(0, 60) }))}
                  className="min-w-0 flex-1 rounded-lg border border-line bg-panel-2 px-3 py-1.5 font-display font-bold sm:max-w-xs"
                />
                <span className={`rounded-md px-2 py-1 text-xs font-semibold ${lineup.units.length > lineup.level ? "bg-red-500/20 text-red-200" : "bg-panel-2 text-muted"}`}>
                  {lineup.units.length}/{lineup.level} heroes
                </span>
                <button
                  onClick={() => {
                    if (lineup.units.length && !window.confirm("Clear the board?")) return;
                    setLineup((l) => ({ ...emptyLineup(), title: l.title, level: l.level, commander: l.commander }));
                    setSelected(null);
                  }}
                  className="ml-auto rounded-md border border-line px-2 py-1.5 text-xs text-muted hover:text-text"
                >
                  Clear
                </button>
              </div>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs" role="toolbar" aria-label="Board actions">
                <label className="flex items-center gap-1.5 rounded-md bg-panel-2 px-2 py-1.5 font-semibold" title="Re-optimize positions in simulated fights whenever your heroes change">
                  <input
                    type="checkbox"
                    checked={autoPos}
                    onChange={(e) => {
                      setAutoPos(e.target.checked);
                      try { localStorage.setItem("ll-autopos", e.target.checked ? "1" : "0"); } catch {}
                    }}
                  />
                  Auto-position
                </label>
                <button onClick={() => bestPositions(lineup)} disabled={!!posBusy} className="rounded-md bg-violet px-2.5 py-1.5 font-semibold text-white disabled:opacity-60">
                  {posBusy ?? "Best positions"}
                </button>
                <button onClick={fill} disabled={lineup.units.length >= lineup.level || !lineup.units.length} className="rounded-md border border-line px-2.5 py-1.5 font-semibold disabled:opacity-40">
                  Fill to {lineup.level}
                </button>
                <span className="flex items-center overflow-hidden rounded-md border border-gold/60" title="Evolve the board: capacity −1 drops the least useful hero, +1 adds the best new hero">
                  <button onClick={() => evolve("down")} disabled={!!evoBusy || lineup.units.length < 2 || (lineup.level <= 3 && lineup.units.length <= 3)} className="px-2.5 py-1.5 font-bold text-gold hover:bg-gold/10 disabled:opacity-40" aria-label="Capacity minus one">−1</button>
                  <span className="border-x border-gold/40 px-2 py-1.5 font-semibold">Evolve · cap {lineup.level}</span>
                  <button onClick={() => evolve("up")} disabled={!!evoBusy || lineup.units.length < 1 || (lineup.level >= 11 && lineup.units.length >= lineup.level)} className="px-2.5 py-1.5 font-bold text-gold hover:bg-gold/10 disabled:opacity-40" aria-label="Capacity plus one">+1</button>
                </span>
                {pin ? (
                  <span className="flex items-center gap-1 rounded-md bg-gold/15 px-2 py-1.5 font-semibold text-gold" title="Evolution follows this pinned lineup's path">
                    📌 {pinBusy ?? `Pinned · cap ${pin.path?.pinCapacity ?? pin.lineup.level}`}
                    {pin.path && (
                      <button onClick={() => setEvo({ dir: "path", path: pin.path!, capacity: Math.max(3, Math.min(11, lineup.level)) })} className="ml-1 underline">path</button>
                    )}
                    <button onClick={pinCurrent} className="ml-1 underline" title="Pin the current board instead">re-pin</button>
                    <button onClick={unpin} className="ml-1 underline">unpin</button>
                  </span>
                ) : (
                  <button onClick={pinCurrent} disabled={lineup.units.length < 2} className="rounded-md border border-gold/60 px-2.5 py-1.5 font-semibold text-gold disabled:opacity-40" title="Pin this lineup: evolution then follows its path, so down and back up returns here">
                    📌 Pin
                  </button>
                )}
                <label className="ml-auto flex items-center gap-1.5">
                  <span className="text-muted">Layer</span>
                  <select value={layer} onChange={(e) => setLayer(e.target.value as LayerKind)} className="rounded-md border border-line bg-panel-2 px-2 py-1">
                    {LAYERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                </label>
              </div>
              {layer !== "none" && (
                <p className="mb-2 text-[11px] text-muted">
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: layerInfo.color }} />
                  {layerInfo.hint}{layer !== "wind" && " — averaged over fights against the 6 strongest boards (both sides)."}
                </p>
              )}
              <SynergyStrip active={score.active} />
              <Board
                units={lineup.units}
                selectedUid={selected}
                targetTile={target}
                mechaUid={mecha?.uid}
                onTileClick={onTileClick}
                onDropHero={(id, r, c) => addHero(id, [r, c])}
                onDropUnit={(uid, r, c) => moveUnit(uid, r, c)}
                heat={layer !== "none" && layerData ? { values: layerData[layer], color: layerInfo.color } : undefined}
                summon={summonUnit(lineup)}
              />
              {summonUnit(lineup) && (
                <label className="mt-2 flex items-center justify-center gap-2 text-[11px] text-muted">
                  Echomancer 2 keeps a grown 2★ Chrono Wanderer (random each match, no capacity slot):
                  <select
                    value={lineup.wanderer ?? TYPICAL_WANDERER}
                    onChange={(e) => setLineup({ ...lineup, wanderer: e.target.value })}
                    className="rounded border border-line bg-panel-2 px-1.5 py-0.5 text-text"
                  >
                    {CHRONO_WANDERERS.map((id) => <option key={id} value={id}>{HERO_BY_ID[id].name}</option>)}
                  </select>
                </label>
              )}
              <p className="mt-2 text-center text-[11px] text-muted">
                Click a hero below to add · drag or click to move · click a hero on the board for settings ·
                ★ carry · ✦ Lightstick · ⬢ Mech Platform · ◆ crystal
              </p>
            </section>

            {evo && (
              <EvolutionPanel
                evo={evo}
                busy={evoBusy}
                canUndo={history.length > 0}
                onApply={(l, label) => {
                  setLineup(l);
                  setSelected(null);
                  setEvo((e) => (e ? ({ ...e, applied: label } as Evolution) : e));
                }}
                onUndo={() => {
                  const prev = history[history.length - 1];
                  if (!prev) return;
                  setHistory((h) => h.slice(0, -1));
                  setLineup(prev);
                  setEvo(null);
                }}
                onClose={() => setEvo(null)}
                onJump={(c) => { jumpTo(c); }}
                onExplore={(d) => { void evolve(d, undefined, true); }}
              />
            )}

            {report && (
              <PositionReport
                report={report.r}
                onUndo={() => { setLineup(report.prev); setReport(null); }}
                onClose={() => setReport(null)}
              />
            )}

            {sel && (
              <Inspector
                unit={sel}
                units={lineup.units}
                score={score.units.find((u) => u.uid === sel.uid)}
                onChange={(p) => patchUnit(sel.uid, p)}
                onRemove={() => removeUnit(sel.uid)}
                onPair={(partner) => pair(sel.uid, partner)}
                onClose={() => setSelected(null)}
              />
            )}

            <GalleryTable
              level={lineup.level}
              usedIds={usedIds}
              active={score.active}
              hints={hints}
              onPick={(id) => addHero(id)}
            />

            <details className="rounded-2xl border border-line bg-panel p-3">
              <summary className="cursor-pointer font-display text-sm font-bold uppercase tracking-wider text-muted">
                Blessings, commander & options
              </summary>
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="sr-only" htmlFor="bless">Add +1 to a synergy</label>
                  <select id="bless" value={blessing} onChange={(e) => setBlessing(e.target.value)} className="rounded-md border border-line bg-panel-2 px-2 py-1.5">
                    <option value="">+1 to a synergy (blessing)…</option>
                    {SYNERGIES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                  </select>
                  <button onClick={addBlessing} disabled={!blessing} className="rounded-md bg-panel-2 px-3 py-1.5 font-semibold disabled:opacity-50">Add</button>
                  {Object.entries(lineup.bonus).filter(([, n]) => n > 0).map(([k, n]) => (
                    <button
                      key={k}
                      onClick={() => update((l) => {
                        const b = { ...l.bonus };
                        if (b[k] > 1) b[k] -= 1; else delete b[k];
                        return { ...l, bonus: b };
                      })}
                      className="rounded-full bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-200"
                      aria-label={`Remove one ${k} blessing`}
                    >
                      {k} +{n} ✕
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={lineup.lightstickCounts}
                    onChange={(e) => update((l) => ({ ...l, lightstickCounts: e.target.checked }))}
                  />
                  The Lightstick holder counts as a Starbelle (check in-game; unconfirmed for Season 8)
                </label>
                <CommanderPanel lineup={lineup} onChange={(commander) => update((l) => ({ ...l, commander }))} />
              </div>
            </details>
          </div>

          <aside className="flex flex-col gap-3">
            <ScorePanel score={score} level={lineup.level} onHowItWorks={() => setModal("how")} />
            <AnalysisPanel lineup={lineup} onOpenBattle={() => setTab("battle")} />
            <SuggestPanel
              stale={staleMoves}
              moves={allMoves.slice(0, 6)}
              full={boardFull}
              level={lineup.level}
              canFill={lineup.units.length < lineup.level && lineup.units.length > 0}
              onApply={(m) => {
                if (staleMoves) return;
                update((l) => applyMove(l, m));
                setToast(m.kind === "swap" ? `Swapped ${m.out?.name} for ${m.hero.name} (+${m.delta}).` : `Added ${m.hero.name} (+${m.delta}).`);
              }}
              onArrange={() => {
                const before = score.power;
                const next = autoArrange(lineup);
                setLineup(next);
                setSelected(null);
                const after = scoreLineup(next).power;
                setToast(after > before ? `Rearranged: power ${before} → ${after}.` : "Already the best arrangement found.");
              }}
              positionBusy={posBusy}
            onFill={fill}
            />
            <ItemSuggestions lineup={lineup} />
            <ThreeStarList lineup={lineup} />
            <SynergyPanel active={score.active} />
          </aside>
        </main>
      )}

      {tab === "best" && (
        <main className="flex-1">
          <BestLineups
            level={lineup.level}
            mine={lineup}
            onLoad={(l) => {
              // The lineup you pick becomes the evolution reference.
              pinBoard({ ...l, level: lineup.level, commander: lineup.commander }, false);
              setLineup((prev) => ({ ...l, level: prev.level, commander: prev.commander }));
              setSelected(null);
              setTab("build");
              setToast(`Loaded and pinned ${l.title}: −1 / +1 now follow its path.`);
            }}
            onBattle={(f) => {
              setOpponentId(f.id);
              setTab("battle");
            }}
          />
        </main>
      )}

      {tab === "battle" && (
        <main className="flex-1">
          <BattleView mine={lineup} opponentId={opponentId} setOpponentId={setOpponentId} />
        </main>
      )}

      <footer className="pb-2 pt-4 text-center text-xs text-muted">
        Fan-made tool, not affiliated with Moonton. Hero stats and synergies from the game client (patch 8.1). Fights
        are simulated with stated assumptions; test your top picks in a custom room.{" "}
        <button onClick={() => setModal("how")} className="underline underline-offset-2">How it works</button>
      </footer>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 z-30 w-[min(92vw,560px)] -translate-x-1/2 rounded-lg bg-panel-2 px-4 py-2 text-sm shadow-lg ring-1 ring-line">
          {toast}
        </div>
      )}

      {modal === "how" && <HowItWorks onClose={() => setModal(null)} />}
      {modal === "export" && (
        <ExportModal lineup={lineup} score={score} shareUrl={shareUrl} onClose={() => setModal(null)} />
      )}
    </div>
  );
}

