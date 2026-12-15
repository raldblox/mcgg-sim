import { skillExtras, skillModel } from "./heroStats";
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
  splashRadius: 1, // default area radius when a skill has none
  falloffPerTarget: 0.12, // "DMG decreases with the number of enemies hit": -12% per extra enemy…
  falloffFloor: 0.45, // …down to 45% each
  lineWidth: 0.6, // line skills hit enemies within this distance of the line
  diveRange: 3, // Helcurt/Karina blink to the furthest enemy within 3 tiles (in-game text)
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
  penPct: number; // items: % of target DEF ignored
  skillBonus: number; // items: % extra skill damage
  manaCast: number; // items: mana kept after casting
  hpHit: number; // items: % of target Max HP added to basic ATKs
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
      penPct: p.penPct, skillBonus: p.skillBonus, manaCast: p.manaCast, hpHit: p.hpHit,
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
    const defEff = Math.max(0, tgt.def - src.pen) * (1 - src.penPct / 100);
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
        f.mana = f.manaCast;
        f.firstCast = false;
        f.casts++;
        f.busyUntil = t + B.castTime;
        f.shield += f.extras.shieldFlat + (f.extras.shieldPct / 100) * f.maxHp;
        const m = skillModel(f.heroId);
        const foes = alive(tgt.side);
        const r = m.r ?? B.splashRadius;
        const near = (c: FighterState, rad: number) => foes.filter((e) => dist(e, c) <= rad + 0.01);
        const landNext = (e: FighterState) => {
          const dx = f.x - e.x, dy = f.y - e.y, len = Math.hypot(dx, dy) || 1;
          f.x = e.x + (dx / len) * 0.9;
          f.y = e.y + (dy / len) * 0.9;
        };
        let center = tgt;
        // Divers: first cast blinks/dashes to the furthest enemy within 3 tiles and stays on it.
        if (m.move === "dive3" && f.casts === 1) {
          const inReach = foes.filter((e) => dist(f, e) <= B.diveRange + 0.01);
          const far = (inReach.length ? inReach : foes).reduce((a, b) => (dist(f, b) > dist(f, a) ? b : a), tgt);
          landNext(far);
          f.target = far;
          center = far;
        }
        // Crowd skills aim at the enemy with the most others around it (within reach); leapers land there.
        if (m.shape === "crowd") {
          const reach = m.move === "leap" ? (m.reach ?? 3) : Math.max(f.range, 4);
          const pool = foes.filter((e) => dist(f, e) <= reach + 0.01);
          const cands = pool.length ? pool : foes;
          center = cands.reduce((a, b) => (near(b, r).length > near(a, r).length ? b : a), cands[0]);
          if (m.move === "leap") { landNext(center); f.target = center; }
        }
        const total = f.atk * (f.skillPct / 100) * (1 + f.skillBonus / 100);
        const fall = (n: number) => (n <= 1 ? 1 : Math.max(B.falloffFloor, 1 - B.falloffPerTarget * (n - 1)));
        const area = (victims: FighterState[]) => {
          const v = victims.length ? victims : [center];
          for (const e of v) hit(f, e, total * fall(v.length));
        };
        if (total > 0) {
          switch (m.shape) {
            case "single": hit(f, center, total); break;
            case "splash": case "crowd": area(near(center, r)); break;
            case "around": area(near(f, r)); break;
            case "line": {
              const dx = center.x - f.x, dy = center.y - f.y, len = Math.hypot(dx, dy) || 1;
              area(foes.filter((e) => {
                const ex = e.x - f.x, ey = e.y - f.y;
                const along = (ex * dx + ey * dy) / len;
                return along > 0 && along <= f.range + 2 && Math.abs(ex * dy - ey * dx) / len <= B.lineWidth;
              }));
              break;
            }
            case "spread": {
              // Hits scattered over different enemies (Popol's spears reach the back line too).
              const pool = m.inRange ? foes.filter((e) => dist(f, e) <= f.range + 0.01) : foes;
              const list = pool.length ? [...pool] : [center];
              if (rand) list.sort(() => rand() - 0.5);
              else list.sort((a, b) => dist(f, a) - dist(f, b));
              const hits = Math.max(1, m.hits ?? 1);
              for (let k = 0; k < hits; k++) hit(f, list[k % list.length], total / hits);
              break;
            }
            case "all": area(foes.filter((e) => dist(f, e) <= f.range + 0.01)); break;
          }
        }
        const stun = Math.max(f.extras.stun, m.stun ?? 0);
        if (stun && center.alive) center.stunUntil = Math.max(center.stunUntil, t + stun);
        continue;
      }
      if (t >= f.nextAttack) {
        hit(f, tgt, f.atk * f.basicMult + (tgt.maxHp * f.hpHit) / 100);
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
