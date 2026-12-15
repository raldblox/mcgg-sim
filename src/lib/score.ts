import { HERO_BY_ID, damageType, type Hero } from "./heroes";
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

export const ASSUMPTIONS = {
  costWeight: { 1: 1, 2: 1.3, 3: 1.7, 4: 2.2, 5: 2.8, 7: 3.8 } as Record<number, number>,
  starWeight: { 1: 1, 2: 1.6, 3: 3.2 } as Record<number, number>,
  offenseRowWeight: [0.6, 0.9, 1.0],
  defenseRowWeight: [1.0, 0.6, 0.35],
  carryWeight: 2.0,
  baseCritDamage: 50, // crits assumed to deal +50% before Deadeye
  attackSpeedValue: 0.6,
  penValue: 200, // +200 pen = double damage
  manaValue: 0.04, // per mana/s
  offShareOfPower: 0.6,
  defShareOfPower: 0.4,
  utilityValue: 0.5,
};

const A = ASSUMPTIONS;

export function unitBase(u: Unit): number {
  const h = HERO_BY_ID[u.heroId];
  return (A.costWeight[h.cost] ?? 1) * (A.starWeight[u.star] ?? 1);
}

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

type Stats = Required<Omit<Mod, "target">>;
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

export function scoreLineup(l: Lineup): Score {
  const active = countSynergies(l);
  const fighters = l.units.filter((u) => !u.mountOf);
  const mountFor: Record<string, Unit> = {};
  for (const u of l.units) if (u.mountOf) mountFor[u.mountOf] = u;

  const fan = fighters.find((u) => u.lightstick);
  const mecha = mechaUnit(l);
  const shadeCols = new Set(
    fighters.filter((u) => unitTraits(u).includes("Shadeweaver")).map((u) => u.col),
  );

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
          case "column": hit = shadeCols.has(u.col); break;
          case "mecha": hit = u === mecha; break;
          case "riders": hit = !!mounted; break;
        }
        if (hit) add(stats[u.uid], m);
      }
    }
  }

  const units: UnitScore[] = [];
  let off = 0, def = 0, off0 = 0, def0 = 0;
  for (const u of fighters) {
    const h = HERO_BY_ID[u.heroId];
    const s = stats[u.uid];
    const base = unitBase(u);
    const mount = mountFor[u.uid];
    const mountBase = mount ? unitBase(mount) : 0;

    // Starbelle cheer: share of the Fan's ATK, relative to this hero's own.
    if (s.cheer > 0 && fan) {
      const ratio = Math.min(2, unitBase(fan) / base);
      s.atk += s.cheer * (u === fan ? 1 : ratio);
    }
    // Frostrider: share of the mount's ATK.
    if (s.mountShare > 0 && mount) s.atk += s.mountShare * (mountBase / base);

    const dtype = damageType(h);
    const atkPct = s.atk + (dtype === "magic" ? s.magic + s.phys * 0.25 : s.phys + s.magic * 0.25);
    const crit = Math.min(100, s.critC) / 100;
    const offense =
      (1 + s.dmg / 100) *
      (1 + atkPct / 100) *
      (1 + (s.as / 100) * A.attackSpeedValue) *
      (1 + crit * ((A.baseCritDamage + s.critD) / 100)) *
      (1 + s.pen / A.penValue) *
      (1 + (s.basic / 100) * 0.4) *
      (1 + (s.double / 100) * 0.4) *
      (1 + s.mana * A.manaValue) *
      (1 + (s.ls / 100) * 0.2);
    const defense =
      (1 + s.def / 100) *
      (1 + s.shield / 100) /
      (1 - Math.min(80, s.dr) / 100) *
      (1 + (s.heal / 100) * 0.5) *
      (1 + (s.ls / 100) * 0.4);

    const ow = u.carry ? A.carryWeight : A.offenseRowWeight[u.row] ?? 1;
    const dw = A.defenseRowWeight[u.row] ?? 0.5;
    off += base * ow * offense;
    off0 += base * ow;
    def += (base + mountBase) * dw * defense;
    def0 += (base + mountBase) * dw;

    units.push({
      uid: u.uid, hero: h, base, offense, defense, stats: s,
      role: u.carry ? "carry" : u.row === 0 ? "front" : u.row === 1 ? "mid" : "back",
    });
    if (mount) {
      units.push({
        uid: mount.uid, hero: HERO_BY_ID[mount.heroId], base: mountBase,
        offense: 1, defense, stats: zero(), role: "mount",
      });
    }
  }

  const raw = off * A.offShareOfPower + def * A.defShareOfPower + utility * A.utilityValue;
  const power = Math.round(raw * 10);

  return {
    power,
    grade: gradeFor(power, l.level),
    offense: Math.round(off * 10),
    defense: Math.round(def * 10),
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
  const par = PAR_BY_LEVEL[Math.max(1, Math.min(11, level))] ?? 670;
  const r = power / par;
  if (r >= 1.15) return "S";
  if (r >= 0.95) return "A";
  if (r >= 0.75) return "B";
  if (r >= 0.55) return "C";
  return "D";
}

// Par = 85% of the optimizer's best 2-star board at each level (scripts/score-check.ts).
export const PAR_BY_LEVEL: Record<number, number> = {
  1: 60, 2: 130, 3: 190, 4: 250, 5: 320, 6: 380, 7: 455, 8: 535, 9: 580, 10: 670, 11: 730,
};

function warnings(l: Lineup, active: ActiveSynergy[]): string[] {
  const w: string[] = [];
  const n = l.units.length;
  if (n > l.level) w.push(`${n} heroes on a level-${l.level} board: you need ${n - l.level} more capacity.`);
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
