import { skillExtras } from "./heroStats";
import { ASSUMPTIONS, COLS, combatProfiles, synergyState, type Lineup } from "./score";

// A deterministic fight between two boards, using real hero stats and synergy effects.
// The game doesn't publish targeting, movement, mana gain or skill area, so those are the
// assumptions in BATTLE (shown in the app). Crits use their average value, so one run is enough.

export const BATTLE = {
  tick: 0.1, // seconds per step
  maxTime: 40, // battles last up to 40 s
  accelFrom: 30, // Battle Acceleration: last 10 s, damage and attack speed ramp up
  accelPerSec: 0.1, // +10% per second during acceleration (assumption)
  moveSpeed: 2, // tiles per second
  manaPerHitTaken: 3, // mana gained when hit (assumption)
  baseDef: 20, // Hybrid DEF every hero has before synergies (mcggdb lists ~24)
  splashRadius: 1, // skills also hit enemies within 1 tile of the target...
  splashShare: 0.4, // ...for 40% of the damage (most skill texts say damage falls off per extra enemy hit)
  castTime: 0.5, // seconds a cast pauses attacks
  shadeStun: 1, // Shadeweaver wind: enemies in the path are airborne for 1 s
};

const B = BATTLE;

export type Side = 0 | 1;

export type FighterState = {
  uid: string;
  side: Side;
  heroId: string;
  name: string;
  star: number;
  carry: boolean;
  row: number; // board row (0 front)
  x: number;
  y: number;
  maxHp: number;
  hp: number;
  shield: number;
  atk: number;
  as: number;
  range: number;
  mana: number;
  manaCap: number;
  firstCast: boolean;
  mana0: number;
  skillPct: number;
  extras: ReturnType<typeof skillExtras>;
  def: number;
  pen: number;
  dmgMult: number; // damage % (and average crit, unless crits are rolled)
  critChance: number;
  critMult: number;
  basicMult: number;
  dr: number;
  ls: number;
  healPct: number;
  healUsed: boolean;
  manaPerSec: number;
  nextAttack: number;
  busyUntil: number;
  stunUntil: number;
  target?: FighterState;
  alive: boolean;
  diedAt: number | null;
  dealt: number;
  taken: number;
  casts: number;
};

export type BattleResult = {
  winner: Side | null; // null = draw (time ran out)
  time: number;
  fighters: FighterState[];
  survivors: [number, number];
  /** Damage the loser's commander takes: base (stage V) + star levels of the winner's survivors. */
  commanderDamage: number;
  timeline: { t: number; uid: string; side: Side; name: string }[];
  /** Positions and HP every 0.2 s, for the replay (only when `record` is set). */
  frames?: Frame[];
};

export type Frame = { t: number; u: { uid: string; x: number; y: number; hp: number; sh: number; alive: boolean; cast: boolean }[] };

export type SimOptions = {
  /** Roll crits and break targeting ties randomly (re-battles differ). Without it, crits use their average. */
  seed?: number;
  record?: boolean;
};

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function build(l: Lineup, side: Side, rolled: boolean): FighterState[] {
  return combatProfiles(l).map((p) => {
    const { unit: u, s, st } = p;
    const crit = Math.min(100, s.critC) / 100;
    // Our side sits at y = 3..5 (front row at 3); the enemy is mirrored onto y = 0..2.
    const x = side === 0 ? u.col : COLS - 1 - u.col;
    const y = side === 0 ? 3 + u.row : 2 - u.row;
    const f: FighterState = {
      uid: `${side}:${u.uid}`, side, heroId: u.heroId, name: p.hero.name, star: u.star,
      carry: !!u.carry, row: u.row, x, y,
      maxHp: p.hp, hp: p.hp,
      shield: (s.shield / 100) * p.hp,
      atk: p.atk, as: p.as, range: Math.max(1, st.range),
      mana: 0, manaCap: st.mana, firstCast: true, mana0: st.mana0,
      skillPct: st.skillPct, extras: skillExtras(u.heroId, u.star),
      def: B.baseDef + s.def, pen: s.pen,
      dmgMult: (1 + s.dmg / 100) * (rolled ? 1 : 1 + crit * ((ASSUMPTIONS.baseCritDamage + s.critD) / 100)),
      critChance: crit,
      critMult: 1 + (ASSUMPTIONS.baseCritDamage + s.critD) / 100,
      basicMult: 1 + s.basic / 100,
      dr: Math.min(80, s.dr) / 100,
      ls: s.ls / 100,
      healPct: s.heal / 100, healUsed: false,
      manaPerSec: s.mana,
      nextAttack: 0, busyUntil: 0, stunUntil: 0,
      alive: true, diedAt: null, dealt: 0, taken: 0, casts: 0,
    };
    return f;
  });
}

const dist = (a: FighterState, b: FighterState) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function simulate(mine: Lineup, theirs: Lineup, opts: SimOptions = {}): BattleResult {
  const rand = opts.seed ? rng(opts.seed) : null;
  const A = build(mine, 0, !!rand);
  const E = build(theirs, 1, !!rand);
  if (rand) for (const f of [...A, ...E]) f.nextAttack = rand() * 0.3;
  const frames: Frame[] = [];
  const all = [...A, ...E];
  const timeline: BattleResult["timeline"] = [];

  // Shadeweaver wind at battle start: enemies in each Shadeweaver's column are knocked up.
  const shade = (l: Lineup, side: Side) => {
    const cols = synergyState(l).shadeCols;
    const tier = synergyState(l).active.find((a) => a.name === "Shadeweaver")?.tier;
    if (!tier) return;
    for (const c of cols) {
      const x = side === 0 ? c : COLS - 1 - c;
      for (const f of all) if (f.side !== side && Math.abs(f.x - x) < 0.5) f.stunUntil = Math.max(f.stunUntil, B.shadeStun);
    }
  };
  shade(mine, 0);
  shade(theirs, 1);

  let t = 0;
  const accel = () => (t > B.accelFrom ? 1 + (t - B.accelFrom) * B.accelPerSec : 1);

  const hit = (src: FighterState, tgt: FighterState, raw: number) => {
    if (!tgt.alive) return;
    const defEff = Math.max(0, tgt.def - src.pen);
    const crit = rand && rand() < src.critChance ? src.critMult : 1;
    let dmg = raw * crit * src.dmgMult * (100 / (100 + defEff)) * (1 - tgt.dr) * accel();
    src.dealt += dmg;
    tgt.taken += dmg;
    if (src.ls > 0) src.hp = Math.min(src.maxHp, src.hp + dmg * src.ls);
    const absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    dmg -= absorbed;
    tgt.hp -= dmg;
    tgt.mana += B.manaPerHitTaken;
    // Phasewarper: the first time HP drops below 30%, restore HP.
    if (tgt.healPct > 0 && !tgt.healUsed && tgt.hp > 0 && tgt.hp < 0.3 * tgt.maxHp) {
      tgt.healUsed = true;
      tgt.hp = Math.min(tgt.maxHp, tgt.hp + tgt.healPct * tgt.maxHp);
    }
    if (tgt.hp <= 0) {
      tgt.alive = false;
      tgt.diedAt = t;
      timeline.push({ t: Math.round(t * 10) / 10, uid: tgt.uid, side: tgt.side, name: tgt.name });
    }
  };

  const alive = (side: Side) => all.filter((f) => f.alive && f.side === side);

  // Alternate which side acts first each step so neither board gets an edge from update order.
  const order = [all, [...E, ...A]];
  let step = 0;
  while (t < B.maxTime && alive(0).length && alive(1).length) {
    for (const f of order[step++ % 2]) {
      if (!f.alive) continue;
      f.mana += f.manaPerSec * B.tick;
      if (t < f.stunUntil || t < f.busyUntil) continue;
      if (!f.target || !f.target.alive) {
        const foes = alive(f.side === 0 ? 1 : 0);
        const d0 = Math.min(...foes.map((e) => dist(f, e)));
        const near = foes.filter((e) => dist(f, e) <= d0 + 0.01);
        f.target = rand ? near[Math.floor(rand() * near.length)] : near[0];
      }
      const tgt = f.target;
      if (!tgt) continue;
      const d = dist(f, tgt);
      if (d > f.range + 0.01) {
        const step = Math.min(B.moveSpeed * B.tick, d - f.range);
        const dx = tgt.x - f.x;
        const dy = tgt.y - f.y;
        const len = Math.hypot(dx, dy) || 1;
        f.x += (dx / len) * step;
        f.y += (dy / len) * step;
        continue;
      }
      const cap = f.firstCast ? f.mana0 : f.manaCap;
      if (f.mana >= cap && (f.skillPct > 0 || f.extras.shieldFlat || f.extras.shieldPct || f.extras.stun)) {
        f.mana = 0;
        f.firstCast = false;
        f.casts++;
        f.busyUntil = t + B.castTime;
        f.shield += f.extras.shieldFlat + (f.extras.shieldPct / 100) * f.maxHp;
        if (f.skillPct > 0) {
          const dmg = f.atk * (f.skillPct / 100);
          for (const e of alive(tgt.side)) {
            if (e === tgt) hit(f, e, dmg);
            else if (dist(e, tgt) <= B.splashRadius + 0.01) hit(f, e, dmg * B.splashShare);
          }
        }
        if (f.extras.stun && tgt.alive) tgt.stunUntil = Math.max(tgt.stunUntil, t + f.extras.stun);
        continue;
      }
      if (t >= f.nextAttack) {
        hit(f, tgt, f.atk * f.basicMult);
        f.mana += ASSUMPTIONS.manaPerAttack;
        f.nextAttack = t + 1 / (f.as * accel());
      }
    }
    if (opts.record && step % 2 === 0) {
      frames.push({
        t: Math.round(t * 10) / 10,
        u: all.map((f) => ({ uid: f.uid, x: f.x, y: f.y, hp: Math.max(0, f.hp) / f.maxHp, sh: f.shield / f.maxHp, alive: f.alive, cast: t < f.busyUntil })),
      });
    }
    t += B.tick;
  }
  if (opts.record) {
    frames.push({ t: Math.round(t * 10) / 10, u: all.map((f) => ({ uid: f.uid, x: f.x, y: f.y, hp: Math.max(0, f.hp) / f.maxHp, sh: f.shield / f.maxHp, alive: f.alive, cast: false })) });
  }

  const s0 = alive(0);
  const s1 = alive(1);
  const winner: Side | null = s0.length && !s1.length ? 0 : s1.length && !s0.length ? 1 : null;
  const survivorsOf = winner === 0 ? s0 : winner === 1 ? s1 : [];
  return {
    winner,
    time: Math.round(t * 10) / 10,
    fighters: all,
    survivors: [s0.length, s1.length],
    commanderDamage: winner === null ? 0 : 15 + survivorsOf.reduce((n, f) => n + f.star, 0),
    timeline,
    frames: opts.record ? frames : undefined,
  };
}

/** Run many randomized fights from both sides; returns your win share and average fight time. */
export function winOdds(mine: Lineup, theirs: Lineup, runs = 50, seed = 1): { win: number; draw: number; avgTime: number } {
  let win = 0, draw = 0, time = 0;
  for (let i = 0; i < runs; i++) {
    const swap = i % 2 === 1;
    const r = swap ? simulate(theirs, mine, { seed: seed + i * 7919 }) : simulate(mine, theirs, { seed: seed + i * 7919 });
    const me = swap ? 1 : 0;
    if (r.winner === me) win++;
    else if (r.winner === null) draw++;
    time += r.time;
  }
  return { win: win / runs, draw: draw / runs, avgTime: time / runs };
}
