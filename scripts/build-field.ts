// Builds src/data/s8/field.json: a collection of boards per capacity (3-10).
// Pass 1: one board per synergy + a variant (shop costs, rarity caps, 1 Magic Crystal).
// Pass 2: each board's positions are optimized in simulated fights against the strongest boards.
// Re-run after changing hero data, synergies, scoring or the simulator: npm run field
import { writeFileSync } from "node:fs";
import { buildField, tournament } from "../src/lib/meta";
import { optimizePositions } from "../src/lib/position";
import { encodeLineup } from "../src/lib/share";

(async () => {
  const out: Record<number, { focus: string; code: string }[]> = {};
  for (const cap of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const t = Date.now();
    const field = buildField(cap);
    const top = tournament(field).slice(0, 6);
    for (const b of field) {
      const opp = top.filter((x) => x.id !== b.id);
      b.lineup = (await optimizePositions(b.lineup, opp, { steps: 60 })).lineup;
    }
    out[cap] = field.map((b) => ({ focus: b.focus, code: encodeLineup(b.lineup) }));
    console.log(`capacity ${cap}: ${field.length} boards in ${Math.round((Date.now() - t) / 1000)} s`);
  }
  writeFileSync(new URL("../src/data/s8/field.json", import.meta.url), JSON.stringify(out, null, 1));
})();
