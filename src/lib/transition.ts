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

export type RemovalOption = { lineup: Lineup; remove: Hero; removed: Hero[]; win: number; loses: string[] };
export type ShrinkPlan = { capacity: number; options: RemovalOption[]; fights: number };

/** Capacity −1: drop the hero whose removal hurts least (nobody else moves). */
export async function planPrevCapacity(
  l: Lineup,
  opts: { onProgress?: (msg: string) => void; isCancelled?: () => boolean } = {},
): Promise<ShrinkPlan | null> {
  // Over capacity: shrink to fit the capacity; otherwise one fewer hero.
  const capacity = l.units.length > l.level ? l.level : Math.max(1, l.units.length - 1);
  const opps = sparringSet(Math.max(3, capacity), 10);
  let fights = 0;
  const drop = (x: Lineup, uid: string): Lineup => ({
    ...x,
    level: capacity,
    // A rider's mount stays behind as a normal unit on that tile.
    units: x.units.filter((u) => u.uid !== uid).map((u) => (u.mountOf === uid ? { ...u, mountOf: undefined } : u)),
  });
  // Greedy: keep dropping the hero whose loss hurts least until the board fits.
  const bestDrop = (x: Lineup) => {
    let best: { lineup: Lineup; win: number; uid: string } | null = null;
    for (const u of x.units.filter((v) => !v.mountOf)) {
      const cand = drop(x, u.uid);
      const w = winVs(cand, opps);
      fights += opps.length * 2;
      if (!best || w > best.win) best = { lineup: cand, win: w, uid: u.uid };
    }
    return best;
  };
  const fighters = l.units.filter((u) => !u.mountOf);
  const options: RemovalOption[] = [];
  for (let i = 0; i < fighters.length; i++) {
    if (opts.isCancelled?.()) return null;
    opts.onProgress?.(`Testing which hero to drop: ${i + 1}/${fighters.length}`);
    await new Promise((r) => setTimeout(r, 0));
    let cand = drop(l, fighters[i].uid);
    // Over capacity by more than one: finish with the best further drops.
    while (cand.units.length > capacity) {
      const b = bestDrop(cand);
      if (!b) break;
      cand = b.lineup;
    }
    const left = new Set(cand.units.map((u) => u.uid));
    const removed = fighters.filter((u) => !left.has(u.uid)).map((u) => HERO_BY_ID[u.heroId]);
    options.push({ lineup: cand, remove: HERO_BY_ID[fighters[i].heroId], removed, win: winVs(cand, opps), loses: lost(l, cand) });
    fights += opps.length * 2;
  }
  options.sort((a, b) => b.win - a.win);
  // Different first drops can end on the same board; keep one of each.
  const seen = new Set<string>();
  const uniq = options.filter((o) => {
    const k = o.lineup.units.map((u) => u.heroId).sort().join();
    return seen.has(k) ? false : (seen.add(k), true);
  });
  return { capacity, options: uniq.slice(0, 6), fights };
}

function lost(before: Lineup, after: Lineup): string[] {
  const a = new Map(countSynergies(after).map((x) => [x.name, x.tier?.n ?? 0]));
  return countSynergies(before)
    .filter((x) => x.tier && (a.get(x.name) ?? 0) < x.tier.n)
    .map((x) => `${x.name} ${x.tier!.n}`);
}
