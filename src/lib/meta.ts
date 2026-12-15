import { simulate, type BattleResult } from "./battle";
import { CRYSTAL_SYNERGIES, DEFAULT_CRYSTALS, fillCrystals, withCrystal } from "./crystal";
import { HEROES, HERO_BY_ID } from "./heroes";
import { optimize } from "./optimize";
import { maxShopCost, rarityCaps } from "./rules";
import { countSynergies, scoreLineup, unitBase, type Lineup } from "./score";
import { autoArrange } from "./suggest";
import { SYNERGIES, SYNERGY_BY_NAME } from "./synergies";

// The "field": one strong board built around each synergy, for a level. Boards are
// ranked by simulated fights against every other board in the field (both sides).

export type FieldBoard = { id: string; focus: string; lineup: Lineup };

/** Short name like "SPECTRE 6 · Mage 4" from the board's active synergies. */
export function boardName(l: Lineup): string {
  const act = countSynergies(l).filter((a) => a.tier && a.name !== "Chrono Wanderer");
  act.sort((a, b) => (b.tier!.n - a.tier!.n) || (b.count - a.count));
  return act.slice(0, 3).map((a) => `${a.name} ${a.tier!.n}`).join(" · ") || "No synergies";
}

export type BuildOpts = {
  locked?: string[];
  banned?: string[];
  maxCost?: number;
  star?: 1 | 2 | 3;
  crystals?: number;
  /** Realistic 4/5-Gold counts for the capacity (default on). */
  rarity?: boolean;
};

/** The strongest board at this capacity that runs the given synergy as high as it can go. */
export function archetype(level: number, synergy: string, opts: BuildOpts = {}): Lineup | null {
  const maxCost = opts.maxCost ?? maxShopCost(level);
  const star = opts.star ?? 2;
  const crystals = opts.crystals ?? DEFAULT_CRYSTALS;
  const caps = opts.rarity === false ? undefined : rarityCaps(level);
  const banned = new Set(opts.banned ?? []);
  // A crystal on the focus synergy counts as one more member (only for synergies a crystal can offer).
  const useCrystal = crystals > 0 && CRYSTAL_SYNERGIES.includes(synergy) ? 1 : 0;
  const syn = SYNERGY_BY_NAME[synergy];
  if (!syn) return null;
  const locked = [...new Set(opts.locked ?? [])];
  const costCount = (ids: string[], c: number) => ids.filter((id) => HERO_BY_ID[id].cost === c).length;
  const fits = (ids: string[], id: string) => {
    const c = HERO_BY_ID[id].cost;
    return !caps || !(c in caps) || costCount(ids, c) < caps[c];
  };
  // Members we may use, strongest first, respecting the rarity caps as we go.
  const ranked = HEROES
    .filter((h) => !h.special && h.cost <= maxCost && h.traits.includes(synergy) && !banned.has(h.id))
    .sort((a, b) =>
      unitBase({ uid: "x", heroId: b.id, star, row: 0, col: 0 }) -
      unitBase({ uid: "x", heroId: a.id, star, row: 0, col: 0 }));
  const usable: string[] = [];
  for (const h of ranked) if (fits([...locked, ...usable], h.id)) usable.push(h.id);
  const have = locked.filter((id) => HERO_BY_ID[id]?.traits.includes(synergy)).length;
  const room = level - locked.length + have;
  const target = [...syn.tiers].reverse().find((t) => t.n <= Math.min(room + useCrystal, usable.length + have + useCrystal));
  if (!target || target.n < 2) return null;
  const need = target.n - useCrystal;
  const lock = [...locked];
  for (const id of usable) {
    if (lock.filter((x) => HERO_BY_ID[x].traits.includes(synergy)).length >= need) break;
    if (!lock.includes(id)) lock.push(id);
  }
  const [top] = optimize({
    level, locked: lock.slice(0, level), banned: [...banned], bonus: {}, lightstickCounts: false,
    star, includeSpecial: false, maxCost, beam: 10, maxByCost: caps,
  });
  if (!top) return null;
  let l = top.lineup;
  const count = countSynergies(l).find((a) => a.name === synergy)?.count ?? 0;
  if (useCrystal && count < target.n) l = withCrystal(l, synergy) ?? l;
  l = fillCrystals(l, crystals);
  l = autoArrange({ ...l, title: "" });
  return { ...l, title: boardName(l) };
}

const heroKey = (l: Lineup) => l.units.filter((u) => !u.mountOf).map((u) => u.heroId);

/** True when two boards share all but at most one hero (near-duplicates). */
function similar(a: Lineup, b: Lineup): boolean {
  const A = new Set(heroKey(a));
  const B = heroKey(b);
  const shared = B.filter((id) => A.has(id)).length;
  return shared >= Math.max(A.size, B.length) - 1;
}

// Deterministic RNG for rerolls.
function rng(seed: number) {
  let x = seed >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * A collection of different boards for a capacity: for each synergy, its best board plus a
 * variant that avoids the first board's support heroes; near-duplicates are dropped.
 * `seed` rerolls the collection: support heroes are randomly held back so other ones get used.
 */
export function buildField(level: number, opts: FieldOpts = {}): FieldBoard[] {
  const out: FieldBoard[] = [];
  const gen = fieldSteps(level, opts, out);
  while (!gen.next().done) { /* run every step */ }
  return out;
}

export type FieldOpts = BuildOpts & { seed?: number; variants?: boolean | number };

/** Same as buildField, but yields to the page between synergies and reports progress. */
export async function buildFieldAsync(
  level: number,
  opts: FieldOpts = {},
  onProgress?: (done: number, total: number) => void,
  isCancelled?: () => boolean,
): Promise<FieldBoard[] | null> {
  const out: FieldBoard[] = [];
  const gen = fieldSteps(level, opts, out);
  const total = SYNERGIES.length;
  let i = 0;
  while (!gen.next().done) {
    if (isCancelled?.()) return null;
    onProgress?.(++i, total);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

function* fieldSteps(level: number, opts: FieldOpts, out: FieldBoard[]): Generator<void> {
  const rand = opts.seed ? rng(opts.seed) : null;
  const push = (focus: string, l: Lineup | null, tag = "") => {
    if (!l || l.units.length < Math.min(level, 2)) return;
    if (out.some((o) => similar(o.lineup, l))) return;
    out.push({ id: `${level}-${focus}${tag}-${out.length}`, focus, lineup: { ...l, level } });
  };
  const maxCost = opts.maxCost ?? maxShopCost(level);
  const caps = opts.rarity === false ? undefined : rarityCaps(level);
  const crystals = opts.crystals ?? DEFAULT_CRYSTALS;
  const rerollBans = (focus?: string) =>
    rand
      ? HEROES.filter((h) => !h.special && h.cost >= 2 && (!focus || !h.traits.includes(focus)) && rand() < 0.3).map((h) => h.id)
      : [];

  const [best] = optimize({
    level, locked: opts.locked ?? [], banned: [...(opts.banned ?? []), ...rerollBans()], bonus: {}, lightstickCounts: false,
    star: 2, includeSpecial: false, maxCost, beam: 12, crystals, maxByCost: caps,
  });
  if (best) {
    const l = autoArrange(best.lineup);
    push("Highest power", { ...l, title: boardName(l) });
  }
  yield;
  for (const s of SYNERGIES) {
    if (s.name === "Chrono Wanderer") continue;
    const banned = [...(opts.banned ?? []), ...rerollBans(s.name)];
    const first = archetype(level, s.name, { ...opts, banned });
    push(s.name, first);
    const nVariants = opts.variants === false ? 0 : typeof opts.variants === "number" ? opts.variants : 1;
    // Variants: each holds back the previous board's three strongest support (non-focus) heroes too,
    // so the collection explores other partners for the same synergy.
    let prev = first;
    const held: string[] = [];
    for (let v = 1; v <= nVariants && prev; v++) {
      held.push(...prev.units
        .filter((u) => !u.mountOf && !HERO_BY_ID[u.heroId].traits.includes(s.name) && !(opts.locked ?? []).includes(u.heroId))
        .sort((a, b) => unitBase(b) - unitBase(a))
        .slice(0, 3)
        .map((u) => u.heroId));
      prev = archetype(level, s.name, { ...opts, banned: [...banned, ...held] });
      push(s.name, prev, `-alt${v}`);
    }
    yield;
  }
}

export type Record_ = { wins: number; draws: number; losses: number; games: number };

export type Ranked = FieldBoard & {
  power: number;
  record: Record_;
  winRate: number; // 0..1, draws count half
  beats: string[]; // focus names
  losesTo: string[];
};

/** Fight a board against another from both sides; returns +1 per win, 0.5 per draw. */
export function duel(a: Lineup, b: Lineup): { score: number; results: BattleResult[] } {
  const r1 = simulate(a, b); // a is side 0
  const r2 = simulate(b, a); // a is side 1
  const pts = (r: BattleResult, me: 0 | 1) => (r.winner === me ? 1 : r.winner === null ? 0.5 : 0);
  return { score: pts(r1, 0) + pts(r2, 1), results: [r1, r2] };
}

/** Round robin with yields between rows, for big collections in the page. */
export async function tournamentAsync(
  field: FieldBoard[],
  onProgress?: (done: number, total: number) => void,
  isCancelled?: () => boolean,
): Promise<Ranked[] | null> {
  const gen = tournamentSteps(field);
  let r = gen.next();
  let i = 0;
  while (!r.done) {
    if (isCancelled?.()) return null;
    onProgress?.(++i, field.length);
    await new Promise((res) => setTimeout(res, 0));
    r = gen.next();
  }
  return r.value;
}

/** Round robin: every board fights every other board from both sides. */
export function tournament(field: FieldBoard[]): Ranked[] {
  const gen = tournamentSteps(field);
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

function* tournamentSteps(field: FieldBoard[]): Generator<void, Ranked[]> {
  const rec = field.map(() => ({ wins: 0, draws: 0, losses: 0, games: 0, beats: [] as string[], losesTo: [] as string[] }));
  for (let i = 0; i < field.length; i++) {
    for (let j = i + 1; j < field.length; j++) {
      const { score } = duel(field[i].lineup, field[j].lineup);
      const a = rec[i], b = rec[j];
      a.games += 2; b.games += 2;
      const aw = Math.floor(score), draws = score % 1 ? 1 : 0, bw = 2 - aw - draws;
      a.wins += aw; a.losses += bw; a.draws += draws;
      b.wins += bw; b.losses += aw; b.draws += draws;
      if (score > 1) { a.beats.push(field[j].focus); b.losesTo.push(field[i].focus); }
      else if (score < 1) { b.beats.push(field[i].focus); a.losesTo.push(field[j].focus); }
    }
    yield;
  }
  return field
    .map((f, i) => {
      const r = rec[i];
      return {
        ...f,
        power: scoreLineup(f.lineup).power,
        record: { wins: r.wins, draws: r.draws, losses: r.losses, games: r.games },
        winRate: r.games ? (r.wins + r.draws / 2) / r.games : 0,
        beats: r.beats,
        losesTo: r.losesTo,
      };
    })
    .sort((a, b) => b.winRate - a.winRate || b.power - a.power);
}

export type Analysis = {
  winRate: number;
  beats: string[];
  losesTo: string[];
  strengths: string[];
  weaknesses: string[];
  avgWinTime: number | null;
  frontHold: number | null; // average seconds the front row survives
  carrySurvival: number | null; // share of fights where every carry survives
  topDealer: { name: string; share: number } | null;
  fights: number;
};

/** Fight one board against the whole field and explain where it wins and loses. */
export function analyze(board: Lineup, field: FieldBoard[]): Analysis {
  let pts = 0, games = 0, winTime = 0, wins = 0;
  const beats: string[] = [], losesTo: string[] = [];
  const frontDeaths: number[] = [];
  let carryFights = 0, carryOk = 0;
  const dealt = new Map<string, number>();
  let totalDealt = 0;
  const key = board.units.map((u) => u.heroId).sort().join(",");

  for (const f of field) {
    if (f.lineup.units.map((u) => u.heroId).sort().join(",") === key) continue;
    const { score, results } = duel(board, f.lineup);
    pts += score;
    games += 2;
    if (score > 1) beats.push(f.focus);
    else if (score < 1) losesTo.push(f.focus);
    results.forEach((r, k) => {
      const me = k === 0 ? 0 : 1;
      if (r.winner === me) { wins++; winTime += r.time; }
      const mine = r.fighters.filter((x) => x.side === me);
      for (const x of mine) {
        if (x.row === 0) frontDeaths.push(x.diedAt ?? r.time);
        dealt.set(x.name, (dealt.get(x.name) ?? 0) + x.dealt);
        totalDealt += x.dealt;
      }
      const carries = mine.filter((x) => x.carry);
      if (carries.length) {
        carryFights++;
        if (carries.every((x) => x.alive)) carryOk++;
      }
    });
  }

  const winRate = games ? pts / games : 0;
  const avgWinTime = wins ? winTime / wins : null;
  const frontHold = frontDeaths.length ? frontDeaths.reduce((a, b) => a + b, 0) / frontDeaths.length : null;
  const carrySurvival = carryFights ? carryOk / carryFights : null;
  let topDealer: Analysis["topDealer"] = null;
  for (const [name, d] of dealt) if (!topDealer || d > topDealer.share) topDealer = { name, share: d };
  if (topDealer) topDealer = { name: topDealer.name, share: totalDealt ? topDealer.share / totalDealt : 0 };

  const strengths: string[] = [], weaknesses: string[] = [];
  if (winRate >= 0.65) strengths.push(`Beats most of the field (${Math.round(winRate * 100)}% of simulated fights).`);
  else if (winRate < 0.4) weaknesses.push(`Loses most simulated fights (${Math.round(winRate * 100)}% won).`);
  if (avgWinTime !== null && avgWinTime < 14) strengths.push(`Wins fast: about ${Math.round(avgWinTime)} s when it wins.`);
  if (avgWinTime !== null && avgWinTime > 26) weaknesses.push(`Slow to close fights (${Math.round(avgWinTime)} s): Battle Acceleration can swing them.`);
  if (frontHold !== null && frontHold >= 12) strengths.push(`Front line holds about ${Math.round(frontHold)} s.`);
  if (frontHold !== null && frontHold < 6) weaknesses.push(`Front line falls in about ${Math.round(frontHold)} s; carries get exposed early.`);
  if (carrySurvival !== null && carrySurvival >= 0.6) strengths.push(`Carries survive ${Math.round(carrySurvival * 100)}% of fights.`);
  if (carrySurvival !== null && carrySurvival < 0.25) weaknesses.push(`Carries rarely survive (${Math.round(carrySurvival * 100)}% of fights).`);
  if (topDealer && topDealer.share >= 0.4) weaknesses.push(`Relies on ${topDealer.name} for ${Math.round(topDealer.share * 100)}% of its damage: losing them loses the fight.`);
  else if (topDealer && topDealer.share < 0.22) strengths.push("Damage is spread across the board, so no single loss breaks it.");
  if (losesTo.length) weaknesses.push(`Struggles against ${[...new Set(losesTo)].slice(0, 4).join(", ")}.`);

  return { winRate, beats: [...new Set(beats)], losesTo: [...new Set(losesTo)], strengths, weaknesses, avgWinTime, frontHold, carrySurvival, topDealer, fights: games };
}
