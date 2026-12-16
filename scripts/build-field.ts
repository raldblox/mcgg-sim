// Builds the Best-lineups collections: boards per capacity (3-11) with their round robin.
//   npm run field            -> all capacities in parallel (one process each), then merged
//   tsx scripts/build-field.ts 9,10 out.json   -> just those capacities into out.json
// Per capacity:
//   1. per synergy the best board + 2 variants (shop costs, rarity caps, 1 Magic Crystal), plus
//      low-roll boards (cheap heroes at 3★, capacity 5–8) and shape boards (6-6, 6-4, 4-4; capacity 7+);
//   2. every board positioned with the full Best-positions method (lib/reposition.ts):
//      9 starting formations x 12 varied opponents, checked against the whole collection
//      and randomized-crit fights;
//   3. full round robin (every board vs every board, both sides), stored with the boards.
// Re-run after changing hero data, synergies, scoring or the simulator.
import { writeFileSync } from "node:fs";
import { buildField, tournament } from "../src/lib/meta";
import { reposition } from "../src/lib/reposition";
import { encodeLineup } from "../src/lib/share";

type Out = { focus: string; code: string; w: number; d: number; l: number; beats: string[]; losesTo: string[]; r?: "low" };

const caps = (process.argv[2] ?? "3,4,5,6,7,8,9,10,11").split(",").map(Number);
const outPath = process.argv[3] ?? new URL("../src/data/s8/field.json", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");

(async () => {
  const out: Record<number, Out[]> = {};
  for (const cap of caps) {
    const t = Date.now();
    const field = buildField(cap, { variants: cap >= 5 ? 2 : 1 });
    let applied = 0;
    for (let i = 0; i < field.length; i++) {
      const r = await reposition(field[i].lineup);
      if (r?.applied) { field[i].lineup = r.lineup; applied++; }
      if (i % 10 === 0) console.log(`  capacity ${cap}: positioned ${i + 1}/${field.length}`);
    }
    const ranked = tournament(field);
    out[cap] = ranked.map((r) => ({
      focus: r.focus, code: encodeLineup(r.lineup),
      w: r.record.wins, d: r.record.draws, l: r.record.losses,
      beats: [...new Set(r.beats)], losesTo: [...new Set(r.losesTo)],
      ...(r.roll ? { r: r.roll } : {}),
    }));
    console.log(`capacity ${cap}: ${field.length} boards (${applied} repositioned), ${field.length * (field.length - 1)} fights, ${Math.round((Date.now() - t) / 1000)} s`);
  }
  writeFileSync(outPath, JSON.stringify(out));
})();
