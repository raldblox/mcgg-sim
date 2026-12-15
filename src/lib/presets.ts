import type { Lineup, Unit } from "./score";

type P = [string, number, number, Partial<Unit>?];

const make = (title: string, level: number, bonus: Record<string, number>, rows: P[], mounts: [string, string][] = []): Lineup => {
  const units: Unit[] = rows.map(([heroId, row, col, extra], i) => ({
    uid: `p${i}-${heroId}`,
    heroId,
    star: 2,
    row,
    col,
    ...extra,
  }));
  for (const [mount, rider] of mounts) {
    const r = units.find((u) => u.heroId === rider)!;
    units.push({ uid: `p-m-${mount}`, heroId: mount, star: 2, row: r.row, col: r.col, mountOf: r.uid });
  }
  return { title, level, units, bonus, lightstickCounts: false };
};

export const PRESETS: { id: string; name: string; build: () => Lineup }[] = [
  {
    id: "spectre-mage-titan",
    name: "SPECTRE 6 + Mage 4 + Balmond (blessed)",
    build: () =>
      make("SPECTRE Mage Titan", 10, { SPECTRE: 1 }, [
        ["alpha", 0, 0],
        ["hilda", 0, 2],
        ["atlas", 0, 3],
        ["balmond", 0, 4, { mecha: true }],
        ["terizla", 0, 5],
        ["mathilda", 1, 3],
        ["valentina", 2, 0, { carry: true }],
        ["lucy", 2, 2],
        ["vale", 2, 4],
        ["pharsa", 2, 6, { carry: true }],
      ]),
  },
  {
    id: "starbelle-melissa-popol",
    name: "Starbelle 6 + Shadeweaver 3 (Melissa & Popol)",
    build: () =>
      make(
        "Starbelle Shade Riders",
        10,
        { Starbelle: 1 },
        [
          ["hylos", 0, 2],
          ["lolita", 0, 3],
          ["edith", 0, 4],
          ["fanny", 0, 5],
          ["zhuxin", 1, 2],
          ["popol", 1, 5, { carry: true }],
          ["melissa", 2, 0, { carry: true, lightstick: true }],
          ["miya", 2, 1],
          ["kadita", 2, 5],
        ],
        [["kupa", "popol"]],
      ),
  },
];
