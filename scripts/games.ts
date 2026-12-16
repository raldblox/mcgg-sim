// Plays whole matches (round 1 to the end) between plans from the collections and stores how
// each plan finishes: average placement, top-4 and win rates, HP by stage, when the board comes
// online, and one typical game's board at the end of every stage (the economy path).
//   npm run games            -> src/data/s8/games.json
// Re-run after `npm run field` (plans come from field.json).
import { writeFileSync } from "node:fs";
import { rankedFor } from "../src/lib/field";
import { aggregate, playGame, type GameResult, type Plan } from "../src/lib/game";
import { encodeLineup } from "../src/lib/share";

const GAMES = Number(process.argv[2] ?? 900);

const plans: (Plan & { cap: number })[] = [];
const add = (cap: number, n: number, roll: "high" | "low") => {
  const boards = rankedFor(cap).filter((r) => (roll === "low" ? r.roll === "low" : !r.roll)).slice(0, n);
  boards.forEach((r, i) => plans.push({ id: `${roll}-${cap}-${i}`, focus: r.focus, target: r.lineup, roll, cap }));
};
add(11, 4, "high");
add(10, 14, "high");
add(9, 10, "high");
add(8, 6, "high");
for (const cap of [5, 6, 7, 8]) add(cap, 6, "low");

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const rand = rng(20261216);
const t = Date.now();
const results: GameResult[] = [];
for (let g = 0; g < GAMES; g++) {
  // 8 different plans per lobby, drawn evenly so every plan plays about as often.
  const lobby = [...plans].sort(() => rand() - 0.5).slice(0, 8);
  results.push(playGame(lobby, { seed: g + 1 }));
  if (g % 100 === 0) console.log(`game ${g}/${GAMES}`);
}
const stats = aggregate(results);

// A typical game per plan: the one whose placement is closest to the plan's average.
const out = plans.map((p) => {
  const s = stats.get(p.id)!;
  let typical: GameResult["players"][number] | null = null;
  for (const g of results) for (const r of g.players) {
    if (r.planId !== p.id) continue;
    if (!typical || Math.abs(r.place - s.avgPlace) < Math.abs(typical.place - s.avgPlace)) typical = r;
  }
  return {
    id: p.id, cap: p.cap, roll: p.roll, focus: p.focus, code: encodeLineup(p.target),
    games: s.games, avgPlace: +s.avgPlace.toFixed(2), top4: +s.top4.toFixed(3), first: +s.first.toFixed(3),
    online: s.avgOnline === null ? null : +s.avgOnline.toFixed(1),
    summon: s.avgSummon === null ? null : +s.avgSummon.toFixed(1), summonShare: +s.summonShare.toFixed(2),
    hp: s.hpByStage.map((x) => Math.round(x)),
    path: typical?.snapshots.map((x) => ({ s: x.stage, hp: x.hp, lv: x.level, g: x.gold, d: +x.done.toFixed(2), b: x.board.map((u) => `${u.heroId}:${u.star}`) })) ?? [],
  };
}).sort((a, b) => a.avgPlace - b.avgPlace);

writeFileSync(
  new URL("../src/data/s8/games.json", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"),
  JSON.stringify({ games: GAMES, plans: out }),
);
console.log(`${GAMES} games, ${plans.length} plans, ${Math.round((Date.now() - t) / 1000)} s`);
for (const p of out.slice(0, 12)) console.log(p.avgPlace.toFixed(2), (p.top4 * 100).toFixed(0) + "%", p.roll, `cap ${p.cap}`, p.focus);
