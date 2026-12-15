import data from "../data/s8/field.json";
import { tournament, type FieldBoard } from "./meta";
import { decodeLineup } from "./share";

// Precomputed field (npm run field) so the app doesn't run the optimizer 20 times on load.
const RAW = data as Record<string, { focus: string; code: string }[]>;
const cache = new Map<number, FieldBoard[]>();

export const FIELD_LEVELS = Object.keys(RAW).map(Number).sort((a, b) => a - b);

/** The field for a level (clamped to the precomputed levels). */
export function fieldFor(level: number): FieldBoard[] {
  const lv = Math.max(FIELD_LEVELS[0], Math.min(FIELD_LEVELS[FIELD_LEVELS.length - 1], level));
  const hit = cache.get(lv);
  if (hit) return hit;
  const boards = (RAW[lv] ?? [])
    .map((b, i) => {
      const lineup = decodeLineup(b.code);
      return lineup ? { id: `${lv}-${i}-${b.focus}`, focus: b.focus, lineup } : null;
    })
    .filter((b): b is FieldBoard => !!b);
  cache.set(lv, boards);
  return boards;
}

const topCache = new Map<number, FieldBoard[]>();

/** The strongest boards in the field (by round robin), used as sparring partners. */
export function topOpponents(level: number, n = 6): FieldBoard[] {
  const lv = Math.max(FIELD_LEVELS[0], Math.min(FIELD_LEVELS[FIELD_LEVELS.length - 1], level));
  let top = topCache.get(lv);
  if (!top) {
    top = tournament(fieldFor(lv));
    topCache.set(lv, top);
  }
  return top.slice(0, n);
}
