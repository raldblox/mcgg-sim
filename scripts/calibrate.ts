// Prints PAR_BY_LEVEL: 85% of the optimizer's best 2-star board per level.
// Paste the output into PAR_BY_LEVEL in src/lib/score.ts after changing weights or data.
import { optimize } from "../src/lib/optimize";

const out: Record<number, number> = {};
for (let level = 1; level <= 11; level++) {
  const s = optimize({ level, locked: [], banned: [], bonus: {}, lightstickCounts: false, star: 2, includeSpecial: false, maxCost: 5 });
  out[level] = Math.round((s[0].power * 0.85) / 5) * 5;
}
console.log(JSON.stringify(out));
