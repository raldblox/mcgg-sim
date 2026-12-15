// Runs scripts/build-field.ts once per capacity in parallel, then merges into src/data/s8/field.json.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const caps = [3, 4, 5, 6, 7, 8, 9, 10, 11];
const dir = join(tmpdir(), `ll-field-${Date.now()}`);
mkdirSync(dir, { recursive: true });
const started = Date.now();

const run = (cap) => new Promise((resolve, reject) => {
  const out = join(dir, `cap-${cap}.json`);
  const p = spawn(process.execPath, ["--import", "tsx", "scripts/build-field.ts", String(cap), out], { stdio: ["ignore", "pipe", "inherit"] });
  p.stdout.on("data", (d) => { const s = String(d).trim(); if (s.startsWith("capacity")) console.log(s); });
  p.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(`capacity ${cap} failed (${code})`))));
});

const parts = await Promise.all(caps.map(run));
const merged = {};
for (const f of parts) Object.assign(merged, JSON.parse(readFileSync(f, "utf8")));
writeFileSync("src/data/s8/field.json", JSON.stringify(merged));
console.log(`merged ${Object.keys(merged).length} capacities in ${Math.round((Date.now() - started) / 60000)} min`);
