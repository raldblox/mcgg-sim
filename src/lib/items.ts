import data from "../data/s8/items.json";
import type { Lineup, Unit } from "./score";

// Equipment from the in-game Equipment pages, as numbers the score and simulator use.
// Share links store item INDICES into this list: append new items, never reorder.

export type ItemFx = {
  atk?: number; phys?: number; magic?: number; as?: number; critC?: number; critD?: number;
  pen?: number; hp?: number; def?: number; dr?: number; ls?: number; dmg?: number; skill?: number;
  shield?: number; hpHit?: number; manaCast?: number; extraAtk?: number; heal?: number;
  adjDmg?: number; adjAs?: number; adjShield?: number;
};

export type Item = { id: string; name: string; section: string; fx: ItemFx; note: string };

export const ITEMS: Item[] = (data as { items: Item[] }).items;
export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemIndex = (id: string) => ITEMS.findIndex((i) => i.id === id);

export const MAX_ITEMS_PER_HERO = 3;

/** A realistic number of finished items on a board at this capacity (creep rounds, Go Go boxes). */
export function itemCount(capacity: number): number {
  return [0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8][Math.max(0, Math.min(11, capacity))];
}

const KEYS: (keyof ItemFx)[] = [
  "atk", "phys", "magic", "as", "critC", "critD", "pen", "hp", "def", "dr", "ls", "dmg", "skill",
  "shield", "hpHit", "manaCast", "extraAtk", "heal", "adjDmg", "adjAs", "adjShield",
];

/** Each fighter's total item effects: its own items plus adjacency items from neighbours in its row. */
export function itemEffects(units: Unit[]): Record<string, Required<ItemFx>> {
  const fighters = units.filter((u) => !u.mountOf);
  const zero = () => Object.fromEntries(KEYS.map((k) => [k, 0])) as Required<ItemFx>;
  const out: Record<string, Required<ItemFx>> = {};
  for (const u of fighters) out[u.uid] = zero();
  for (const u of fighters) {
    for (const id of u.items ?? []) {
      const fx = ITEM_BY_ID[id]?.fx;
      if (!fx) continue;
      for (const k of KEYS) if (fx[k]) out[u.uid][k] += fx[k]!;
      // Adjacency items reach allies directly left and right in the same row.
      for (const v of fighters) {
        if (v === u || v.row !== u.row || Math.abs(v.col - u.col) !== 1) continue;
        if (fx.adjDmg) out[v.uid].adjDmg += fx.adjDmg;
        if (fx.adjAs) out[v.uid].adjAs += fx.adjAs;
        if (fx.adjShield) out[v.uid].adjShield += fx.adjShield;
      }
    }
  }
  return out;
}

export const itemsOn = (l: Lineup) => l.units.reduce((n, u) => n + (u.items?.length ?? 0), 0);

/** Items the auto-pick may use (Chou's Sash only with Chou as commander). */
export function itemPool(l: Lineup): Item[] {
  return ITEMS.filter((i) => i.section !== "Commander" || (i.id === "chous-sash" && l.commander?.id === "chou"));
}

/**
 * Give the board `n` items: each next item goes to the hero and item that raise power most
 * (at most MAX_ITEMS_PER_HERO each). Existing items are cleared first.
 */
export function autoItems(l: Lineup, n: number, score: (l: Lineup) => number): Lineup {
  let cur: Lineup = { ...l, units: l.units.map((u) => ({ ...u, items: [] })) };
  const pool = itemPool(l);
  for (let k = 0; k < n; k++) {
    let best: Lineup | null = null;
    let bestP = score(cur);
    for (const u of cur.units) {
      if (u.mountOf || (u.items?.length ?? 0) >= MAX_ITEMS_PER_HERO) continue;
      for (const it of pool) {
        if (it.id === "chous-sash" && cur.units.some((x) => x.items?.includes("chous-sash"))) continue;
        // Unique passives don't stack: never the same item twice on one hero.
        if (u.items?.includes(it.id)) continue;
        const cand: Lineup = { ...cur, units: cur.units.map((x) => (x.uid === u.uid ? { ...x, items: [...(x.items ?? []), it.id] } : x)) };
        const p = score(cand);
        if (p > bestP) { bestP = p; best = cand; }
      }
    }
    if (!best) break;
    cur = best;
  }
  return cur;
}
