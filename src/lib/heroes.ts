import statsData from "../data/s8/hero-stats.json";

// Season 8 hero pool: name, gold cost and synergies.
// Source: compiled from public community data (mcggdb.com, Dec 2026).
// Update this file when a new season or patch changes the pool.

export type Hero = {
  id: string;
  name: string;
  cost: 1 | 2 | 3 | 4 | 5 | 7;
  traits: string[];
  /** Only obtainable through a synergy (SPECTRE gift, Echomancer summon). */
  special?: "gift" | "summon";
};

const raw: [string, Hero["cost"], string[], Hero["special"]?][] = [
  ["Angela", 1, ["Dawnbringer", "Scavenger"]],
  ["Cici", 1, ["Starbelle", "Weapon Master"]],
  ["Grock", 1, ["Titan", "Defender"]],
  ["Jawhead", 1, ["SPECTRE", "Bruiser"]],
  ["Leo", 1, ["Frostrider", "Swiftblade"]],
  ["Uranus", 1, ["Mistbender", "Dauntless"]],
  ["Vale", 1, ["Echomancer", "Mage"]],
  ["Wendy", 1, ["FAIRY TAIL", "Deadeye"]],
  ["Harley", 2, ["Echomancer", "Phasewarper"]],
  ["Helcurt", 2, ["Titan", "Scavenger"]],
  ["Hylos", 2, ["Shadeweaver", "Defender"]],
  ["Irithel", 2, ["Frostrider", "Deadeye"]],
  ["Juvia", 2, ["FAIRY TAIL", "Stargazer"]],
  ["Lapu-Lapu", 2, ["Dawnbringer", "Dauntless", "Weapon Master"]],
  ["Masha", 2, ["Dragonslayer", "Bruiser"]],
  ["Miya", 2, ["Starbelle", "Deadeye"]],
  ["Selena", 2, ["Echomancer", "Stargazer"]],
  ["Yi Sun-shin", 2, ["SPECTRE", "Swiftblade"]],
  ["Zhuxin", 2, ["Starbelle", "Mage"]],
  ["Aldous", 3, ["Mistbender", "Bruiser"]],
  ["Barbiel", 3, ["Frostrider", "Defender"]],
  ["Bruno", 3, ["Titan", "Deadeye"]],
  ["Edith", 3, ["Starbelle", "Defender"]],
  ["Erza", 3, ["FAIRY TAIL", "Weapon Master"]],
  ["Hilda", 3, ["SPECTRE", "Dauntless"]],
  ["Johnson", 3, ["Echomancer", "Dauntless"]],
  ["Kadita", 3, ["Shadeweaver", "Mage", "Phasewarper"]],
  ["Karina", 3, ["Dawnbringer", "Swiftblade"]],
  ["Kupa", 3, ["Frostrider", "Bruiser"]],
  ["Mathilda", 3, ["SPECTRE", "Stargazer"]],
  ["Valir", 3, ["Dragonslayer", "Stargazer"]],
  ["Argus", 4, ["Titan", "Weapon Master"]],
  ["Atlas", 4, ["SPECTRE", "Defender"]],
  ["Eudora", 4, ["Dawnbringer", "Stargazer"]],
  ["Gray", 4, ["FAIRY TAIL", "Swiftblade"]],
  ["Kimmy", 4, ["Dragonslayer", "Deadeye"]],
  ["Leomord", 4, ["Frostrider", "Weapon Master"]],
  ["Ling", 4, ["Dragonslayer", "Swiftblade"]],
  ["Lolita", 4, ["Starbelle", "Dauntless"]],
  ["Lucy", 4, ["FAIRY TAIL", "Mage"]],
  ["Pharsa", 4, ["Titan", "Mage"]],
  ["Sora", 4, ["Echomancer", "Scavenger"]],
  ["Yu Zhong", 4, ["Dawnbringer", "Bruiser"]],
  ["Balmond", 5, ["Titan", "Dauntless"]],
  ["Bane", 5, ["Chrono Wanderer", "Defender"], "summon"],
  ["Fanny", 5, ["Starbelle", "Swiftblade"]],
  ["Gatotkaca", 5, ["Chrono Wanderer", "Bruiser"], "summon"],
  ["Melissa", 5, ["Shadeweaver", "Deadeye"]],
  ["Moskov", 5, ["Chrono Wanderer", "Deadeye"], "summon"],
  ["Nana", 5, ["Mistbender", "Stargazer"]],
  ["Natsu", 5, ["FAIRY TAIL", "Bruiser"]],
  ["Popol", 5, ["Frostrider", "Phasewarper"]],
  ["Terizla", 5, ["Dawnbringer", "Defender"]],
  ["Thamuz", 5, ["Echomancer", "Weapon Master"]],
  ["Valentina", 5, ["SPECTRE", "Mage"]],
  ["Alpha", 7, ["SPECTRE"], "gift"],
];

export const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const HEROES: Hero[] = raw.map(([name, cost, traits, special]) => ({
  id: slug(name),
  name,
  cost,
  traits,
  special,
}));

export const HERO_BY_ID: Record<string, Hero> = Object.fromEntries(
  HEROES.map((h) => [h.id, h]),
);

/** Short code used in share links: index in HEROES (stable within a season). */
export const heroIndex = (id: string) => HEROES.findIndex((h) => h.id === id);

const FRONT = ["Defender", "Dauntless", "Bruiser", "Weapon Master"];
const MAGIC = ["Mage", "Stargazer"];
const MAGIC_NAMES = new Set(["harley", "angela"]);
const FRONT_NAMES = new Set(["alpha", "ling", "fanny", "karina", "gray", "yi-sun-shin", "leo"]);

/** In-game ATK Range (2★) where captured; melee is 1. */
export function heroRange(id: string): number | null {
  const r = (statsData as { heroes: Record<string, { range: number[] }> }).heroes[id]?.range;
  return r ? r[1] : null;
}

/** Default row from real attack range: melee front, range 2 middle, range 3+ back. */
export function defaultRow(h: Hero): 0 | 1 | 2 {
  const range = heroRange(h.id);
  if (range !== null) return range <= 1 ? 0 : range === 2 ? 1 : 2;
  if (h.traits.some((t) => FRONT.includes(t)) || FRONT_NAMES.has(h.id)) return 0;
  if (h.traits.includes("Stargazer") && !h.traits.includes("Mage") && h.cost <= 3) return 1;
  return 2;
}

/** Magic or physical damage. A guess from synergies; the game doesn't publish it. */
export function damageType(h: Hero): "magic" | "physical" {
  if (h.traits.some((t) => MAGIC.includes(t)) || MAGIC_NAMES.has(h.id)) return "magic";
  return "physical";
}

export const COST_COLORS: Record<number, string> = {
  1: "#8b93a1",
  2: "#4fb286",
  3: "#4a90d9",
  4: "#a66cf0",
  5: "#f0b429",
  7: "#ef5b5b",
};
