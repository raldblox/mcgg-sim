import { rankedFor } from "./field";
import { allowedRows, isLegal } from "./formation";
import { HEROES, HERO_BY_ID, type Hero } from "./heroes";
import { duel, type Ranked } from "./meta";
import { newUid } from "./optimize";
import { sparringSet } from "./reposition";
import { maxShopCost, rarityCaps, shopOdds } from "./rules";
import { COLS, ROWS, countSynergies, scoreLineup, type Lineup, type Unit } from "./score";
import { swapIn } from "./suggest";

// Capacity transition: you got one more slot (gift box or level-up). Keep the board, and find
// the best use of the new slot: one hero added on its best tile, or one hero added plus one swap.
// Judged in simulated fights against varied strong boards at the new capacity.

export type TransitionOption = {
  kind: "add" | "add+swap";
  lineup: Lineup;
  add: Hero;
  swapOut?: Hero;
  swapIn?: Hero;
  win: number; // share of fights won vs the sparring set at the new capacity
  unlocks: string[]; // synergy tiers turned on or raised
  odds: number; // % shop odds for the added hero's cost at the new capacity
};

export type NearbyBoard = { board: Ranked; changes: number; adds: Hero[]; removes: Hero[] };

export type TransitionPlan = {
  capacity: number;
  baseWin: number; // your board as it is (one empty slot) at the new capacity
  options: TransitionOption[];
  nearby: NearbyBoard[];
  fights: number;
};

function winVs(l: Lineup, opps: Ranked[]): number {
  let pts = 0;
  for (const o of opps) pts += duel(l, { ...o.lineup, level: l.level }).score;
  return opps.length ? pts / (opps.length * 2) : 0;
}

function unlocked(before: Lineup, after: Lineup): string[] {
  const b = new Map(countSynergies(before).map((a) => [a.name, a.tier?.n ?? 0]));
  return countSynergies(after).filter((a) => a.tier && a.tier.n > (b.get(a.name) ?? 0)).map((a) => `${a.name} ${a.tier!.n}`);
}

/** Add a hero on each legal empty tile (nobody else moves); keep the tile that fights best. */
function placeBest(l: Lineup, heroId: string, opps: Ranked[]): { lineup: Lineup; win: number } | null {
  const taken = new Set(l.units.filter((u) => !u.mountOf).map((u) => `${u.row}:${u.col}`));
  const probe: Unit = { uid: newUid(), heroId, star: 2, row: 0, col: 0 };
  let best: { lineup: Lineup; win: number } | null = null;
  const tiles: [number, number][] = [];
  for (const r of allowedRows(probe)) for (let c = 0; c < COLS; c++) if (!taken.has(`${r}:${c}`)) tiles.push([r, c]);
  if (!tiles.length) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!taken.has(`${r}:${c}`)) tiles.push([r, c]);
  // Few opponents for picking the tile, the full set for the final number.
  const quick = opps.slice(0, 4);
  for (const [r, c] of tiles) {
    const cand: Lineup = { ...l, units: [...l.units, { ...probe, row: r, col: c }] };
    if (!isLegal(cand) && tiles.length > 1) continue;
    const w = winVs(cand, quick);
    if (!best || w > best.win) best = { lineup: cand, win: w };
  }
  return best ? { lineup: best.lineup, win: winVs(best.lineup, opps) } : null;
}

export async function planNextCapacity(
  l: Lineup,
  opts: { onProgress?: (msg: string) => void; isCancelled?: () => boolean } = {},
): Promise<TransitionPlan | null> {
  const fighters = l.units.filter((u) => !u.mountOf);
  // If there is already a free slot, plan for it; otherwise for one more slot than the heroes on the
  // board (an over-capacity board plans from its real size). Nothing to add once 11 heroes are on.
  const capacity = l.units.length < l.level ? l.level : Math.min(11, Math.max(l.level, l.units.length) + 1);
  if (l.units.length >= capacity) return { capacity, baseWin: 0, options: [], nearby: [], fights: 0 };
  const next: Lineup = { ...l, level: capacity };
  const opps = sparringSet(capacity, 10);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  let fights = 0;
  const baseWin = winVs(next, opps);
  fights += opps.length * 2;

  // Candidates the shop can offer at the new capacity, within realistic 4/5-Gold counts.
  const caps = rarityCaps(capacity);
  const used = new Set(l.units.map((u) => u.heroId));
  const costCount = (c: number) => l.units.filter((u) => HERO_BY_ID[u.heroId].cost === c).length;
  const pool = HEROES.filter((h) =>
    !h.special && !used.has(h.id) && h.cost <= maxShopCost(capacity) && shopOdds(capacity, h.cost) > 0 &&
    (!(h.cost in caps) || costCount(h.cost) < caps[h.cost]));

  // Shortlist by power, then simulate.
  const shortlist = pool
    .map((h) => {
      const probe: Lineup = { ...next, units: [...next.units, { uid: "probe", heroId: h.id, star: 2, row: 0, col: 0 }] };
      return { h, p: scoreLineup(probe).power };
    })
    .sort((a, b) => b.p - a.p)
    .slice(0, 14);

  const options: TransitionOption[] = [];
  for (let i = 0; i < shortlist.length; i++) {
    if (opts.isCancelled?.()) return null;
    opts.onProgress?.(`Testing new heroes at capacity ${capacity}: ${i + 1}/${shortlist.length}`);
    await tick();
    const h = shortlist[i].h;
    const placed = placeBest(next, h.id, opps);
    if (!placed) continue;
    fights += opps.length * 2 + 8 * 20;
    options.push({
      kind: "add", lineup: placed.lineup, add: h, win: placed.win,
      unlocks: unlocked(next, placed.lineup), odds: shopOdds(capacity, h.cost),
    });
  }
  options.sort((a, b) => b.win - a.win);

  // Add + one swap: for the 3 best adds, try replacing one current hero (not the new one).
  const adds = options.slice(0, 3);
  for (let k = 0; k < adds.length; k++) {
    if (opts.isCancelled?.()) return null;
    opts.onProgress?.(`Trying add + one swap: ${k + 1}/${adds.length}`);
    await tick();
    const a = adds[k];
    const onBoard = new Set(a.lineup.units.map((u) => u.heroId));
    const swaps: { lineup: Lineup; out: Hero; inn: Hero; p: number }[] = [];
    for (const u of a.lineup.units) {
      if (u.mountOf || u.heroId === a.add.id) continue;
      for (const h of pool) {
        if (onBoard.has(h.id) || h.cost > HERO_BY_ID[u.heroId].cost + 1) continue;
        const cand = swapIn(a.lineup, u.uid, h.id);
        swaps.push({ lineup: cand, out: HERO_BY_ID[u.heroId], inn: h, p: scoreLineup(cand).power });
      }
    }
    swaps.sort((x, y) => y.p - x.p);
    for (const s of swaps.slice(0, 4)) {
      if (!isLegal(s.lineup)) continue;
      const w = winVs(s.lineup, opps);
      fights += opps.length * 2;
      if (w > a.win + 0.02) {
        options.push({
          kind: "add+swap", lineup: s.lineup, add: a.add, swapOut: s.out, swapIn: s.inn, win: w,
          unlocks: unlocked(next, s.lineup), odds: a.odds,
        });
      }
    }
  }
  options.sort((a, b) => b.win - a.win);

  // Strong collection boards at the new capacity that are only a few heroes away.
  const mine = new Set(fighters.map((u) => u.heroId));
  const nearby = rankedFor(capacity)
    .map((b) => {
      const theirs = b.lineup.units.filter((u) => !u.mountOf).map((u) => u.heroId);
      const adds = theirs.filter((id) => !mine.has(id)).map((id) => HERO_BY_ID[id]);
      const removes = [...mine].filter((id) => !theirs.includes(id)).map((id) => HERO_BY_ID[id]);
      return { board: b, changes: adds.length, adds, removes };
    })
    .filter((n) => n.changes <= 3)
    .sort((a, b) => a.changes - b.changes || b.board.winRate - a.board.winRate)
    .slice(0, 4);

  return { capacity, baseWin, options: dedupe(options).slice(0, 8), nearby, fights };
}

function dedupe(xs: TransitionOption[]): TransitionOption[] {
  const seen = new Set<string>();
  return xs.filter((o) => {
    const k = o.lineup.units.map((u) => u.heroId).sort().join();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export type RemovalOption = {
  lineup: Lineup;
  remove: Hero;
  removed: Hero[]; // heroes dropped to fit the capacity
  replaced: { out: Hero; in: Hero }[]; // heroes the shop doesn't offer at this capacity, swapped on their tile
  win: number;
  loses: string[];
};
export type ShrinkPlan = { capacity: number; options: RemovalOption[]; fights: number; replaced: { out: Hero; in: Hero }[] };

/** Heroes on the board that the shop can't realistically give you at this capacity. */
function offShop(l: Lineup, capacity: number): Unit[] {
  const max = maxShopCost(capacity);
  const caps = rarityCaps(capacity);
  const f = l.units.filter((u) => !u.mountOf && !HERO_BY_ID[u.heroId].special);
  const bad = f.filter((u) => HERO_BY_ID[u.heroId].cost > max);
  // Over the 4/5-Gold count: keep the strongest, the rest are off-shop.
  for (const c of [4, 5]) {
    const ok = f.filter((u) => HERO_BY_ID[u.heroId].cost === c && !bad.includes(u))
      .sort((a, b) => scoreLineup({ ...l, units: [b] }).power - scoreLineup({ ...l, units: [a] }).power);
    bad.push(...ok.slice(caps[c] ?? ok.length));
  }
  return bad;
}

/**
 * Capacity −1 (a lower commander level): the shop there offers fewer high-cost heroes. Heroes it
 * can't give you are swapped on their tile for the best hero it does offer; then the board drops
 * the heroes it will miss least until it fits.
 */
export async function planPrevCapacity(
  l: Lineup,
  opts: { onProgress?: (msg: string) => void; isCancelled?: () => boolean } = {},
): Promise<ShrinkPlan | null> {
  // Capacity 3 is the minimum (the game starts at level 3).
  const capacity = Math.max(3, l.units.length > l.level ? l.level : l.units.length - 1);
  const opps = sparringSet(Math.max(3, capacity), 10);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  let fights = 0;

  // 1. Shop rules: replace heroes the shop doesn't offer at this capacity.
  let base: Lineup = { ...l, level: capacity };
  const replaced: { out: Hero; in: Hero }[] = [];
  const max = maxShopCost(capacity);
  const caps = rarityCaps(capacity);
  const bad = offShop(base, capacity);
  for (let k = 0; k < bad.length; k++) {
    if (opts.isCancelled?.()) return null;
    opts.onProgress?.(`Capacity ${capacity} shop: replacing ${HERO_BY_ID[bad[k].heroId].name} (${k + 1}/${bad.length})`);
    await tick();
    const used = new Set(base.units.map((u) => u.heroId));
    const count = (c: number) => base.units.filter((u) => u.uid !== bad[k].uid && HERO_BY_ID[u.heroId].cost === c).length;
    const pool = HEROES.filter((h) =>
      !h.special && !used.has(h.id) && h.cost <= max && shopOdds(capacity, h.cost) > 0 &&
      (!(h.cost in caps) || count(h.cost) < caps[h.cost]));
    const ranked = pool
      .map((h) => ({ h, l: swapIn(base, bad[k].uid, h.id) }))
      .map((x) => ({ ...x, p: scoreLineup(x.l).power }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 6);
    let pick: { h: Hero; l: Lineup; w: number } | null = null;
    for (const r of ranked) {
      const w = winVs(r.l, opps);
      fights += opps.length * 2;
      if (!pick || w > pick.w) pick = { h: r.h, l: r.l, w };
    }
    if (pick) {
      replaced.push({ out: HERO_BY_ID[bad[k].heroId], in: pick.h });
      base = pick.l;
    } else {
      base = { ...base, units: base.units.filter((u) => u.uid !== bad[k].uid && u.mountOf !== bad[k].uid) };
    }
  }

  // 2. Fit the capacity: drop the hero whose loss hurts least (several when over capacity).
  const drop = (x: Lineup, uid: string): Lineup => ({
    ...x,
    units: x.units.filter((u) => u.uid !== uid).map((u) => (u.mountOf === uid ? { ...u, mountOf: undefined } : u)),
  });
  const bestDrop = (x: Lineup) => {
    let best: { lineup: Lineup; win: number } | null = null;
    for (const u of x.units.filter((v) => !v.mountOf)) {
      const cand = drop(x, u.uid);
      const w = winVs(cand, opps);
      fights += opps.length * 2;
      if (!best || w > best.win) best = { lineup: cand, win: w };
    }
    return best;
  };
  const fighters = base.units.filter((u) => !u.mountOf);
  const options: RemovalOption[] = [];
  if (base.units.length <= capacity) {
    options.push({ lineup: base, remove: fighters[0] && HERO_BY_ID[fighters[0].heroId], removed: [], replaced, win: winVs(base, opps), loses: lost(l, base) });
  } else {
    for (let i = 0; i < fighters.length; i++) {
      if (opts.isCancelled?.()) return null;
      opts.onProgress?.(`Capacity ${capacity}: testing which hero to drop (${i + 1}/${fighters.length})`);
      await tick();
      let cand = drop(base, fighters[i].uid);
      while (cand.units.length > capacity) {
        const b = bestDrop(cand);
        if (!b) break;
        cand = b.lineup;
      }
      const left = new Set(cand.units.map((u) => u.uid));
      const removed = fighters.filter((u) => !left.has(u.uid)).map((u) => HERO_BY_ID[u.heroId]);
      options.push({ lineup: cand, remove: HERO_BY_ID[fighters[i].heroId], removed, replaced, win: winVs(cand, opps), loses: lost(l, cand) });
      fights += opps.length * 2;
    }
  }
  options.sort((a, b) => b.win - a.win);
  const seen = new Set<string>();
  const uniq = options.filter((o) => {
    const k = o.lineup.units.map((u) => u.heroId).sort().join();
    return seen.has(k) ? false : (seen.add(k), true);
  });
  return { capacity, options: uniq.slice(0, 6), fights, replaced };
}

function lost(before: Lineup, after: Lineup): string[] {
  const a = new Map(countSynergies(after).map((x) => [x.name, x.tier?.n ?? 0]));
  return countSynergies(before)
    .filter((x) => x.tier && (a.get(x.name) ?? 0) < x.tier.n)
    .map((x) => `${x.name} ${x.tier!.n}`);
}

export type EvolutionPath = {
  pinned: Lineup;
  pinCapacity: number;
  boards: Record<number, Lineup>; // capacity -> board on the path
  wins: Record<number, number>; // capacity -> share of fights won vs that capacity's sparring set
};

/**
 * The pinned lineup's full evolution path, capacity 3–11: down by the shop rules (planPrevCapacity),
 * up by the best add (planNextCapacity). Evolving while pinned follows this path, so going down and
 * back up returns exactly to the pinned board.
 */
export async function buildEvolutionPath(
  pinned: Lineup,
  opts: { onProgress?: (msg: string) => void; isCancelled?: () => boolean } = {},
): Promise<EvolutionPath | null> {
  const pinCapacity = Math.max(3, Math.min(11, Math.max(pinned.level, pinned.units.length)));
  const start: Lineup = { ...pinned, level: pinCapacity };
  const boards: Record<number, Lineup> = { [pinCapacity]: start };
  let cur = start;
  for (let c = pinCapacity - 1; c >= 3; c--) {
    opts.onProgress?.(`Mapping the path down: capacity ${c}`);
    const plan = await planPrevCapacity({ ...cur, level: c + 1 }, { isCancelled: opts.isCancelled });
    if (!plan || !plan.options[0]) return null;
    cur = { ...plan.options[0].lineup, level: c };
    boards[c] = cur;
  }
  cur = start;
  for (let c = pinCapacity + 1; c <= 11; c++) {
    opts.onProgress?.(`Mapping the path up: capacity ${c}`);
    const full = { ...cur, level: c - 1 };
    const plan = await planNextCapacity(full, { isCancelled: opts.isCancelled });
    if (!plan) return null;
    if (!plan.options[0]) break;
    cur = { ...plan.options[0].lineup, level: c };
    boards[c] = cur;
  }
  const wins: Record<number, number> = {};
  for (const [c, l] of Object.entries(boards)) wins[+c] = winVs(l, sparringSet(+c, 10));
  return { pinned: start, pinCapacity, boards, wins };
}
