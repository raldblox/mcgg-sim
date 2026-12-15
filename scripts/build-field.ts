// Builds src/data/s8/field.json: a collection of boards per capacity (3-11), with its round robin.
// Pass 1: per synergy the best board + 2 variants (shop costs, rarity caps, 1 Magic Crystal).
// Pass 2: positions optimized in simulated fights against the strongest boards (formation rules).
// Pass 3: full round robin (every board vs every board, both sides); records stored with the boards.
// Re-run after changing hero data, synergies, scoring or the simulator: npm run field
import { writeFileSync } from "node:fs";
import { buildField, tournament } from "../src/lib/meta";
import { optimizePositions } from "../src/lib/position";
import { encodeLineup } from "../src/lib/share";

type Out = { focus: string; code: string; w: number; d: number; l: number; beats: string[]; losesTo: string[] };

(async () => {
  const out: Record<number, Out[]> = {};
  for (const cap of [3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    const t = Date.now();
    const field = buildField(cap, { variants: cap >= 5 ? 2 : 1 });
    const top = tournament(field).slice(0, 6);
    for (const b of field) {
      const opp = top.filter((x) => x.id !== b.id);
      b.lineup = (await optimizePositions(b.lineup, opp, { steps: 60 })).lineup;
    }
    const ranked = tournament(field);
    out[cap] = ranked.map((r) => ({
      focus: r.focus, code: encodeLineup(r.lineup),
      w: r.record.wins, d: r.record.draws, l: r.record.losses,
      beats: [...new Set(r.beats)], losesTo: [...new Set(r.losesTo)],
    }));
    console.log(`capacity ${cap}: ${field.length} boards, ${field.length * (field.length - 1)} fights, ${Math.round((Date.now() - t) / 1000)} s`);
  }
  writeFileSync(new URL("../src/data/s8/field.json", import.meta.url), JSON.stringify(out));
})();
