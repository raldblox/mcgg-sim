import data from "../data/s8/hero-stats.json";
import { HEROES, HERO_BY_ID } from "./heroes";

// Real per-star stats from the in-game Hero Details pages (see src/data/s8/hero-stats.json).
// Heroes not captured yet get the median of captured heroes with the same cost, marked `estimated`.

type Raw = {
  hp: number[]; atk: number[]; as: number[]; range: number[]; mana0: number[]; mana: number[];
  skill: string; skillAttrs: Record<string, string[]>; cost: number;
  /** Skill rows that only apply at 3★ even though the table lists them at every star (e.g. Nana's Kirin). */
  threeStarOnly?: string[];
  model?: SkillModel;
};

/** How a skill lands, hand-mapped from the in-game skill text (src/data/s8/hero-stats.json). */
export type SkillModel = {
  shape: "single" | "splash" | "around" | "crowd" | "line" | "spread" | "all";
  r?: number; // area radius in tiles
  hits?: number; // damage instances per cast when the table value is per hit (Pharsa 4, Popol 18…)
  move?: "dive3" | "leap"; // dive3: first cast blinks to the furthest enemy within 3 tiles; leap: lands on the crowd
  reach?: number; // leap distance in tiles
  inRange?: boolean; // spread hits only enemies within attack range
  stun?: number;
};

export type HeroStats = {
  hp: number;
  atk: number; // Hybrid ATK (the game lists Physical and Magic ATK as the same number)
  as: number; // attacks per second
  range: number;
  mana0: number; // mana for the first cast
  mana: number; // mana for each later cast
  skillPct: number; // summed damage % of the skill's damage rows, of ATK
  skill?: string;
  estimated: boolean;
};

const RAW = (data as { heroes: Record<string, Raw> }).heroes;

// Skill-attribute rows that are damage as a % of ATK. Others (speed buffs, lifesteal,
// stun, shields, HP-based damage, damage increases) are effects, not hit damage.
// Passive / per-hit / per-second rows are ongoing effects, not damage per cast.
const NOT_DAMAGE = /basic|passive|per hit|per second|atk bonus|speed|lifesteal|increase|reduction|shield|restor|chance|stun|duration|hp-based|strikes|immunity|bonus based/i;
const IS_DAMAGE = /bonus|dmg|damage/i;

/** Skill damage per cast as % of ATK. Several damage rows are often separate or
 *  conditional parts of one skill, so the biggest row counts fully and the rest at half. */
export const SKILL_EXTRA_ROWS = 0.5;

function skillPct(attrs: Record<string, string[]>, star: number, threeStarOnly: string[] = [], hits = 1): number {
  const rows: number[] = [];
  for (const [label, vals] of Object.entries(attrs)) {
    if (!IS_DAMAGE.test(label) || NOT_DAMAGE.test(label)) continue;
    if (star < 3 && threeStarOnly.includes(label)) continue;
    const v = vals[star - 1];
    if (typeof v === "string" && v.trim().endsWith("%")) rows.push(parseFloat(v) || 0);
  }
  if (!rows.length) return 0;
  // Multi-hit skills: the table value is per hit (checked against the text), so count every hit.
  if (hits > 1) return rows[0] * hits;
  rows.sort((x, y) => y - x);
  return rows[0] + rows.slice(1).reduce((t, x) => t + x * SKILL_EXTRA_ROWS, 0);
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

function estimate(cost: number, star: number): Omit<HeroStats, "estimated" | "skill"> {
  const peers = Object.values(RAW).filter((r) => r.cost === Math.min(5, cost));
  const i = star - 1;
  const boost = cost === 7 ? 1.4 : 1; // Alpha (7 Gold) sits above the 5-Gold heroes
  return {
    hp: median(peers.map((p) => p.hp[i])) * boost,
    atk: median(peers.map((p) => p.atk[i])) * boost,
    as: median(peers.map((p) => p.as[i])),
    range: median(peers.map((p) => p.range[i])),
    mana0: median(peers.map((p) => p.mana0[i])),
    mana: median(peers.map((p) => p.mana[i])),
    skillPct: median(peers.map((p) => skillPct(p.skillAttrs, star))),
  };
}

const cache = new Map<string, HeroStats>();

export function heroStats(heroId: string, star: number): HeroStats {
  const key = `${heroId}:${star}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = RAW[heroId];
  const i = Math.max(1, Math.min(3, star)) - 1;
  const out: HeroStats = r
    ? {
        hp: r.hp[i], atk: r.atk[i], as: r.as[i], range: r.range[i], mana0: r.mana0[i], mana: r.mana[i],
        skillPct: skillPct(r.skillAttrs, i + 1, r.threeStarOnly, r.model?.hits), skill: r.skill, estimated: false,
      }
    : { ...estimate(HERO_BY_ID[heroId]?.cost ?? 1, i + 1), estimated: true };
  cache.set(key, out);
  return out;
}

export const MISSING_STATS = HEROES.filter((h) => !RAW[h.id]).map((h) => h.name);

export type SkillExtras = {
  shieldFlat: number; // flat shield on cast
  shieldPct: number; // shield as % of max HP on cast
  stun: number; // seconds of stun on the main target
};

/** Non-damage parts of a skill that the battle simulator models: self-shields and stuns. */
export function skillExtras(heroId: string, star: number): SkillExtras {
  const out: SkillExtras = { shieldFlat: 0, shieldPct: 0, stun: 0 };
  const r = RAW[heroId];
  if (!r) return out;
  const i = Math.max(1, Math.min(3, star)) - 1;
  for (const [label, vals] of Object.entries(r.skillAttrs)) {
    const v = vals[i];
    if (typeof v !== "string") continue;
    const n = parseFloat(v);
    if (!Number.isFinite(n)) continue;
    if (/shield/i.test(label) && !/bonus/i.test(label)) {
      if (v.includes("%")) out.shieldPct = Math.max(out.shieldPct, n);
      else out.shieldFlat = Math.max(out.shieldFlat, n);
    } else if (/stun/i.test(label)) {
      out.stun = Math.max(out.stun, n);
    }
  }
  return out;
}

/** The skill model for a hero (single-target with adjacent splash when unknown). */
export function skillModel(heroId: string): SkillModel {
  return RAW[heroId]?.model ?? { shape: "splash", r: 1 };
}
