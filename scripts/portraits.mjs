// Lists the personal-use portraits present in public/heroes (git-ignored, never deployed) so the
// app only requests images that exist. On Vercel the folder is excluded, so the list is empty and
// every hero shows its original badge without a failed request. Runs before dev and build.
import { existsSync, readdirSync, writeFileSync } from "node:fs";

const dir = "public/heroes";
const ids = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)).sort() : [];
writeFileSync("src/data/portraits.json", JSON.stringify(ids) + "\n");
console.log(`portraits: ${ids.length}`);
