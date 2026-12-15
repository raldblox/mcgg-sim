import { COMMANDERS, commanderIndex } from "./commanders";
import { HEROES, heroIndex } from "./heroes";
import { ITEMS, itemIndex } from "./items";
import { SYNERGY_NAMES } from "./synergies";
import type { Lineup, Unit } from "./score";

// Compact, versioned share format: "1." + base64url(JSON).
// Units: [heroIdx, star, row, col, flags, crystalIdx, mountOfIdx]
// c (optional, added later): [commanderIdx, commanderLevel]. Old links without it still decode.

type Packed = {
  t: string;
  l: number;
  u: [number, number, number, number, number, number, number][];
  b: [number, number][];
  f: number;
  c?: [number, number];
  it?: [number, number[]][]; // items: [unit index, item indices]
};

const toB64 = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64 = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
};

export function encodeLineup(l: Lineup): string {
  const idx = new Map(l.units.map((u, i) => [u.uid, i]));
  const p: Packed = {
    t: l.title.slice(0, 60),
    l: l.level,
    u: l.units.map((u) => [
      heroIndex(u.heroId),
      u.star,
      u.row,
      u.col,
      (u.carry ? 1 : 0) | (u.lightstick ? 2 : 0) | (u.mecha ? 4 : 0),
      u.crystal ? SYNERGY_NAMES.indexOf(u.crystal) : -1,
      u.mountOf ? idx.get(u.mountOf) ?? -1 : -1,
    ]),
    b: Object.entries(l.bonus)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => [SYNERGY_NAMES.indexOf(k), n]),
    f: l.lightstickCounts ? 1 : 0,
  };
  const it: [number, number[]][] = l.units
    .map((u, i): [number, number[]] => [i, (u.items ?? []).map(itemIndex).filter((x) => x >= 0)])
    .filter(([, xs]) => xs.length);
  if (it.length) p.it = it;
  const ci = l.commander ? commanderIndex(l.commander.id) : -1;
  if (ci >= 0) p.c = [ci, l.commander!.level];
  return "1." + toB64(JSON.stringify(p));
}

export function decodeLineup(code: string): Lineup | null {
  try {
    const [ver, body] = code.split(".");
    if (ver !== "1" || !body) return null;
    const p = JSON.parse(fromB64(body)) as Packed;
    const uids = p.u.map((_, i) => `u${i}-${Math.random().toString(36).slice(2, 7)}`);
    const units: Unit[] = p.u
      .map(([h, star, row, col, flags, crystal, mount], i): Unit | null => {
        const hero = HEROES[h];
        if (!hero) return null;
        return {
          uid: uids[i],
          heroId: hero.id,
          star: (Math.min(3, Math.max(1, star)) as Unit["star"]),
          row: Math.min(2, Math.max(0, row)),
          col: Math.min(6, Math.max(0, col)),
          carry: !!(flags & 1),
          lightstick: !!(flags & 2),
          mecha: !!(flags & 4),
          crystal: crystal >= 0 ? SYNERGY_NAMES[crystal] : undefined,
          mountOf: mount >= 0 ? uids[mount] : undefined,
        };
      })
      .filter((u): u is Unit => !!u);
    for (const [i, xs] of p.it ?? []) {
      const u = units.find((x) => x.uid === uids[i]);
      if (u) u.items = xs.map((x) => ITEMS[x]?.id).filter((x): x is string => !!x);
    }
    const bonus: Record<string, number> = {};
    for (const [s, n] of p.b ?? []) if (SYNERGY_NAMES[s]) bonus[SYNERGY_NAMES[s]] = n;
    return {
      title: String(p.t ?? "Shared lineup"),
      level: Math.min(11, Math.max(3, p.l ?? 9)), // capacity 3 is the minimum (the game starts at level 3)
      units,
      bonus,
      lightstickCounts: !!p.f,
      commander: p.c && COMMANDERS[p.c[0]]
        ? { id: COMMANDERS[p.c[0]].id, level: Math.min(COMMANDERS[p.c[0]].skills.length, Math.max(1, p.c[1] ?? 1)) }
        : undefined,
    };
  } catch {
    return null;
  }
}
