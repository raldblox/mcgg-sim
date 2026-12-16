import { simulate } from "./battle";
import { fillCrystals } from "./crystal";
import { HEROES, HERO_BY_ID, defaultRow } from "./heroes";
import { ECONOMY, EXP_TO_REACH, POOL_COPIES, SHOP_ODDS, baseDamage } from "./rules";
import { CHRONO_WANDERERS, countSynergies, summonUnit, unitBase, type Lineup, type Unit } from "./score";

// A whole match, round 1 to the end: 8 players share one hero pool, earn gold (base, interest,
// streaks), level up with EXP, roll 5-hero shops at the real odds, buy copies (3 = 2★, 9 = 3★),
// and fight each round with whatever they have. Each player follows a PLAN: a final board from the
// collection (high roll: econ, level fast, 2★ board; low roll: stay low and reroll cheap 3★).
// Early boards are 1★ cheap heroes; target heroes take over as copies arrive.
//
// The economy numbers come from lib/rules.ts (Encyclopedia). Not published, so assumed here
// (shown in the app): round structure, starting HP, creep-round gold, bench size, and how a
// player decides to level, roll and buy.

export const GAME = {
  players: 8,
  startHp: 100,
  bench: 8,
  /** Stage I is creeps only; later stages: 5 player rounds then 1 creep round. */
  stage1Rounds: 3,
  roundsPerStage: 6,
  creepRound: 6,
  maxStage: 8,
  creepGold: 3,
  /** Commanders can't be compared, so bots get none; you can add yours (Chou). */
  econFloor: 20, // interest is capped at 20 gold (2 per 10, max 4)
  maxRollsPerRound: 25,
  crystalFromStage: 2, // Choice Magic Crystal at the start of stage II
  /** Chrono Wanderer joins at 100 Echo Energy (1★) and is assumed grown to 2★ at this much energy. */
  wandererGrowsAt: 200,
  /** Echomancers an opener runs while charging (Echomancer 4 from 1–3 Gold heroes). */
  openerEchomancers: 4,
};

/** Level a high-roll player aims for at each stage and round (standard curve). */
function curve(stage: number, round: number): number {
  if (stage <= 1) return 3;
  if (stage === 2) return round <= 3 ? 4 : 5;
  if (stage === 3) return round <= 3 ? 6 : 7;
  if (stage === 4) return 8;
  if (stage === 5) return 9;
  return 10;
}

export type Plan = {
  id: string;
  focus: string;
  /** The board this player builds toward. */
  target: Lineup;
  roll: "high" | "low";
};

export type StageSnapshot = {
  stage: number;
  hp: number;
  level: number;
  gold: number;
  board: { heroId: string; star: number }[];
  /** Share of the target board's heroes on the board at the target star. */
  done: number;
};

export type PlayerResult = {
  planId: string;
  place: number; // 1..8
  hp: number;
  snapshots: StageSnapshot[];
  /** First round index where the full target board was out (null = never). */
  onlineRound: number | null;
  wins: number;
  losses: number;
  rolls: number;
  /** Round the Chrono Wanderer reached 2★ (Echomancer opener), null if it never did / no opener. */
  summonRound: number | null;
};

export type GameResult = { players: PlayerResult[]; rounds: number };

type Player = {
  plan: Plan;
  hp: number;
  gold: number;
  level: number;
  exp: number;
  copies: Map<string, number>;
  streak: number; // +wins / -losses
  energy: number; // Echo Energy
  milestones: Set<number>;
  wanderer: string;
  gifts: Set<string>;
  dead: number | null; // round of elimination
  result: PlayerResult;
  needs: Map<string, number>; // copies wanted per target hero
  rolledDown: boolean;
  commander?: { win: number; loss: number };
  echoPlan: boolean; // the plan keeps a Chrono Wanderer, so it opens with Echomancers
  openerSold: boolean;
};

const COPIES_FOR = { 1: 1, 2: 3, 3: 9 } as const;
const starOf = (n: number): 0 | 1 | 2 | 3 => (n >= 9 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0);
const SHOP_HEROES = HEROES.filter((h) => !h.special);
const BY_COST: Record<number, string[]> = {};
for (const h of SHOP_HEROES) (BY_COST[h.cost] ??= []).push(h.id);

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function needsFor(target: Lineup): Map<string, number> {
  const m = new Map<string, number>();
  for (const u of target.units) {
    if (HERO_BY_ID[u.heroId].special) continue;
    m.set(u.heroId, Math.max(m.get(u.heroId) ?? 0, COPIES_FOR[u.star]));
  }
  return m;
}

/** The highest capacity a low-roll plan stays at while rerolling. */
const rerollLevel = (p: Plan) => Math.min(p.target.level, 8);

export type GameOptions = {
  seed?: number;
  /** Extra gold per win/loss for player 0 (e.g. Chou). */
  commander?: { win: number; loss: number };
};

/** Play one match. plans[0] is "you" in the results' order (results keep the plans' order). */
export function playGame(plans: Plan[], opts: GameOptions = {}): GameResult {
  const rand = rng(opts.seed ?? 1);
  const pool = new Map<string, number>(SHOP_HEROES.map((h) => [h.id, POOL_COPIES[h.cost] ?? 0]));
  const players: Player[] = plans.map((plan, i) => ({
    plan, hp: GAME.startHp, gold: ECONOMY.startGold, level: ECONOMY.startLevel, exp: 0,
    copies: new Map(), streak: 0, energy: 0, milestones: new Set(), gifts: new Set(),
    wanderer: CHRONO_WANDERERS[Math.floor(rand() * 3)], dead: null, rolledDown: false,
    echoPlan: !!summonUnit({ ...plan.target, noSummon: false }), openerSold: false,
    needs: needsFor(plan.target),
    commander: i === 0 ? opts.commander : undefined,
    result: { planId: plan.id, place: 0, hp: 0, snapshots: [], onlineRound: null, wins: 0, losses: 0, rolls: 0, summonRound: null },
  }));

  const take = (id: string) => {
    const left = pool.get(id) ?? 0;
    if (left <= 0) return false;
    pool.set(id, left - 1);
    return true;
  };
  const give = (p: Player, id: string) => p.copies.set(id, (p.copies.get(id) ?? 0) + 1);

  const shopRoll = (level: number): string[] => {
    const odds = SHOP_ODDS[Math.max(3, Math.min(10, level))];
    const out: string[] = [];
    for (let i = 0; i < ECONOMY.shopSize; i++) {
      let r = rand() * 100, cost = 1;
      for (const c of [1, 2, 3, 4, 5]) { r -= odds[c] ?? 0; if (r < 0) { cost = c; break; } }
      const ids = BY_COST[cost] ?? [];
      const total = ids.reduce((t, id) => t + (pool.get(id) ?? 0), 0);
      if (!total) continue;
      let k = rand() * total;
      for (const id of ids) { k -= pool.get(id) ?? 0; if (k < 0) { out.push(id); break; } }
    }
    return out;
  };

  const owned = (p: Player) => [...p.copies.entries()].filter(([, n]) => n > 0);
  const missing = (p: Player) => [...p.needs.entries()].some(([id, n]) => (p.copies.get(id) ?? 0) < n);
  const lowDone = (p: Player) =>
    ![...p.needs.entries()].some(([id, n]) => n >= 9 && (p.copies.get(id) ?? 0) < 9);

  // Echomancer opener (owner, in game): plans that keep a Chrono Wanderer (Echomancer 2 in the final board,
  // often one Echomancer + a blessing) open with Echomancer 4 from cheap Echomancers to build Echo Energy
  // fast. Once the summon is 2★, the extra Echomancers are sold and the real lineup goes in.
  const echoPlan = (p: Player) => p.echoPlan;
  const charging = (p: Player) => p.echoPlan && p.energy < GAME.wandererGrowsAt;
  const value = (p: Player, id: string, n: number) => {
    const star = starOf(n);
    if (!star) return 0;
    const v = unitBase({ uid: "v", heroId: id, star, row: 0, col: 0 });
    const opener = charging(p) && HERO_BY_ID[id].traits.includes("Echomancer");
    return v * (p.needs.has(id) ? 1.35 : 1) * (opener ? 2 : 1);
  };

  const sellExtras = (p: Player) => {
    const cap = p.level + GAME.bench;
    const list = owned(p);
    if (list.length <= cap) return;
    const extras = list
      .filter(([id]) => !p.needs.has(id))
      .sort((a, b) => value(p, a[0], a[1]) - value(p, b[0], b[1]));
    for (const [id, n] of extras.slice(0, list.length - cap)) {
      p.copies.delete(id);
      pool.set(id, (pool.get(id) ?? 0) + n);
      p.gold += HERO_BY_ID[id].cost * n; // sold at cost (assumption: full refund)
    }
  };

  const buyFrom = (p: Player, shop: string[], floor: number, early: boolean) => {
    for (const id of shop) {
      const cost = HERO_BY_ID[id].cost;
      if (p.gold < cost) continue;
      const have = p.copies.get(id) ?? 0;
      const need = p.needs.get(id) ?? 0;
      let buy = false;
      const echoHeroes = owned(p).filter(([x]) => HERO_BY_ID[x].traits.includes("Echomancer")).length;
      if (need && have < need) buy = true;
      // Opener: cheap Echomancers up to Echomancer 4 while the Wanderer hasn't grown yet.
      else if (!have && charging(p) && echoHeroes < GAME.openerEchomancers &&
        HERO_BY_ID[id].traits.includes("Echomancer") && cost <= 3) buy = true;
      else if (!need && p.gold - cost >= floor) {
        const distinct = owned(p).length;
        // Fillers: fill empty slots, pair cheap heroes toward 2★, and upgrade the weakest slot.
        if (distinct < p.level) buy = true;
        else if (have > 0 && have < 3 && cost <= 3) buy = true;
        else if (!early || cost <= 2) {
          const weakest = owned(p).map(([x, n]) => value(p, x, n)).sort((a, b) => b - a)[p.level - 1] ?? 0;
          if (value(p, id, 1) > weakest * 1.15) buy = true;
        }
      }
      if (buy && take(id)) {
        p.gold -= cost;
        give(p, id);
      }
    }
    sellExtras(p);
  };

  const levelUp = (p: Player) => {
    let need = EXP_TO_REACH[p.level + 1];
    while (need !== undefined && p.exp >= need) {
      p.exp -= need;
      p.level++;
      need = EXP_TO_REACH[p.level + 1];
    }
  };

  const giftCheck = (p: Player, board: Lineup) => {
    const spectre = countSynergies(board).find((a) => a.name === "SPECTRE")?.count ?? 0;
    const gift = (fromCosts: number[], key: string) => {
      if (p.gifts.has(key)) return;
      const trigger = owned(p).some(([id, n]) =>
        n >= 3 && HERO_BY_ID[id].traits.includes("SPECTRE") && fromCosts.includes(HERO_BY_ID[id].cost));
      if (!trigger) return;
      p.gifts.add(key);
      const higher = SHOP_HEROES.filter((h) => h.traits.includes("SPECTRE") && h.cost > Math.max(...fromCosts));
      const pick = higher.find((h) => p.needs.has(h.id) && (p.copies.get(h.id) ?? 0) < (p.needs.get(h.id) ?? 0)) ??
        higher[Math.floor(rand() * higher.length)];
      if (pick && take(pick.id)) give(p, pick.id);
    };
    if (spectre >= 2) gift([1, 2], "s2");
    if (spectre >= 4) gift([3, 4], "s4");
    if (spectre >= 6 && (p.copies.get("valentina") ?? 0) >= 3 && !p.gifts.has("alpha")) {
      p.gifts.add("alpha");
      give(p, "alpha");
    }
  };

  /** The board a player fields: target heroes first, then the strongest of the rest, on target tiles. */
  const boardOf = (p: Player, stage: number): Lineup => {
    const t = p.plan.target;
    const chosen = owned(p)
      .map(([id, n]) => ({ id, n, v: value(p, id, n) }))
      .sort((a, b) => b.v - a.v)
      .slice(0, p.level);
    const taken = new Set<string>();
    const units: Unit[] = [];
    const tUnit = new Map(t.units.filter((u) => !u.mountOf).map((u) => [u.heroId, u]));
    // Target heroes keep the target's tiles, carries and items of the plan (Lightstick, Mech Platform).
    for (const c of chosen) {
      const tu = tUnit.get(c.id);
      if (!tu) continue;
      units.push({
        uid: `p${c.id}`, heroId: c.id, star: starOf(c.n) as 1 | 2 | 3, row: tu.row, col: tu.col,
        carry: tu.carry, lightstick: tu.lightstick, mecha: tu.mecha,
      });
      taken.add(`${tu.row}:${tu.col}`);
    }
    // Mounts of the plan ride with their rider when both are out.
    for (const m of t.units.filter((u) => u.mountOf)) {
      const rider = t.units.find((u) => u.uid === m.mountOf);
      const c = chosen.find((x) => x.id === m.heroId);
      const r = rider && units.find((u) => u.heroId === rider.heroId);
      if (c && r && !units.some((u) => u.heroId === m.heroId)) {
        units.push({ uid: `p${c.id}`, heroId: c.id, star: starOf(c.n) as 1 | 2 | 3, row: r.row, col: r.col, mountOf: r.uid });
      }
    }
    const order = [3, 2, 4, 1, 5, 0, 6];
    for (const c of chosen) {
      if (units.some((u) => u.heroId === c.id)) continue;
      const pref = defaultRow(HERO_BY_ID[c.id]);
      const rows = pref === 0 ? [0, 1, 2] : pref === 1 ? [1, 2, 0] : [2, 1, 0];
      let placed = false;
      for (const row of rows) {
        for (const col of order) {
          if (taken.has(`${row}:${col}`)) continue;
          units.push({ uid: `p${c.id}`, heroId: c.id, star: starOf(c.n) as 1 | 2 | 3, row, col });
          taken.add(`${row}:${col}`);
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
    let l: Lineup = {
      title: p.plan.focus, level: p.level, units, bonus: {}, lightstickCounts: false,
      wanderer: p.wanderer, noSummon: p.energy < 100,
      wandererStar: p.energy >= GAME.wandererGrowsAt ? 2 : 1,
    };
    if (stage >= GAME.crystalFromStage) {
      const holder = t.units.find((u) => u.crystal);
      const mine = holder && l.units.find((u) => u.heroId === holder.heroId);
      l = mine
        ? { ...l, units: l.units.map((u) => (u === mine ? { ...u, crystal: holder!.crystal } : u)) }
        : fillCrystals(l, 1);
    }
    return l;
  };

  const echo = (p: Player, board: Lineup) => {
    const n = countSynergies(board).find((a) => a.name === "Echomancer")?.count ?? 0;
    const tier = n >= 6 ? 6 : n >= 4 ? 4 : n >= 2 ? 2 : 0;
    if (!tier) return;
    const allies = board.units.filter((u) => !u.mountOf).length;
    const gain = { 2: [6, 1], 4: [16, 2], 6: [22, 3] }[tier]!;
    p.energy = Math.min(999, p.energy + gain[0] + gain[1] * allies);
    // The summon is 2★: sell the opener's extra Echomancers (the plan's own stay).
    if (p.echoPlan && !p.openerSold && p.energy >= GAME.wandererGrowsAt) {
      p.openerSold = true;
      p.result.summonRound = roundIndex;
      for (const [id, n] of owned(p)) {
        if (!HERO_BY_ID[id].traits.includes("Echomancer") || p.needs.has(id)) continue;
        p.copies.delete(id);
        pool.set(id, (pool.get(id) ?? 0) + n);
        p.gold += HERO_BY_ID[id].cost * n;
      }
    }
    // Milestone rewards (gold and EXP only; chests and free heroes aren't modelled).
    const rewards: [number, number, number][] = [[300, 17, 12], [600, 28, 0], [999, 30, 0]];
    for (const [at, gold, exp] of rewards) {
      if (p.energy >= at && !p.milestones.has(at)) {
        p.milestones.add(at);
        p.gold += gold;
        p.exp += exp;
        levelUp(p);
      }
    }
  };

  let roundIndex = 0;
  let deaths = 0;
  const alive = () => players.filter((p) => p.dead === null);

  outer: for (let stage = 1; stage <= GAME.maxStage; stage++) {
    const rounds = stage === 1 ? GAME.stage1Rounds : GAME.roundsPerStage;
    for (let round = 1; round <= rounds; round++) {
      roundIndex++;
      const creep = stage === 1 || round === GAME.creepRound;

      // ---- Income, EXP, shopping ----
      for (const p of alive()) {
        if (roundIndex > 1) {
          const interest = Math.min(ECONOMY.interestCap, Math.floor(p.gold / 10) * ECONOMY.interestPer10);
          const streak = Math.abs(p.streak) >= 2
            ? ECONOMY.streakSteps[Math.min(ECONOMY.streakSteps.length - 1, Math.abs(p.streak) - 2)]
            : 0;
          p.gold += ECONOMY.baseGold + (ECONOMY.stageBonus[stage] ?? 0) + interest + streak;
          p.exp += ECONOMY.freeExp;
          levelUp(p);
        }
        // Level toward the plan's curve.
        const low = p.plan.roll === "low";
        const goal = low && !lowDone(p) && stage < 5
          ? Math.min(curve(stage, round), rerollLevel(p.plan))
          : curve(stage, round);
        const buyExp = () => { p.gold -= ECONOMY.expCost; p.exp += ECONOMY.expPerBuy; levelUp(p); };
        while (p.level < goal && p.level < 10 && p.gold >= ECONOMY.expCost) buyExp();
        // Interest stops at 20 gold, so a high roll puts gold above 20 into levels (fast 8, then 9).
        if (!low && stage >= 2) {
          const cap = stage === 2 ? 6 : stage === 3 ? 8 : stage === 4 ? 9 : 10;
          while (p.level < cap && p.gold - ECONOMY.expCost >= GAME.econFloor + 10) buyExp();
        }
        // Low roll: get to the reroll capacity early (by stage III), then keep the gold for rolling.
        if (low && !lowDone(p) && stage >= 2) {
          while (p.level < rerollLevel(p.plan) && p.gold - ECONOMY.expCost >= (stage >= 3 ? 0 : GAME.econFloor)) buyExp();
        }
        if (low && lowDone(p)) {
          while (p.level < 9 && p.gold - ECONOMY.expCost >= GAME.econFloor) buyExp();
        }
        const early = stage <= 3;
        // Rolling: high roll rolls down once on reaching 8 and then spends above 20 from level 7;
        // low roll slow-rolls above 20 at its reroll level; anyone rolls everything when HP is low.
        let floor = Infinity;
        if (low && p.level >= rerollLevel(p.plan) && !lowDone(p)) floor = GAME.econFloor;
        if (low && lowDone(p)) floor = GAME.econFloor;
        if (!low && p.level >= 7) floor = GAME.econFloor + 10;
        if (!low && p.level >= 8) {
          if (!p.rolledDown) { floor = 8; p.rolledDown = true; } else floor = GAME.econFloor;
        }
        if (stage >= 3 && p.hp <= 60) floor = Math.min(floor, GAME.econFloor); // stabilize
        if (p.hp <= 35) floor = 0;
        if (!missing(p) && p.level >= 8) floor = Math.max(floor, GAME.econFloor + 30);
        const buyFloor = Math.min(floor, stage <= 2 ? 4 : 10);
        buyFrom(p, shopRoll(p.level), buyFloor === Infinity ? 0 : buyFloor, early);
        let rolls = 0;
        while (floor !== Infinity && p.gold - ECONOMY.refreshCost >= floor && (missing(p) || p.hp <= 60) && rolls < GAME.maxRollsPerRound) {
          p.gold -= ECONOMY.refreshCost;
          rolls++;
          buyFrom(p, shopRoll(p.level), floor, early);
        }
        p.result.rolls += rolls;
      }

      // ---- Fights ----
      const boards = new Map<Player, Lineup>();
      for (const p of alive()) {
        const b = boardOf(p, stage);
        giftCheck(p, b);
        boards.set(p, b);
        if (p.result.onlineRound === null && ![...p.needs.entries()].some(([id, n]) => {
          const u = b.units.find((x) => x.heroId === id);
          return !u || COPIES_FOR[u.star] < n;
        })) p.result.onlineRound = roundIndex;
      }
      if (creep) {
        for (const p of alive()) { p.gold += stage === 1 ? 1 : GAME.creepGold; echo(p, boards.get(p)!); }
      } else {
        const order = alive().sort(() => rand() - 0.5);
        for (let i = 0; i < order.length; i += 2) {
          const a = order[i];
          const b = order[i + 1] ?? order[(i + 2) % order.length]; // odd one out fights a copy
          const ghost = !order[i + 1];
          const r = simulate(boards.get(a)!, boards.get(b)!, { seed: Math.floor(rand() * 1e9) + 1 });
          const dmg = (side: 0 | 1) => baseDamage(stage, round) +
            r.fighters.filter((f) => f.side === side && f.alive).reduce((t, f) => t + f.star, 0);
          const result = (p: Player, won: boolean | null, hurt: number) => {
            if (won) { p.streak = p.streak > 0 ? p.streak + 1 : 1; p.gold += ECONOMY.winGold + (p.commander?.win ?? 0); p.result.wins++; }
            else { p.streak = p.streak < 0 ? p.streak - 1 : -1; p.hp -= hurt; p.gold += p.commander?.loss ?? 0; p.result.losses++; }
          };
          if (r.winner === 0) { result(a, true, 0); if (!ghost) result(b, false, dmg(0)); }
          else if (r.winner === 1) { result(a, false, dmg(1)); if (!ghost) result(b, true, 0); }
          else { result(a, false, baseDamage(stage, round)); if (!ghost) result(b, false, baseDamage(stage, round)); }
          echo(a, boards.get(a)!);
          if (!ghost) echo(b, boards.get(b)!);
        }
        const dying = alive().filter((p) => p.hp <= 0).sort((x, y) => x.hp - y.hp);
        for (const p of dying) {
          p.dead = roundIndex;
          p.result.place = GAME.players - deaths;
          deaths++;
          // Their heroes go back to the pool.
          for (const [id, n] of p.copies) if (!HERO_BY_ID[id].special) pool.set(id, (pool.get(id) ?? 0) + n);
        }
      }

      if (round === rounds) {
        for (const p of players) {
          if (p.dead !== null && p.dead < roundIndex) continue;
          const b = boards.get(p);
          if (!b) continue;
          const tIds = [...p.needs.keys()];
          const done = tIds.length
            ? tIds.filter((id) => { const u = b.units.find((x) => x.heroId === id); return u && COPIES_FOR[u.star] >= p.needs.get(id)!; }).length / tIds.length
            : 0;
          p.result.snapshots.push({
            stage, hp: Math.max(0, p.hp), level: p.level, gold: p.gold, done,
            board: b.units.filter((u) => !u.mountOf || true).map((u) => ({ heroId: u.heroId, star: u.star })),
          });
        }
      }
      if (alive().length <= 1) break outer;
    }
  }

  // Survivors: placed by HP.
  const left = alive().sort((a, b) => b.hp - a.hp);
  left.forEach((p, i) => (p.result.place = i + 1));
  for (const p of players) p.result.hp = Math.max(0, p.hp);
  return { players: players.map((p) => p.result), rounds: roundIndex };
}

export type PlanStats = {
  planId: string;
  games: number;
  avgPlace: number;
  top4: number; // share of games in the top 4
  first: number; // share of games won
  avgOnline: number | null; // average round the full target board was out
  avgSummon: number | null; // average round the Chrono Wanderer reached 2★
  summonShare: number; // share of games where it did
  hpByStage: number[]; // average HP at the end of each stage (dead = 0)
};

/** Aggregate many games into per-plan stats. */
export function aggregate(results: GameResult[]): Map<string, PlanStats> {
  const acc = new Map<string, { n: number; place: number; top4: number; first: number; online: number[]; summon: number[]; hp: number[][] }>();
  for (const g of results) {
    for (const p of g.players) {
      const a = acc.get(p.planId) ?? { n: 0, place: 0, top4: 0, first: 0, online: [], summon: [], hp: [] };
      if (p.summonRound !== null) a.summon.push(p.summonRound);
      a.n++;
      a.place += p.place;
      if (p.place <= 4) a.top4++;
      if (p.place === 1) a.first++;
      if (p.onlineRound !== null) a.online.push(p.onlineRound);
      for (let s = 1; s <= GAME.maxStage; s++) {
        const snap = p.snapshots.find((x) => x.stage === s);
        (a.hp[s - 1] ??= []).push(snap ? snap.hp : 0);
      }
      acc.set(p.planId, a);
    }
  }
  const out = new Map<string, PlanStats>();
  for (const [id, a] of acc) {
    out.set(id, {
      planId: id, games: a.n, avgPlace: a.place / a.n, top4: a.top4 / a.n, first: a.first / a.n,
      avgOnline: a.online.length ? a.online.reduce((x, y) => x + y, 0) / a.online.length : null,
      avgSummon: a.summon.length ? a.summon.reduce((x, y) => x + y, 0) / a.summon.length : null,
      summonShare: a.summon.length / a.n,
      hpByStage: a.hp.map((xs) => xs.reduce((x, y) => x + y, 0) / Math.max(1, xs.length)),
    });
  }
  return out;
}

/** Stage-round label like "4-2" for a round index. */
export function roundLabel(index: number): string {
  if (index <= GAME.stage1Rounds) return `1-${index}`;
  const k = index - GAME.stage1Rounds - 1;
  return `${2 + Math.floor(k / GAME.roundsPerStage)}-${(k % GAME.roundsPerStage) + 1}`;
}
