// Season 8 synergies with their published tier numbers.
// Source: mcggdb.com S8 synergy pages (Dec 2026), checked against the in-game
// Synergy Guide (Gallery) on 2026-12-15. In-game text wins where they differ.
// `mods` turn the text into numbers the scorer can use.
// Where the game's own numbers are missing, `approx` marks our estimate.

export type Target =
  | "members" // heroes with this synergy
  | "all" // every ally
  | "fan" // the Lightstick holder (Starbelle)
  | "column" // every ally in a Shadeweaver's column
  | "mecha" // the Titan on the Mech Platform
  | "riders"; // mounted Frostriders

export type Mod = {
  target: Target;
  dmg?: number; // % damage increase
  atk?: number; // % hybrid ATK
  magic?: number; // % magic ATK
  phys?: number; // % physical ATK
  as?: number; // % attack speed
  critC?: number; // % crit chance
  critD?: number; // % crit damage increase
  pen?: number; // flat hybrid penetration
  def?: number; // flat hybrid DEF
  shield?: number; // shield, % of max HP
  dr?: number; // % damage reduction
  ls?: number; // % hybrid lifesteal
  mana?: number; // mana per second
  heal?: number; // one-time heal, % max HP
  basic?: number; // % extra basic attack damage
  double?: number; // % chance to hit twice
  cheer?: number; // Starbelle: % of the Fan's ATK shared
  mountShare?: number; // Frostrider: % of mount's ATK
  skill?: number; // % skill damage
  hp?: number; // % max HP
};

export type Tier = {
  n: number;
  text: string;
  mods: Mod[];
  /** Points for things that aren't combat stats: gold, items, heroes, crowd control. */
  utility?: number;
  approx?: boolean;
};

export type Synergy = {
  name: string;
  kind: "faction" | "role";
  color: string;
  summary: string;
  tiers: Tier[];
};

export const SYNERGIES: Synergy[] = [
  {
    name: "SPECTRE",
    kind: "faction",
    color: "#8b5cf6",
    summary: "Damage for SPECTRE heroes, plus free higher-cost SPECTRE heroes as you 2-star them.",
    tiers: [
      { n: 2, text: "+20% DMG. 2-starring a 1–2 Gold SPECTRE gifts a higher-cost one.", mods: [{ target: "members", dmg: 20 }], utility: 4 },
      { n: 4, text: "+40% DMG. 2-starring a 3–4 Gold SPECTRE gifts a higher-cost one.", mods: [{ target: "members", dmg: 40 }], utility: 8 },
      { n: 6, text: "+60% DMG. 2-star Valentina unlocks the 7-Gold Alpha.", mods: [{ target: "members", dmg: 60 }], utility: 14 },
      { n: 11, text: "+400% DMG and HP. Highest-star Alpha gains a star.", mods: [{ target: "members", dmg: 400, shield: 400 }], utility: 30 },
    ],
  },
  {
    name: "Starbelle",
    kind: "faction",
    color: "#ec4899",
    summary: "Hybrid DEF for Starbelles and the Fan. The Fan (Lightstick holder) shares part of its ATK.",
    tiers: [
      { n: 2, text: "+10 Hybrid DEF. Fan shares 15% of its ATK.", mods: [{ target: "members", def: 10, cheer: 15 }, { target: "fan", def: 10, cheer: 15 }] },
      { n: 4, text: "+20 Hybrid DEF. Fan shares 25% of its ATK.", mods: [{ target: "members", def: 20, cheer: 25 }, { target: "fan", def: 20, cheer: 25 }] },
      { n: 6, text: "+35 Hybrid DEF. Fan shares 50% of its ATK.", mods: [{ target: "members", def: 35, cheer: 50 }, { target: "fan", def: 35, cheer: 50 }] },
      { n: 10, text: "+400 DEF, 100% share, +300% ATK, opening beams.", mods: [{ target: "members", def: 400, cheer: 100, atk: 300 }, { target: "fan", def: 400, cheer: 100 }], utility: 20 },
    ],
  },
  {
    name: "Dragonslayer",
    kind: "faction",
    color: "#f97316",
    summary: "Hybrid ATK plus Dragon Soul stacks (shield + ATK). A random 1-Gold and 5-Gold hero also get it each match.",
    tiers: [
      { n: 2, text: "+10% Hybrid ATK. Each stack: 5% shield, +5% ATK.", mods: [{ target: "members", atk: 20, shield: 10 }], approx: true },
      { n: 4, text: "+15% Hybrid ATK. Each stack: 10% shield, +10% ATK.", mods: [{ target: "members", atk: 35, shield: 20 }], approx: true },
      { n: 6, text: "+25% Hybrid ATK. Each stack: 15% shield, +15% ATK.", mods: [{ target: "members", atk: 55, shield: 30 }], approx: true },
    ],
  },
  {
    name: "Frostrider",
    kind: "faction",
    color: "#38bdf8",
    summary: "Attack speed for Frostriders. Mounted riders take part of the mount's ATK.",
    tiers: [
      { n: 2, text: "+15% ATK Speed. Riders gain 20% of the mount's ATK.", mods: [{ target: "members", as: 15 }, { target: "riders", mountShare: 20 }] },
      { n: 4, text: "+20% ATK Speed. Riders gain 30% of the mount's ATK.", mods: [{ target: "members", as: 20 }, { target: "riders", mountShare: 30 }] },
      { n: 6, text: "+30% ATK Speed. Riders gain 80% of the mount's ATK.", mods: [{ target: "members", as: 30 }, { target: "riders", mountShare: 80 }] },
    ],
  },
  {
    name: "Titan",
    kind: "faction",
    color: "#94a3b8",
    summary: "Damage for Titans. One Titan on the Mech Platform becomes a Super Mecha with extra damage and damage reduction.",
    tiers: [
      { n: 2, text: "+5% DMG. Mecha: +15% DMG, 5% DMG reduction.", mods: [{ target: "members", dmg: 5 }, { target: "mecha", dmg: 15, dr: 5 }] },
      { n: 4, text: "+15% DMG. Mecha: +30% DMG, 10% DMG reduction.", mods: [{ target: "members", dmg: 15 }, { target: "mecha", dmg: 30, dr: 10 }] },
      { n: 6, text: "+30% DMG. Mecha: +45% DMG, 25% DMG reduction.", mods: [{ target: "members", dmg: 30 }, { target: "mecha", dmg: 45, dr: 25 }] },
      { n: 10, text: "Every Titan gets all 6-Titan effects as a fully equipped Super Mecha, plus +50% Hybrid ATK and +300% HP.", mods: [{ target: "members", dmg: 75, dr: 25, atk: 50, shield: 300 }], utility: 20, approx: true },
    ],
  },
  {
    name: "FAIRY TAIL",
    kind: "faction",
    color: "#ef4444",
    summary: "Damage and Hybrid DEF. Attacks leave Elemental Marks that boost skill damage.",
    tiers: [
      { n: 2, text: "+20% DMG, +10 Hybrid DEF. 2 Mark types.", mods: [{ target: "members", dmg: 20, def: 10 }], utility: 1 },
      { n: 4, text: "+40% DMG, +25 Hybrid DEF. 4 Mark types.", mods: [{ target: "members", dmg: 40, def: 25 }], utility: 2 },
      { n: 6, text: "+60% DMG, +40 Hybrid DEF. 6 Mark types.", mods: [{ target: "members", dmg: 60, def: 40 }], utility: 3 },
      { n: 10, text: "+100% DMG, +300 Hybrid DEF. Ice rain (freeze 0.8s, true DMG 10% HP) and fire rain (true DMG 20% HP) hit all enemies.", mods: [{ target: "members", dmg: 100, def: 300 }], utility: 25 },
    ],
  },
  {
    name: "Echomancer",
    kind: "faction",
    color: "#14b8a6",
    summary: "Builds Echo Energy (+0.03% Skill DMG and HP per point for Echomancers and the Chrono Wanderer). At 100 energy a random 5-Gold Chrono Wanderer (Bane, Gatotkaca or Moskov) joins your battles without using a slot. Common play: open with Echomancer 4–6 to charge energy fast, and once the summon is 2★ sell them and keep Echomancer 2 with one Echomancer + an Echomancer blessing. 300/600/999 energy give gold, EXP, chests and Echomancer heroes.",
    tiers: [
      { n: 2, text: "+6 Echo Energy per battle, +1 per ally. Chrono Wanderer joins at 100 energy; keeping Echomancer 2 (one hero + blessing) keeps it.", mods: [{ target: "members", skill: 8, hp: 8 }], utility: 3, approx: true },
      { n: 4, text: "+16 Echo Energy per battle, +2 per ally.", mods: [{ target: "members", skill: 18, hp: 18 }], utility: 6, approx: true },
      { n: 6, text: "+22 Echo Energy per battle, +3 per ally.", mods: [{ target: "members", skill: 28, hp: 28 }], utility: 9, approx: true },
      { n: 10, text: "Echo Energy maxes out, +45 Gold, then 10 Gold a round.", mods: [{ target: "members", skill: 30, hp: 30 }], utility: 25, approx: true },
    ],
  },
  {
    name: "Dawnbringer",
    kind: "faction",
    color: "#facc15",
    summary: "Grants Dawnbringer Equipment that grows over the match.",
    tiers: [
      { n: 2, text: "1 piece of Dawnbringer Equipment.", mods: [{ target: "all", atk: 4, def: 4 }], utility: 2, approx: true },
      { n: 4, text: "+2 pieces with 7 growths.", mods: [{ target: "all", atk: 10, def: 10 }], utility: 4, approx: true },
      { n: 6, text: "+3 pieces with 14 growths.", mods: [{ target: "all", atk: 18, def: 18 }], utility: 6, approx: true },
      { n: 10, text: "Supreme Crown, all pieces +32 growths.", mods: [{ target: "all", atk: 40, def: 40 }], utility: 15, approx: true },
    ],
  },
  {
    name: "Shadeweaver",
    kind: "faction",
    color: "#6366f1",
    summary: "At battle start, wind sweeps the column of each Shadeweaver from its last tile: every ally in that column gains ATK Speed; enemies in the path are knocked up.",
    tiers: [
      { n: 2, text: "+25% ATK Speed for allies in the column, 1s knock-up.", mods: [{ target: "column", as: 25 }], utility: 3 },
      { n: 3, text: "+50% ATK Speed for allies in the column, 1s knock-up.", mods: [{ target: "column", as: 50 }], utility: 5 },
    ],
  },
  {
    name: "Mistbender",
    kind: "faction",
    color: "#a3a3a3",
    summary: "Casting skills earns Spirit Sand to spend in a special shop.",
    tiers: [
      { n: 1, text: "1 Spirit Sand per skill cast.", mods: [], utility: 2 },
      { n: 3, text: "2 Spirit Sand per skill cast.", mods: [], utility: 5 },
    ],
  },
  {
    name: "Chrono Wanderer",
    kind: "faction",
    color: "#64748b",
    summary: "Summoned by Echomancer. Gains Echomancer's attribute bonuses.",
    tiers: [{ n: 1, text: "Gains Echomancer attribute bonuses.", mods: [], utility: 1 }],
  },
  {
    name: "Mage",
    kind: "role",
    color: "#3b82f6",
    summary: "Magic ATK for the whole team, much more for Mages.",
    tiers: [
      { n: 2, text: "All +10% Magic ATK, Mages +40% more.", mods: [{ target: "all", magic: 10 }, { target: "members", magic: 40 }] },
      { n: 4, text: "All +20% Magic ATK, Mages +80% more.", mods: [{ target: "all", magic: 20 }, { target: "members", magic: 80 }] },
      { n: 6, text: "All +30% Magic ATK, Mages +120% more.", mods: [{ target: "all", magic: 30 }, { target: "members", magic: 120 }] },
    ],
  },
  {
    name: "Deadeye",
    kind: "role",
    color: "#eab308",
    summary: "Crit chance for everyone, more crit chance and crit damage for Deadeyes.",
    tiers: [
      { n: 2, text: "All +5% Crit. Deadeyes +15% Crit, +30% Crit DMG.", mods: [{ target: "all", critC: 5 }, { target: "members", critC: 15, critD: 30 }] },
      { n: 4, text: "All +10% Crit. Deadeyes +25% Crit, +60% Crit DMG.", mods: [{ target: "all", critC: 10 }, { target: "members", critC: 25, critD: 60 }] },
      { n: 6, text: "All +20% Crit. Deadeyes +40% Crit, +120% Crit DMG.", mods: [{ target: "all", critC: 20 }, { target: "members", critC: 40, critD: 120 }] },
    ],
  },
  {
    name: "Stargazer",
    kind: "role",
    color: "#06b6d4",
    summary: "Mana regeneration, so skills come out sooner.",
    tiers: [
      { n: 2, text: "All +2 Mana/s, Stargazers +6 more.", mods: [{ target: "all", mana: 2 }, { target: "members", mana: 6 }] },
      { n: 4, text: "All +3 Mana/s, Stargazers +12 more.", mods: [{ target: "all", mana: 3 }, { target: "members", mana: 12 }] },
      { n: 6, text: "All +5 Mana/s, Stargazers +16 more.", mods: [{ target: "all", mana: 5 }, { target: "members", mana: 16 }] },
    ],
  },
  {
    name: "Defender",
    kind: "role",
    color: "#22c55e",
    summary: "Hybrid DEF for everyone, more for Defenders. Doubled for the first 20 seconds.",
    tiers: [
      { n: 2, text: "All +6 Hybrid DEF, Defenders +20 more (×2 first 20s).", mods: [{ target: "all", def: 9 }, { target: "members", def: 30 }] },
      { n: 4, text: "All +12 Hybrid DEF, Defenders +30 more (×2 first 20s).", mods: [{ target: "all", def: 18 }, { target: "members", def: 45 }] },
      { n: 6, text: "All +24 Hybrid DEF, Defenders +60 more (×2 first 20s).", mods: [{ target: "all", def: 36 }, { target: "members", def: 90 }] },
    ],
  },
  {
    name: "Dauntless",
    kind: "role",
    color: "#84cc16",
    summary: "Shields based on max HP for everyone, bigger for Dauntless heroes.",
    tiers: [
      { n: 2, text: "All 5% max HP shield, Dauntless +20% more.", mods: [{ target: "all", shield: 5 }, { target: "members", shield: 20 }] },
      { n: 4, text: "All 10% max HP shield, Dauntless +40% more.", mods: [{ target: "all", shield: 10 }, { target: "members", shield: 40 }] },
      { n: 6, text: "All 20% max HP shield, Dauntless +85% more.", mods: [{ target: "all", shield: 20 }, { target: "members", shield: 85 }] },
    ],
  },
  {
    name: "Swiftblade",
    kind: "role",
    color: "#f43f5e",
    summary: "Hybrid Penetration for everyone, a lot more for Swiftblades.",
    tiers: [
      { n: 2, text: "All +10 Hybrid Pen, Swiftblades +35 more.", mods: [{ target: "all", pen: 10 }, { target: "members", pen: 35 }] },
      { n: 4, text: "All +15 Hybrid Pen, Swiftblades +65 more.", mods: [{ target: "all", pen: 15 }, { target: "members", pen: 65 }] },
      { n: 6, text: "All +25 Hybrid Pen, Swiftblades +130 more.", mods: [{ target: "all", pen: 25 }, { target: "members", pen: 130 }] },
    ],
  },
  {
    name: "Weapon Master",
    kind: "role",
    color: "#d97706",
    summary: "Lifesteal for everyone; Weapon Masters also get big Physical ATK.",
    tiers: [
      { n: 2, text: "All 5% lifesteal. Weapon Masters +5% more, +40% Phys ATK.", mods: [{ target: "all", ls: 5 }, { target: "members", ls: 5, phys: 40 }] },
      { n: 4, text: "All 10% lifesteal. Weapon Masters +10% more, +60% Phys ATK.", mods: [{ target: "all", ls: 10 }, { target: "members", ls: 10, phys: 60 }] },
      { n: 6, text: "All 15% lifesteal. Weapon Masters +15% more, +120% Phys ATK.", mods: [{ target: "all", ls: 15 }, { target: "members", ls: 15, phys: 120 }] },
    ],
  },
  {
    name: "Bruiser",
    kind: "role",
    color: "#b45309",
    summary: "Extra basic attack damage and a chance to hit twice.",
    tiers: [
      { n: 2, text: "+15% basic attack DMG, 20% chance to hit twice.", mods: [{ target: "members", basic: 15, double: 20 }] },
      { n: 4, text: "+30% basic attack DMG, 40% chance to hit twice.", mods: [{ target: "members", basic: 30, double: 40 }] },
      { n: 6, text: "+55% basic attack DMG, 60% chance to hit twice.", mods: [{ target: "members", basic: 55, double: 60 }] },
    ],
  },
  {
    name: "Phasewarper",
    kind: "role",
    color: "#a855f7",
    summary: "Below 40% HP, warp to safety once and heal.",
    tiers: [
      { n: 2, text: "+10% DMG, warp heals 30% HP.", mods: [{ target: "members", dmg: 10, heal: 30 }] },
      { n: 3, text: "+15% DMG, warp heals 50% HP.", mods: [{ target: "members", dmg: 15, heal: 50 }] },
    ],
  },
  {
    name: "Scavenger",
    kind: "role",
    color: "#78716c",
    summary: "Free heroes from the shop each round.",
    tiers: [
      { n: 2, text: "1 free cheapest shop hero each round.", mods: [], utility: 3 },
      { n: 3, text: "1 free hero and 1 Gold each round.", mods: [], utility: 5 },
    ],
  },
];

export const SYNERGY_BY_NAME: Record<string, Synergy> = Object.fromEntries(
  SYNERGIES.map((s) => [s.name, s]),
);

export const SYNERGY_NAMES = SYNERGIES.map((s) => s.name);
