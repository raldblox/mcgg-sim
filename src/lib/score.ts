import { HERO_BY_ID, damageType, type Hero } from "./heroes";
import { heroStats } from "./heroStats";
import { SYNERGIES, type Mod, type Tier } from "./synergies";

export const ROWS = 3;
export const COLS = 7;

export type Unit = {
  uid: string;
  heroId: string;
  star: 1 | 2 | 3;
  row: number; // 0 = front, 2 = back
  col: number; // 0..6
  carry?: boolean;
  lightstick?: boolean;
  mecha?: boolean;
  crystal?: string; // extra synergy from a Magic Crystal or blessing
  mountOf?: string; // uid of the rider this unit carries (same tile)
};

export type Lineup = {
  title: string;
  level: number;
  units: Unit[];
  bonus: Record<string, number>; // +N to a synergy (blessings)
  lightstickCounts: boolean; // treat the Fan as a Starbelle
  commander?: { id: string; level: number }; // shown separately; never changes power
};

export const emptyLineup = (): Lineup => ({
  title: "My lineup",
  level: 9,
  units: [],
  bonus: {},
  lightstickCounts: false,
});

// ---- Assumptions (shown in the app) --------------------------------------

// Hero HP, ATK, attack speed, mana and skill damage % are real in-game numbers
// (lib/heroStats.ts). These are the parts the game doesn't publish.
export const ASSUMPTIONS = {
  fightSeconds: 25, // a typical fight before one side falls (battles last up to 40 s)
  manaPerAttack: 10, // mana gained per basic attack (not shown in game)
  offenseRowWeight: [0.85, 0.95, 1.0], // front-liners fall first, so they attack for less of the fight
  carryWeight: 1.25, // carries usually hold the items
  baseCritDamage: 50, // crits assumed to deal +50% before Deadeye
  penValue: 200, // +200 pen = double damage
  mountHpShare: 80, // Frostrider: rider gains 80% of the mount's HP (in-game text)
  powerScale: 0.00588, // keeps power in a familiar range; grades use par, so only ratios matter
};

const A = ASSUMPTIONS;

/** One unit's strength on its own (damage over a fight × HP), used to rank units. */
export function unitBase(u: Unit): number {
  const st = heroStats(u.heroId, u.star);
  return Math.sqrt(soloDamage(st.atk, st.as, st.mana0, st.mana, st.skillPct, 0) * st.hp) / 100;
}

/** Damage over one fight: basic attacks plus skill casts, before multipliers. */
function soloDamage(atk: number, as: number, mana0: number, mana: number, skillPct: number, manaPerSec: number) {
  const T = A.fightSeconds;
  const manaRate = as * A.manaPerAttack + manaPerSec;
  const tFirst = manaRate > 0 ? mana0 / manaRate : Infinity;
  const casts = tFirst < T ? 1 + ((T - tFirst) * manaRate) / Math.max(1, mana) : 0;
  return atk * as * T + atk * (skillPct / 100) * casts;
}

/**
 * Shadeweaver wind: it sweeps from each Shadeweaver's tile toward the enemy, so it boosts the
 * Shadeweaver and the allies in front of it in the same column. Returns column -> back-most
 * Shadeweaver row (allies with row <= that row in the column are in the wind).
 */
export function shadeReach(units: Unit[]): Map<number, number> {
  const reach = new Map<number, number>();
  for (const u of units) {
    if (u.mountOf || !unitTraits(u).includes("Shadeweaver")) continue;
    reach.set(u.col, Math.max(reach.get(u.col) ?? -1, u.row));
  }
  return reach;
}

export const inShadeWind = (u: Unit, reach: Map<number, number>) =>
  reach.has(u.col) && u.row <= (reach.get(u.col) ?? -1);

export function unitTraits(u: Unit): string[] {
  const h = HERO_BY_ID[u.heroId];
  const t = [...h.traits];
  if (u.crystal && !t.includes(u.crystal)) t.push(u.crystal);
  return t;
}

// ---- Synergy counting ----------------------------------------------------

export type ActiveSynergy = {
  name: string;
  count: number; // heroes + bonus
  heroes: number;
  bonus: number;
  tier: Tier | null;
  next: Tier | null;
};

export function countSynergies(l: Lineup): ActiveSynergy[] {
  const seen: Record<string, Set<string>> = {};
  for (const u of l.units) {
    for (const t of unitTraits(u)) {
      (seen[t] ??= new Set()).add(u.heroId + (u.crystal === t ? `#${u.uid}` : ""));
    }
    if (l.lightstickCounts && u.lightstick && !unitTraits(u).includes("Starbelle")) {
      (seen["Starbelle"] ??= new Set()).add(`fan#${u.uid}`);
    }
  }
  const out: ActiveSynergy[] = [];
  for (const s of SYNERGIES) {
    const heroes = seen[s.name]?.size ?? 0;
    const bonus = l.bonus[s.name] ?? 0;
    const count = heroes + bonus;
    if (count === 0) continue;
    let tier: Tier | null = null;
    let next: Tier | null = null;
    for (const t of s.tiers) {
      if (count >= t.n) tier = t;
      else if (!next) next = t;
    }
    out.push({ name: s.name, count, heroes, bonus, tier, next });
  }
  return out.sort((a, b) => {
    if (!!a.tier !== !!b.tier) return a.tier ? -1 : 1;
    return b.count - a.count;
  });
}

// ---- Scoring ------------------------------------------------------------

export type Stats = Required<Omit<Mod, "target">>;
const zero = (): Stats => ({
  dmg: 0, atk: 0, magic: 0, phys: 0, as: 0, critC: 0, critD: 0, pen: 0, def: 0,
  shield: 0, dr: 0, ls: 0, mana: 0, heal: 0, basic: 0, double: 0, cheer: 0, mountShare: 0,
});

function add(s: Stats, m: Mod) {
  for (const k of Object.keys(m) as (keyof Mod)[]) {
    if (k === "target") continue;
    (s as Record<string, number>)[k] += m[k] as number;
  }
}

export type UnitScore = {
  uid: string;
  hero: Hero;
  base: number;
  offense: number; // multiplier
  defense: number; // multiplier
  stats: Stats;
  role: "carry" | "front" | "mid" | "back" | "mount";
};

export type Score = {
  power: number;
  grade: "S" | "A" | "B" | "C" | "D";
  offense: number;
  defense: number;
  utility: number;
  offenseGain: number; // how much synergies multiply offense
  defenseGain: number;
  units: UnitScore[];
  active: ActiveSynergy[];
  warnings: string[];
};

export function mechaUnit(l: Lineup): Unit | undefined {
  const titans = l.units.filter((u) => !u.mountOf && unitTraits(u).includes("Titan"));
  return titans.find((u) => u.mecha) ?? [...titans].sort((a, b) => unitBase(b) - unitBase(a))[0];
}

export type SynergyState = {
  active: ActiveSynergy[];
  fighters: Unit[];
  mountFor: Record<string, Unit>;
  fan?: Unit;
  mecha?: Unit;
  shadeCols: Set<number>;
  stats: Record<string, Stats>;
  utility: number;
};

/** Which synergy bonuses each fighter gets. Shared by the score and the battle simulator. */
export function synergyState(l: Lineup): SynergyState {
  const active = countSynergies(l);
  const fighters = l.units.filter((u) => !u.mountOf);
  const mountFor: Record<string, Unit> = {};
  for (const u of l.units) if (u.mountOf) mountFor[u.mountOf] = u;

  const fan = fighters.find((u) => u.lightstick);
  const mecha = mechaUnit(l);
  const reach = shadeReach(fighters);
  const shadeCols = new Set(reach.keys());

  const stats: Record<string, Stats> = {};
  for (const u of fighters) stats[u.uid] = zero();
  let utility = 0;

  for (const a of active) {
    if (!a.tier) continue;
    utility += a.tier.utility ?? 0;
    for (const m of a.tier.mods) {
      for (const u of fighters) {
        const traits = unitTraits(u);
        const mounted = mountFor[u.uid];
        const isMember =
          traits.includes(a.name) ||
          (mounted ? unitTraits(mounted).includes(a.name) : false) ||
          (a.name === "Starbelle" && l.lightstickCounts && u === fan);
        let hit = false;
        switch (m.target) {
          case "members": hit = isMember; break;
          case "all": hit = true; break;
          case "fan": hit = u === fan && !isMember; break;
          case "column": hit = inShadeWind(u, reach); break;
          case "mecha": hit = u === mecha; break;
          case "riders": hit = !!mounted; break;
        }
        if (hit) add(stats[u.uid], m);
      }
    }
  }

  return { active, fighters, mountFor, fan, mecha, shadeCols, stats, utility };
}

/** A fighter's final combat numbers: real stats plus synergy effects. Used by the score and the battle sim. */
export type CombatProfile = {
  unit: Unit;
  hero: Hero;
  st: ReturnType<typeof heroStats>;
  s: Stats;
  mount?: Unit;
  atk: number; // after ATK %, Starbelle cheer and Frostrider share
  as: number; // attacks per second, incl. Bruiser double hits
  hp: number; // incl. 80% of a Frostrider mount's HP
};

export function combatProfiles(l: Lineup, st0: SynergyState = synergyState(l)): CombatProfile[] {
  const { fighters, mountFor, fan, stats } = st0;
  const fanAtk = fan ? heroStats(fan.heroId, fan.star).atk : 0;
  return fighters.map((u) => {
    const h = HERO_BY_ID[u.heroId];
    const s = stats[u.uid];
    const st = heroStats(u.heroId, u.star);
    const mount = mountFor[u.uid];
    const ms = mount ? heroStats(mount.heroId, mount.star) : null;
    // Flat ATK from other units: Starbelle cheer (% of the Fan's ATK) and Frostrider mount share.
    const flatAtk = (s.cheer > 0 && fan ? (s.cheer / 100) * fanAtk : 0) +
      (s.mountShare > 0 && ms ? (s.mountShare / 100) * ms.atk : 0);
    const dtype = damageType(h);
    const atkPct = s.atk + (dtype === "magic" ? s.magic + s.phys * 0.25 : s.phys + s.magic * 0.25);
    return {
      unit: u, hero: h, st, s, mount,
      atk: st.atk * (1 + atkPct / 100) + flatAtk,
      as: st.as * (1 + s.as / 100) * (1 + s.double / 100),
      hp: st.hp + (ms ? (A.mountHpShare / 100) * ms.hp : 0),
    };
  });
}

export function scoreLineup(l: Lineup): Score {
  const state = synergyState(l);
  const { active, utility } = state;
  const units: UnitScore[] = [];
  let off = 0, def = 0, off0 = 0, def0 = 0;
  for (const p of combatProfiles(l, state)) {
    const { unit: u, hero: h, s, st, mount, atk, as, hp } = p;
    const base = unitBase(u);
    const mountBase = mount ? unitBase(mount) : 0;
    const crit = Math.min(100, s.critC) / 100;
    const mult =
      (1 + s.dmg / 100) *
      (1 + crit * ((A.baseCritDamage + s.critD) / 100)) *
      (1 + s.pen / A.penValue);
    // Bruiser's basic-attack bonus applies to the basic part only.
    const T = A.fightSeconds;
    const basicShare = (st.atk * st.as * T) / Math.max(1, soloDamage(st.atk, st.as, st.mana0, st.mana, st.skillPct, 0));
    const dmg = soloDamage(atk, as, st.mana0, st.mana, st.skillPct, s.mana) * mult * (1 + (basicShare * s.basic) / 100);
    const dmg0 = soloDamage(st.atk, st.as, st.mana0, st.mana, st.skillPct, 0);

    const dmult =
      (1 + s.def / 100) *
      (1 + s.shield / 100) /
      (1 - Math.min(80, s.dr) / 100) *
      (1 + (s.heal / 100) * 0.5) *
      (1 + (s.ls / 100) * 0.4);

    const ow = (u.carry ? A.carryWeight : 1) * (A.offenseRowWeight[u.row] ?? 1);
    off += dmg * ow;
    off0 += dmg0 * ow;
    def += hp * dmult;
    def0 += hp;

    units.push({
      uid: u.uid, hero: h, base, offense: dmg / Math.max(1, dmg0), defense: dmult, stats: s,
      role: u.carry ? "carry" : u.row === 0 ? "front" : u.row === 1 ? "mid" : "back",
    });
    if (mount) {
      units.push({
        uid: mount.uid, hero: HERO_BY_ID[mount.heroId], base: mountBase,
        offense: 1, defense: dmult, stats: zero(), role: "mount",
      });
    }
  }

  // Team strength grows with damage × durability (Lanchester-style), plus non-combat value.
  const power = Math.round(A.powerScale * Math.sqrt(off * def) * (1 + utility / 100));

  return {
    power,
    grade: gradeFor(power, l.level),
    offense: Math.round(off / 100), // team damage over one fight, in hundreds
    defense: Math.round(def / 100), // team effective HP, in hundreds
    utility,
    offenseGain: off0 ? off / off0 : 1,
    defenseGain: def0 ? def / def0 : 1,
    units,
    active,
    warnings: warnings(l, active),
  };
}

/** Grade relative to what a strong board at this level usually reaches. */
export function gradeFor(power: number, level: number): Score["grade"] {
  const par = PAR_BY_LEVEL[Math.max(1, Math.min(11, level))] ?? 705;
  const r = power / par;
  if (r >= 1.15) return "S";
  if (r >= 0.95) return "A";
  if (r >= 0.75) return "B";
  if (r >= 0.55) return "C";
  return "D";
}

// Par = 85% of the optimizer's best 2-star board per capacity: shop costs, rarity caps, 1 crystal (npm run calibrate).
export const PAR_BY_LEVEL: Record<number, number> = {
  1: 35, 2: 80, 3: 120, 4: 165, 5: 215, 6: 275, 7: 360, 8: 495, 9: 590, 10: 705, 11: 790,
};

function warnings(l: Lineup, active: ActiveSynergy[]): string[] {
  const w: string[] = [];
  const n = l.units.length;
  if (n > l.level) w.push(`${n} heroes but capacity ${l.level}: you need ${n - l.level} more capacity.`);
  const guessed = [...new Set(l.units.filter((u) => heroStats(u.heroId, u.star).estimated).map((u) => HERO_BY_ID[u.heroId].name))];
  if (guessed.length) w.push(`Estimated stats (no in-game capture yet): ${guessed.join(", ")}.`);
  const has = (id: string) => l.units.some((u) => u.heroId === id);
  const tierOf = (name: string) => active.find((a) => a.name === name)?.tier?.n ?? 0;
  if (has("alpha") && tierOf("SPECTRE") < 6) w.push("Alpha is only unlocked at SPECTRE 6.");
  for (const id of ["bane", "gatotkaca", "moskov"]) {
    if (has(id) && tierOf("Echomancer") < 2) {
      w.push(`${HERO_BY_ID[id].name} is a Chrono Wanderer, summoned through Echomancer.`);
      break;
    }
  }
  const fans = l.units.filter((u) => u.lightstick).length;
  if (fans > 1) w.push("Only one hero can hold the Lightstick.");
  if (fans === 1 && tierOf("Starbelle") === 0) w.push("The Lightstick does nothing without Starbelle 2.");
  if (l.units.length >= 5 && !l.units.some((u) => u.carry)) w.push("Mark your carries (★) so the score weighs them properly.");
  const carries = l.units.filter((u) => u.carry && !u.mountOf);
  if (carries.length >= 2) {
    const sameCol = carries.some((a, i) => carries.some((b, j) => j > i && a.col === b.col));
    if (sameCol) w.push("Two carries share a column: one line skill can hit both.");
  }
  for (const s of active) {
    if (s.count >= 2 && s.next && s.next.n - s.count === 1) {
      w.push(`${s.name} is one hero away from tier ${s.next.n}.`);
    }
  }
  return w;
}
