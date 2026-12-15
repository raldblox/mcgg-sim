import { HERO_BY_ID, heroRange } from "./heroes";
import { unitBase, type Lineup, type Unit } from "./score";

/** Rows a hero may stand in: range 3+ never in front, melee never at the back. */
export function allowedRows(u: Unit): number[] {
  const range = heroRange(u.heroId) ?? (HERO_BY_ID[u.heroId].traits.includes("Mage") ? 4 : 1);
  if (range >= 3) return [1, 2];
  if (range <= 1) return [0, 1];
  return [0, 1, 2];
}

const rangeOf = (u: Unit) => heroRange(u.heroId) ?? (HERO_BY_ID[u.heroId].traits.includes("Mage") ? 4 : 1);

/**
 * Formation rules a sensible player follows (exception: mounted riders) (owner feedback): ranged carries stand in the back row;
 * ranged heroes fill the back row first and only overflow into the middle row; melee heroes fill the
 * front row first and only overflow into the middle row. The optimizer then only chooses columns.
 */
export function isLegal(l: Lineup): boolean {
  const f = l.units.filter((u) => !u.mountOf);
  if (!f.every((u) => allowedRows(u).includes(u.row))) return false;
  const ranged = f.filter((u) => rangeOf(u) >= 3);
  const melee = f.filter((u) => rangeOf(u) <= 1);
  const core = coreRanged(l);
  if (ranged.some((u) => (u.carry || core.has(u.uid)) && u.row !== 2)) return false;
  // Middle-row ranged heroes count as overflow unless they are a mounted Frostrider rider
  // (it carries 80% of its mount's HP). No other exceptions: core damage stays at the back.
  const riders = new Set(l.units.filter((u) => u.mountOf).map((u) => u.mountOf));
  const midRanged = ranged.filter((u) => u.row === 1 && !riders.has(u.uid));
  if (midRanged.length > Math.max(0, ranged.length - 7)) return false;
  if (melee.filter((u) => u.row === 1).length > Math.max(0, melee.length - 7)) return false;
  return true;
}


/** The board's core damage: ★ carries plus its three strongest ranged heroes by real stats. */
export function coreRanged(l: Lineup): Set<string> {
  const f = l.units.filter((u) => !u.mountOf);
  const ranged = f.filter((u) => (heroRange(u.heroId) ?? 1) >= 3);
  const top = [...ranged].sort((a, b) => unitBase(b) - unitBase(a)).slice(0, 3);
  return new Set([...f.filter((u) => u.carry), ...top].map((u) => u.uid));
}
