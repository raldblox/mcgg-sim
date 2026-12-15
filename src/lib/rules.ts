// Season 8 economy and round rules.
// Checked against the in-game Encyclopedia on 2026-12-15 (identical to mcggdb):
// shop odds, copies per hero, level-up cost (EXP, bought 1 Gold : 1 EXP, +2 EXP per round),
// and commander damage (round base damage + total star levels of surviving enemy units).
// NOT yet seen in game (Gold tab not captured): base gold per stage, interest, streaks.
// Starting HP isn't shown anywhere in the Encyclopedia.

/** Shop odds (%) for each cost at each player level. 7-Gold Alpha is never in the shop. */
export const SHOP_ODDS: Record<number, Record<number, number>> = {
  3: { 1: 60, 2: 30, 3: 10, 4: 0, 5: 0 },
  4: { 1: 50, 2: 35, 3: 15, 4: 0, 5: 0 },
  5: { 1: 34, 2: 35, 3: 30, 4: 1, 5: 0 },
  6: { 1: 25, 2: 30, 3: 40, 4: 5, 5: 0 },
  7: { 1: 19, 2: 28, 3: 42, 4: 10, 5: 1 },
  8: { 1: 16, 2: 26, 3: 35, 4: 18, 5: 5 },
  9: { 1: 13, 2: 22, 3: 25, 4: 26, 5: 14 },
  10: { 1: 6, 2: 12, 3: 22, 4: 35, 5: 25 },
};

export function shopOdds(level: number, cost: number): number {
  const l = Math.max(3, Math.min(10, level));
  return SHOP_ODDS[l]?.[cost] ?? 0;
}

/** Copies of each hero in the shared pool, by cost. */
export const POOL_COPIES: Record<number, number> = { 1: 25, 2: 21, 3: 18, 4: 14, 5: 9, 7: 3 };

/** EXP needed to reach each level (start at level 3). */
export const EXP_TO_REACH: Record<number, number> = { 4: 3, 5: 8, 6: 20, 7: 32, 8: 40, 9: 54, 10: 74 };

export const ECONOMY = {
  startLevel: 3,
  startGold: 2,
  baseGold: 5,
  /** Extra base gold from stage III, IV and V. */
  stageBonus: { 3: 1, 4: 2, 5: 3 } as Record<number, number>,
  interestPer10: 2,
  interestCap: 4,
  winGold: 1,
  streakSteps: [1, 1, 2, 3],
  freeExp: 2,
  expCost: 4, // gold for 4 EXP
  expPerBuy: 4,
  refreshCost: 2,
  shopSize: 5,
};

/** Base damage when you lose a round, by stage and round. Add the star levels of surviving enemy units. */
export function baseDamage(stage: number, round: number): number {
  if (stage <= 1) return 3;
  if (stage === 2) return round <= 4 ? 5 : 6;
  if (stage === 3) return round <= 3 ? 7 : 11;
  if (stage === 4) return round <= 3 ? 13 : 14;
  return 15;
}

/** Chance (0..1) that one shop slot shows a specific hero, ignoring copies others hold. */
export function slotChance(level: number, cost: number, heroesOfCost: number): number {
  if (!heroesOfCost) return 0;
  return shopOdds(level, cost) / 100 / heroesOfCost;
}

/** Highest hero cost the shop can offer at this level. */
export function maxShopCost(level: number): number {
  return Math.max(...[1, 2, 3, 4, 5].filter((c) => shopOdds(level, c) > 0));
}

/**
 * How many 4- and 5-Gold heroes a board can realistically hold at this capacity, from the shop
 * odds above (a hero type at ~1% odds is out of reach; each tier of odds allows about one more).
 * Used by the optimizer so suggested boards are ones you can actually assemble.
 */
export function rarityCaps(capacity: number): Record<number, number> {
  const c = Math.max(3, Math.min(11, capacity));
  const four = [0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6][c];
  const five = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3][c];
  return { 4: four, 5: five };
}
