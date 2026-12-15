// Builds src/data/s8/field.json: one strong board per synergy for levels 6-10.
// Re-run after changing hero data, synergies or scoring: npm run field
import { writeFileSync } from "node:fs";
import { buildField } from "../src/lib/meta";
import { encodeLineup } from "../src/lib/share";

const out: Record<number, { focus: string; code: string }[]> = {};
for (const level of [6, 7, 8, 9, 10]) {
  const t = Date.now();
  out[level] = buildField(level).map((b) => ({ focus: b.focus, code: encodeLineup(b.lineup) }));
  console.log(`level ${level}: ${out[level].length} boards in ${Date.now() - t} ms`);
}
writeFileSync(new URL("../src/data/s8/field.json", import.meta.url), JSON.stringify(out, null, 1));
