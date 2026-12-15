import { HERO_BY_ID } from "./heroes";
import type { Lineup } from "./score";

// Commanders change your economy or the fight, but the score measures synergy
// value only, so a commander never changes power. The app shows its effect and
// how well the board suits it, separately from the score.
//
// Share links store commander INDICES into this list: append new commanders at
// the end, never reorder or remove (same rule as HEROES).

export type CommanderStyle = "economy";

export type CommanderSkill = {
  level: number; // commander skill level
  unlock: string; // how it's unlocked
  text: string;
};

export type Commander = {
  id: string;
  name: string;
  style: CommanderStyle;
  skills: CommanderSkill[];
  /** Extra gold per round result at each skill level, for the summary line. */
  gold: Record<number, { win: number; loss: number }>;
  source: string;
};

export const COMMANDERS: Commander[] = [
  {
    id: "chou",
    name: "Chou",
    style: "economy",
    skills: [
      { level: 1, unlock: "Default", text: "+2 Gold after a win." },
      { level: 2, unlock: "600 commander EXP", text: "Also +2 Gold after a loss." },
    ],
    gold: { 1: { win: 2, loss: 0 }, 2: { win: 2, loss: 2 } },
    source: "Checked in game by the owner, December 2026",
  },
];

export const COMMANDER_BY_ID: Record<string, Commander> = Object.fromEntries(
  COMMANDERS.map((c) => [c.id, c]),
);

export const commanderIndex = (id: string) => COMMANDERS.findIndex((c) => c.id === id);

export type CommanderFit = {
  verdict: "good" | "ok" | "weak";
  /** Board capacity this lineup needs (mounts count toward capacity). */
  needsLevel: number;
  reasons: string[];
};

/**
 * How well a lineup suits the selected commander. A plain heuristic from the
 * board's shape (level needed, gold cost, 3-star count), not a simulation.
 */
export function commanderFit(l: Lineup): CommanderFit | null {
  const c = l.commander ? COMMANDER_BY_ID[l.commander.id] : undefined;
  if (!c) return null;
  const heroes = l.units.map((u) => ({ u, h: HERO_BY_ID[u.heroId] })).filter((x) => x.h);
  const needsLevel = Math.max(1, heroes.length);
  const highCost = heroes.filter((x) => x.h.cost >= 4 && !x.h.special).length;
  const cheap3 = heroes.filter((x) => x.u.star === 3 && x.h.cost <= 2).length;
  const reasons: string[] = [];

  if (c.style === "economy") {
    let points = 0;
    if (needsLevel >= 9) {
      points += 2;
      reasons.push(`Needs capacity ${needsLevel}: the extra gold pays for the EXP.`);
    } else if (needsLevel >= 8) {
      points += 1;
      reasons.push(`Needs capacity ${needsLevel}: the extra gold helps you get there on time.`);
    } else if (heroes.length > 0) {
      reasons.push(`Only needs capacity ${needsLevel}, so banked gold matters less.`);
    }
    if (highCost >= 3) {
      points += 1;
      reasons.push(`${highCost} heroes cost 4 Gold or more; they show up more at high capacity.`);
    }
    if (cheap3 >= 2) {
      points -= 1;
      reasons.push(`${cheap3} cheap heroes at 3★ suggest a reroll board, which spends gold early instead of saving it.`);
    }
    const verdict = points >= 2 ? "good" : points >= 1 ? "ok" : "weak";
    return { verdict, needsLevel, reasons };
  }
  return { verdict: "ok", needsLevel, reasons };
}

/** One-line summary of the commander's gold effect at its skill level. */
export function commanderSummary(id: string, level: number): string {
  const c = COMMANDER_BY_ID[id];
  if (!c) return "";
  const g = c.gold[level] ?? c.gold[1];
  const parts = [];
  if (g.win) parts.push(`+${g.win} Gold per win`);
  if (g.loss) parts.push(`+${g.loss} Gold per loss`);
  return parts.join(", ");
}
