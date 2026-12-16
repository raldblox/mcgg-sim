import data from "../data/s8/field.json";
import { duel, tournament, type FieldBoard, type Ranked } from "./meta";
import { scoreLineup, type Lineup } from "./score";
import { decodeLineup } from "./share";

// Precomputed collections (npm run field): boards per capacity plus their round-robin records,
// so the app opens instantly and only has to fight your own board against them.
type Raw = { focus: string; code: string; w?: number; d?: number; l?: number; beats?: string[]; losesTo?: string[]; r?: "low" };
const RAW = data as Record<string, Raw[]>;
const cache = new Map<number, Ranked[]>();

export const FIELD_LEVELS = Object.keys(RAW).map(Number).sort((a, b) => a - b);

const clampLevel = (level: number) =>
  Math.max(FIELD_LEVELS[0], Math.min(FIELD_LEVELS[FIELD_LEVELS.length - 1], level));

/** The ranked collection for a capacity (clamped to the precomputed capacities). */
export function rankedFor(level: number): Ranked[] {
  const lv = clampLevel(level);
  const hit = cache.get(lv);
  if (hit) return hit;
  const raw = RAW[lv] ?? [];
  let ranked: Ranked[] = raw
    .map((b, i): Ranked | null => {
      const lineup = decodeLineup(b.code);
      if (!lineup) return null;
      const games = (b.w ?? 0) + (b.d ?? 0) + (b.l ?? 0);
      return {
        id: `${lv}-${i}-${b.focus}`, focus: b.focus, lineup,
        power: scoreLineup(lineup).power,
        record: { wins: b.w ?? 0, draws: b.d ?? 0, losses: b.l ?? 0, games },
        winRate: games ? ((b.w ?? 0) + (b.d ?? 0) / 2) / games : 0,
        beats: b.beats ?? [], losesTo: b.losesTo ?? [],
        ...(b.r ? { roll: b.r } : {}),
      };
    })
    .filter((b): b is Ranked => !!b);
  // Older data without records: rank it here once.
  if (ranked.length && !ranked.some((r) => r.record.games)) ranked = tournament(ranked);
  cache.set(lv, ranked);
  return ranked;
}

/** The boards of the collection for a capacity. */
export function fieldFor(level: number): FieldBoard[] {
  return rankedFor(level);
}

/** The strongest boards in the collection, used as sparring partners. */
export function topOpponents(level: number, n = 6): FieldBoard[] {
  return rankedFor(level).slice(0, n);
}

/**
 * Add your board to a ranked collection: it fights every board (both sides) and every record is
 * updated, then everything is re-sorted. Yields to the page so long collections stay responsive.
 */
export async function rankWithMine(
  ranked: Ranked[],
  mine: Lineup,
  onProgress?: (done: number, total: number) => void,
  isCancelled?: () => boolean,
): Promise<Ranked[] | null> {
  const rows = ranked.map((r) => ({ ...r, record: { ...r.record }, beats: [...r.beats], losesTo: [...r.losesTo] }));
  const me: Ranked = {
    id: "mine", focus: "Your board", lineup: mine, power: scoreLineup(mine).power,
    record: { wins: 0, draws: 0, losses: 0, games: 0 }, winRate: 0, beats: [], losesTo: [],
  };
  for (let i = 0; i < rows.length; i++) {
    if (isCancelled?.()) return null;
    const r = rows[i];
    const { score } = duel(mine, r.lineup);
    const myWins = Math.floor(score), draws = score % 1 ? 1 : 0, theirWins = 2 - myWins - draws;
    me.record.wins += myWins; me.record.draws += draws; me.record.losses += theirWins; me.record.games += 2;
    r.record.wins += theirWins; r.record.draws += draws; r.record.losses += myWins; r.record.games += 2;
    if (score > 1) { me.beats.push(r.focus); r.losesTo.push("Your board"); }
    else if (score < 1) { me.losesTo.push(r.focus); r.beats.push("Your board"); }
    if (i % 8 === 0) {
      onProgress?.(i + 1, rows.length);
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  const all = [me, ...rows].map((r) => ({
    ...r,
    winRate: r.record.games ? (r.record.wins + r.record.draws / 2) / r.record.games : 0,
  }));
  return all.sort((a, b) => b.winRate - a.winRate || b.power - a.power);
}
