import { HEROES, type Hero } from "./heroes";

// The in-game Gallery table: factions across, roles down, same order as the game.
// Checked cell by cell against the game client on 2026-12-15.
export const FACTIONS = [
  "Shadeweaver", "Titan", "Echomancer", "FAIRY TAIL", "SPECTRE",
  "Frostrider", "Starbelle", "Dragonslayer", "Mistbender", "Dawnbringer",
] as const;

export const ROLES = [
  "Bruiser", "Defender", "Dauntless", "Weapon Master", "Deadeye",
  "Stargazer", "Swiftblade", "Mage", "Phasewarper", "Scavenger",
] as const;

/** heroes[role][faction]. Heroes with two roles (Lapu-Lapu, Kadita) appear in both rows. */
export const GALLERY: Record<string, Record<string, Hero[]>> = Object.fromEntries(
  ROLES.map((r) => [
    r,
    Object.fromEntries(
      FACTIONS.map((f) => [f, HEROES.filter((h) => !h.special && h.traits.includes(r) && h.traits.includes(f))]),
    ),
  ]),
);

/** Gift and summon heroes the table doesn't show (Alpha, Chrono Wanderers). */
export const SPECIAL_HEROES = HEROES.filter((h) => h.special);
