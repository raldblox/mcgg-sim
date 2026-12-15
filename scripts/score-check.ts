import { autoArrange, fillBoard, suggestMoves } from "../src/lib/suggest";
import { commanderFit } from "../src/lib/commanders";
import { autoPlace, optimize } from "../src/lib/optimize";
import { scoreLineup, type Lineup } from "../src/lib/score";
import { encodeLineup, decodeLineup } from "../src/lib/share";

const mk = (title: string, ids: string[], level: number, bonus: Record<string, number> = {}): Lineup => {
  const units = autoPlace(ids, 2);
  const fan = units.find((u) => u.carry);
  if (ids.some((i) => ["miya","edith","lolita","fanny","zhuxin","cici"].includes(i)) && fan) fan.lightstick = true;
  return { title, level, units, bonus, lightstickCounts: false };
};

const boards: Lineup[] = [
  mk("SPECTRE+Mage+Balmond", ["hilda","mathilda","atlas","valentina","alpha","vale","lucy","pharsa","balmond","terizla"], 10, { SPECTRE: 1 }),
  mk("Starbelle6 Melissa Popol", ["melissa","popol","kupa","kadita","hylos","miya","edith","fanny","lolita","zhuxin"], 10, { Starbelle: 1 }),
  mk("SPECTRE6+Starbelle4 (user old)", ["yi-sun-shin","hilda","mathilda","atlas","valentina","alpha","fanny","lolita","edith","zhuxin"], 10),
  mk("Random junk", ["angela","grock","leo","uranus","harley","juvia","aldous","sora","nana","bane"], 10),
];
for (const b of boards) {
  const s = scoreLineup(b);
  console.log(b.title.padEnd(34), "power", s.power, s.grade, "off", s.offense, "def", s.defense, "util", s.utility,
    "gain", s.offenseGain.toFixed(2), s.defenseGain.toFixed(2));
  console.log("   ", s.active.filter(a=>a.tier).map(a=>`${a.name} ${a.count}`).join(", "));
}
const code = encodeLineup(boards[1]);
const back = decodeLineup(code)!;
console.log("share roundtrip", code.length, scoreLineup(back).power === scoreLineup(boards[1]).power);

for (const level of [6, 8, 9, 10]) {
  const t = Date.now();
  const sug = optimize({ level, locked: [], banned: [], bonus: {}, lightstickCounts: false, star: 2, includeSpecial: false, maxCost: 5 });
  const top = sug[0];
  const s = scoreLineup(top.lineup);
  console.log(`L${level} best`, top.power, s.grade, `${Date.now()-t}ms`, top.lineup.units.map(u=>u.heroId).join(" "));
  console.log("   ", s.active.filter(a=>a.tier).map(a=>`${a.name} ${a.count}`).join(", "));
}

{
  // Commander: survives the share link, old links without it still decode, power unchanged.
  const withC: Lineup = { ...boards[0], commander: { id: "chou", level: 2 } };
  const back2 = decodeLineup(encodeLineup(withC))!;
  console.log("commander roundtrip", JSON.stringify(back2.commander), "old link", decodeLineup(code)!.commander === undefined,
    "power unchanged", scoreLineup(withC).power === scoreLineup(boards[0]).power);
  for (const b of boards) {
    const f = commanderFit({ ...b, commander: { id: "chou", level: 1 } })!;
    console.log("chou fit", b.title.padEnd(32), f.verdict, "needs L" + f.needsLevel);
  }
}

{
  // Suggestions: next best adds on a partial board, best swaps on a full one, auto-arrange and fill.
  const partial: Lineup = { ...boards[0], units: boards[0].units.slice(0, 6), level: 10 };
  let t = Date.now();
  const adds = suggestMoves(partial);
  console.log(`adds (${Date.now() - t}ms)`, adds.map((m) => `${m.hero.name} +${m.delta} [${m.unlocks.join("/")}] ${m.odds}%`).join(" | "));
  t = Date.now();
  const swaps = suggestMoves(boards[1]);
  console.log(`swaps (${Date.now() - t}ms)`, swaps.slice(0, 4).map((m) => `${m.out?.name}->${m.hero.name} +${m.delta}`).join(" | "));
  const messy: Lineup = { ...boards[0], units: boards[0].units.map((u, i) => ({ ...u, carry: false, row: i % 3, col: (i * 2) % 7 })) };
  console.log("arrange", scoreLineup(messy).power, "->", scoreLineup(autoArrange(messy)).power);
  t = Date.now();
  const filled = fillBoard(partial)!;
  console.log(`fill (${Date.now() - t}ms)`, scoreLineup(partial).power, "->", scoreLineup(filled).power, filled.units.map((u) => u.heroId).join(" "));
}
