import { HERO_BY_ID, damageType, type Hero } from "./heroes";
import { heroStats } from "./heroStats";
import { itemEffects } from "./items";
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
  items?: string[]; // equipment ids (lib/items.ts)
  summon?: boolean; // the Chrono Wanderer (derived, never stored on a board)
};

export type Lineup = {
  title: string;
  level: number;
  units: Unit[];
  bonus: Record<string, number>; // +N to a synergy (blessings)
  lightstickCounts: boolean; // treat the Fan as a Starbelle
  commander?: { id: string; level: number }; // shown separately; never changes power
  /** Which Chrono Wanderer Echomancer summoned this match (random in game); default = the typical one. */
  wanderer?: string;
  /** Echo Energy hasn't reached 100 yet, so no Chrono Wanderer (used by the game simulator). */
  noSummon?: boolean;
  /** The Chrono Wanderer's star: it joins at 1★ and grows to 2★ during the match (default 2★, grown). */
  wandererStar?: 1 | 2;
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
  itemPenValue: 0.25, // +100% penetration from items ≈ +25% damage against typical DEF
  typicalEnemyHp: 6000, // for % max-HP item damage in the score (the simulator uses the real target)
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
 * Shadeweaver wind sweeps the whole column from its last tile (in-game text), so every ally in a
 * Shadeweaver's column gets the ATK Speed. Returns column -> back-most Shadeweaver row.
 */
export function shadeReach(units: Unit[]): Map<number, number> {
  const reach = new Map<number, number>();
  for (const u of units) {
    if (u.mountOf || !unitTraits(u).includes("Shadeweaver")) continue;
    reach.set(u.col, Math.max(reach.get(u.col) ?? -1, u.row));
  }
  return reach;
}

export const inShadeWind = (u: Unit, reach: Map<number, number>) => reach.has(u.col);

export function unitTraits(u: Unit): string[] {
  const h = HERO_BY_ID[u.heroId];
  const t = [...h.traits];
  if (u.crystal && !t.includes(u.crystal)) t.push(u.crystal);
  return t;
}

// ---- Chrono Wanderer (Echomancer summon) ---------------------------------

export const CHRONO_WANDERERS = ["bane", "gatotkaca", "moskov"];
/** The middle one by strength, used when the board doesn't say which one it got. */
export const TYPICAL_WANDERER = "gatotkaca";

/**
 * Echomancer summons one random 5-Gold Chrono Wanderer that joins battles once Echo Energy hits 100.
 * It's a summon, so it never uses a capacity slot; it stands on a free tile (melee front, ranged back).
 * Owner (in game): open with Echomancer 4–6 to build Echo Energy fast; once the summon is 2★, sell
 * them and keep Echomancer 2 alive with one Echomancer + an Echomancer blessing (crystal) while the real
 * lineup goes in. So boards here need Echomancer 2 (heroes + crystals + blessings) and get the grown 2★.
 */
export function summonUnit(l: Lineup): Unit | null {
  if (l.noSummon) return null;
  const seen = new Set<string>();
  let crystals = 0;
  for (const u of l.units) {
    if (HERO_BY_ID[u.heroId].traits.includes("Echomancer")) seen.add(u.heroId);
    if (u.crystal === "Echomancer") crystals++;
  }
  const echo = seen.size + crystals + (l.bonus["Echomancer"] ?? 0);
  if (echo < 2) return null;
  const heroId = l.wanderer && CHRONO_WANDERERS.includes(l.wanderer) ? l.wanderer : TYPICAL_WANDERER;
  const taken = new Set(l.units.map((u) => `${u.row}:${u.col}`));
  const st = heroStats(heroId, 2);
  const rows = st.range <= 1 ? [0, 1, 2] : [2, 1, 0];
  const cols = [3, 2, 4, 1, 5, 0, 6];
  for (const row of rows) for (const col of cols) {
    if (!taken.has(`${row}:${col}`)) {
      return { uid: "summon", heroId, star: l.wandererStar ?? 2, row, col, summon: true };
    }
  }
  return null;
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
    // Heroes count once per synergy (two copies of a hero count once).
    for (const t of HERO_BY_ID[u.heroId].traits) (seen[t] ??= new Set()).add(u.heroId);
    // A Magic Crystal always adds +1 to its synergy: a Choice Magic Crystal on one of the hero's own
    // synergies (the in-game options) counts that synergy twice; a specific crystal adds a new one.
    if (u.crystal) (seen[u.crystal] ??= new Set()).add(`crystal#${u.uid}`);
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
  shield: 0, dr: 0, ls: 0, mana: 0, heal: 0, basic: 0, double: 0, cheer: 0, mountShare: 0, skill: 0, hp: 0,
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
  const summon = summonUnit(l);
  const fighters = l.units.filter((u) => !u.mountOf);
  if (summon) fighters.push(summon);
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
          (a.name === "Starbelle" && l.lightstickCounts && u === fan) ||
          // Chrono Wanderer: "gains the attribute bonuses of the Echomancer synergy".
          (a.name === "Echomancer" && traits.includes("Chrono Wanderer"));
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
  hp: number; // incl. 80% of a Frostrider mount's HP and item Max HP
  penPct: number; // % of the target's DEF ignored (items)
  skillBonus: number; // % extra skill damage (items)
  manaCast: number; // mana kept after casting (items)
  hpHit: number; // % of the target's Max HP added to each basic ATK (items)
};

export function combatProfiles(l: Lineup, st0: SynergyState = synergyState(l)): CombatProfile[] {
  const { fighters, mountFor, fan, stats } = st0;
  const fxAll = itemEffects(l.units);
  const fanAtk = fan ? heroStats(fan.heroId, fan.star).atk : 0;
  return fighters.map((u) => {
    const h = HERO_BY_ID[u.heroId];
    // Items add to the synergy stats (copied so the synergy state isn't changed).
    const fx = fxAll[u.uid];
    const s: Stats = { ...stats[u.uid] };
    if (fx) {
      s.dmg += fx.dmg + fx.adjDmg; s.critC += fx.critC; s.critD += fx.critD; s.def += fx.def;
      s.dr += fx.dr; s.ls += fx.ls; s.shield += fx.shield + fx.adjShield; s.heal += fx.heal;
    }
    const st = heroStats(u.heroId, u.star);
    const mount = mountFor[u.uid];
    const ms = mount ? heroStats(mount.heroId, mount.star) : null;
    // Flat ATK from other units: Starbelle cheer (% of the Fan's ATK) and Frostrider mount share.
    const flatAtk = (s.cheer > 0 && fan ? (s.cheer / 100) * fanAtk : 0) +
      (s.mountShare > 0 && ms ? (s.mountShare / 100) * ms.atk : 0);
    const dtype = damageType(h);
    const itemAtk = fx ? fx.atk + (dtype === "magic" ? fx.magic + fx.phys * 0.25 : fx.phys + fx.magic * 0.25) : 0;
    const atkPct = s.atk + itemAtk + (dtype === "magic" ? s.magic + s.phys * 0.25 : s.phys + s.magic * 0.25);
    const itemAs = fx ? (1 + (fx.as + fx.adjAs) / 100) * (1 + fx.extraAtk / 100) : 1;
    return {
      unit: u, hero: h, st, s, mount,
      atk: st.atk * (1 + atkPct / 100) + flatAtk,
      as: st.as * (1 + s.as / 100) * (1 + s.double / 100) * itemAs,
      hp: (st.hp + (ms ? (A.mountHpShare / 100) * ms.hp : 0)) * (1 + (fx?.hp ?? 0) / 100) * (1 + s.hp / 100),
      penPct: Math.min(80, fx?.pen ?? 0),
      skillBonus: (fx?.skill ?? 0) + s.skill,
      manaCast: fx?.manaCast ?? 0,
      hpHit: fx?.hpHit ?? 0,
    };
  });
}

export function scoreLineup(l: Lineup): Score {
  const state = synergyState(l);
  const { active, utility } = state;
  const units: UnitScore[] = [];
  let off = 0, def = 0, off0 = 0, def0 = 0;
  for (const p of combatProfiles(l, state)) {
    const { unit: u, hero: h, s, st, mount, atk, as, hp, penPct, skillBonus, manaCast, hpHit } = p;
    const base = unitBase(u);
    const mountBase = mount ? unitBase(mount) : 0;
    const crit = Math.min(100, s.critC) / 100;
    const mult =
      (1 + s.dmg / 100) *
      (1 + crit * ((A.baseCritDamage + s.critD) / 100)) *
      (1 + s.pen / A.penValue) *
      (1 + (penPct / 100) * A.itemPenValue);
    // Bruiser's basic-attack bonus applies to the basic part only.
    const T = A.fightSeconds;
    const basicShare = (st.atk * st.as * T) / Math.max(1, soloDamage(st.atk, st.as, st.mana0, st.mana, st.skillPct, 0));
    // Items: extra skill damage, mana back after casting, and % max-HP damage on basic ATKs.
    const skillPct = st.skillPct * (1 + skillBonus / 100);
    const manaCap = Math.max(10, st.mana - manaCast);
    const dmg = (soloDamage(atk, as, st.mana0, manaCap, skillPct, s.mana) * (1 + (basicShare * s.basic) / 100) +
      as * T * (hpHit / 100) * A.typicalEnemyHp) * mult;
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
  const par = PAR_BY_LEVEL[Math.max(1, Math.min(11, level))] ?? 765;
  const r = power / par;
  if (r >= 1.15) return "S";
  if (r >= 0.95) return "A";
  if (r >= 0.75) return "B";
  if (r >= 0.55) return "C";
  return "D";
}

// Par = 85% of the optimizer's best 2-star board per capacity: shop costs, rarity caps, 1 crystal (npm run calibrate).
export const PAR_BY_LEVEL: Record<number, number> = {
  1: 75, 2: 125, 3: 170, 4: 215, 5: 280, 6: 355, 7: 430, 8: 545, 9: 645, 10: 765, 11: 860,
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
