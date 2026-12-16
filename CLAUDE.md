# CLAUDE.md: Lineup Lab (mcgg-sim)

Read this whole file before changing anything. It is the handoff from the chat where this project was designed and built. It covers what the product is for, every decision made so far and why, how the code works, what is known to be wrong or unverified, and what to do next.

---

## 1. What this is and who it's for

**Lineup Lab** is a free, fan-made web app for **Magic Chess: Go Go (MCGG)**, Moonton's mobile/PC auto-battler (Season 8, "Arena para Penyihir", patch 8.1, December 2026).

Two audiences, both first-class:

1. **Players**: build a lineup on a board that matches the real game, see which synergies are active, get a score and grade, and find the strongest lineup for their level.
2. **Content creators (TikTok, Reels, Shorts)**: turn a lineup into a clean, branded 9:16 or 1:1 image in one click, with their handle on it, and share a link that rebuilds the lineup.

The owner (GitHub `raldblox`, based in the Philippines) plays MCGG with the **Chou** commander and wants to (a) climb consistently, (b) make lineup content, and (c) ship this publicly as a product. Keep both the "serious player tool" and the "content machine" angles in mind for every feature.

### What it is NOT

- **Not a battle simulator.** The game doesn't publish full hero stats (HP is only known for some star levels), its damage formula or how heroes target. The app scores **synergy value** with transparent, documented assumptions. Never market or label it as predicting fight outcomes. The in-app "How the score works" modal says this, and it must stay accurate whenever scoring changes.
- **Not affiliated with Moonton.** The public repo and any public deploy carry no game art, logos or screenshots: heroes fall back to original hexagon badges with initials in their gold-cost colour.
- **Personal-use portraits (owner's machine only):** `public/heroes/<id>.png` are cut from the owner's own Gallery screenshots and are **git-ignored**. `HeroToken` shows them when present and falls back to the badge. Never commit them, and never deploy them publicly.

---

## 2. Current state (December 15, 2026)

- Next.js **16.5.1** (App Router, Turbopack), React 19, TypeScript strict, Tailwind CSS v4 (`@tailwindcss/postcss`), `html-to-image` for PNG export.
- Fully client-side: no backend, no database, no env vars. The page is statically prerendered.
- `npm run build` passes. It was tested in Chromium at 1440×1000 and 390×844 with no console errors.
- Repo: `github.com/raldblox/mcgg-sim` (public). **Deploying to Vercel is the next step** (section 9).

### Features that exist

| Feature | Where |
|---|---|
| 3-row × 7-column board, row 0 = front (enemy side at top) | `components/Board.tsx` |
| Hero pool with search (name or synergy), cost filter, synergy filter; click to add, drag to place | `components/HeroPool.tsx` |
| Click a tile to select; click an empty tile then a hero to place there; drag or click to move or swap | `components/Builder.tsx` |
| Unit settings: star 1–3, ★ carry, ✦ Lightstick (Starbelle Fan, only one), ⬢ Mech Platform (Titan, only one), ◆ Magic Crystal / blessing (adds a synergy to that hero), Frostrider mount pairing | `components/Inspector.tsx` |
| **Mount shares the rider's tile** (the owner confirmed this is how the game works). The mount still counts toward board capacity. | `Unit.mountOf` |
| +1 blessings per synergy (e.g. "5 Starbelles + blessing = Starbelle 6") | `Lineup.bonus` |
| "Lightstick holder counts as a Starbelle" toggle: a Season 7 claim, **unconfirmed for Season 8** | `Lineup.lightstickCounts` |
| Synergy panel: count, tiers, effect text, how many more for the next tier, "estimate" marker | `components/SynergyPanel.tsx` |
| Score panel: power, grade S–D, offense and defense bars with synergy multipliers, utility, warnings | `components/ScorePanel.tsx` |
| "How the score works" modal (reads its numbers live from `ASSUMPTIONS`) | `components/HowItWorks.tsx` |
| Optimizer ("Find best lineup"): beam search for the highest-power board at a level; can keep current heroes; choose star level and cost cap; gift/summon heroes off by default | `lib/optimize.ts`, `components/OptimizerModal.tsx` |
| Share link `?l=1.<base64url json>` plus localStorage autosave | `lib/share.ts` |
| Creator card: 1080×1920 story or 1080×1080 square PNG, handle, subtitle, accent colour, grade toggle; story layout keeps a 300px bottom margin for TikTok captions | `components/CreatorCard.tsx`, `components/ExportModal.tsx` |
| Two example lineups (the owner's real boards) | `lib/presets.ts` |
| **Hero table**: the in-game Gallery layout (factions × roles, checked cell by cell against the client). Shows counts per synergy, the power each hero would add, and fades heroes the shop can't roll at your level | `lib/gallery.ts`, `components/GalleryTable.tsx` |
| **Suggestions**: best next hero (or best swap when full), with synergies turned on and shop odds; Auto-arrange (tries carry pairs, gives the Lightstick and Mech Platform); Fill to level (optimizer around your heroes) | `lib/suggest.ts`, `components/SuggestPanel.tsx` |
| S8 economy rules: shop odds, pool copies, EXP, gold, interest, loss damage (from mcggdb; not yet checked in game). Used for shop-odds filtering now, and for the full-game simulator next | `lib/rules.ts` |
| Commander picker (Chou only so far) with skill level, gold summary and a "fit" verdict (good/okay/weak) from the board's shape; kept across presets, Clear and optimizer results; saved in share links; shown on the creator card footer. **Never changes power.** | `lib/commanders.ts`, `components/CommanderPanel.tsx` |

---

## 3. Game facts the app relies on (verified in conversation)

- **Board is 3 rows × 7 columns** per player. (An early version wrongly used 4 rows; the owner corrected it.)
- Board capacity = player level, up to 10 normally (11 is allowed in the UI for +1 capacity effects).
- Synergies count **unique heroes** (two copies of one hero count once).
- **Frostrider:** a rider pairs with a mount on the **same tile**; at battle start the rider gains the mount's stats and synergies. Which heroes are riders vs mounts is not published; the app lets any Frostrider pair with any unit.
- **Shadeweaver:** at battle start, winds sweep **along each Shadeweaver's column** from the last tile. Allies in that column get ATK Speed (25% at 2, 50% at 3); enemies in the path are knocked up for 1s. Column placement matters, which is why the board highlights Shadeweaver columns.
- **Titan:** one Titan on the Mech Platform becomes a Super Mecha (in-game guide: +15/30/45% DMG and 5/10/25% DMG reduction for it; it does not mention invincibility, so the app no longer adds a shield). Dying Titans merging into it is from the fan site, unverified. The owner's convention: put the tank (Balmond) on the platform, not the carry (Pharsa).
- **Starbelle:** the Lightstick holder is the "Fan". At battle start the Fan shares a % of its **current** Hybrid ATK with Starbelles and itself (15/25/50/100% at 2/4/6/10). It's a one-time battle-start buff, so it probably persists if the Fan dies (unconfirmed).
- **Dragonslayer:** only 4 fixed heroes (Masha, Valir, Kimmy, Ling). Each match, one random 5-Gold and one random 1-Gold hero also get the synergy.
- **SPECTRE:** first 2-star of 1–2 Gold SPECTRE heroes gifts higher-cost ones (tier 2), same for 3–4 Gold (tier 4). 2-star Valentina at SPECTRE 6 unlocks **Alpha (7 Gold, gift only)**.
- **Chrono Wanderers** (Bane, Gatotkaca, Moskov) are summoned through Echomancer, not bought.
- The owner uses **blessings** (+1 to a synergy), so 5 heroes + blessing reaches a 6-tier. Always support this.
- **Chou** (owner's commander): Lv1 +2 Gold after a win; Lv2 (600 commander EXP) +2 Gold after a loss too. Pure economy, so boards that need level 9–10 suit it.

### The owner's two reference lineups (both in `presets.ts`)

1. **SPECTRE 6 (5 + blessing) + Mage 4 + Balmond:** Alpha, Hilda, Atlas, Balmond (Mecha), Terizla in front; Mathilda in the middle; Valentina (carry, back-left corner), Lucy, Vale, Pharsa (carry, back-right corner). Active: SPECTRE 6, Mage 4, Titan 2, Dauntless 2, Defender 2.
2. **Starbelle 6 (5 + blessing) + Shadeweaver 3 + Frostrider:** Hylos, Lolita, Edith, Fanny in front; Zhuxin and Popol+Kupa (same tile) in the middle; Melissa (carry, Lightstick, back-left), Miya, Kadita in the back. Carries are Melissa and Popol. The owner explicitly does **not** want Deadeye as a focus. Their latest refinement stacks **Fanny, Popol and Kadita in one column** so Kadita's wind speeds up both attackers. `presets.ts` already has all three in column index 5.

---

## 4. Data sources and how to update them

| File | Contents | Source |
|---|---|---|
| `src/lib/heroes.ts` | 56 heroes: name, cost (1–5, Alpha 7), synergies, `special` (gift/summon) | mcggdb.com S8 hero list, Dec 2026 |
| `src/lib/synergies.ts` | Every synergy's tiers, effect text and `mods` (machine-readable stats) | mcggdb.com S8 synergy pages |
| `src/lib/commanders.ts` | Commanders: skills per level, gold per win/loss, `style` that drives the fit check | Owner, in game (Chou only). Add others only from in-game text |

- Tiers whose numbers are our estimates carry `approx: true` (Dragonslayer assumes 2 Dragon Soul stacks; Dawnbringer equipment and Titan 10 are rough). The UI labels them.
- **Defender's DEF is entered ×1.5** because the bonus doubles for the first 20s of a fight. That's documented in the modal; keep the modal in sync if you change it.
- `damageType()` in `heroes.ts` guesses magic vs physical from synergies (Mage/Stargazer = magic). This is a heuristic; replace it with real data if available.
- `defaultRow()` guesses front/middle/back placement from synergies. It's used for auto-placement only.
- **Licensing:** mcggdb.com is a fan site. Before heavy promotion, check their terms and credit them (the modal and footer already credit "public community sources (mcggdb.com)"). Moonton owns all names.

**Capturing in-game data:** `scripts/capture.ps1` saves screenshots of the game window, and only while the game is the window in front, to `captures/` (git-ignored). The owner navigates; Claude reads the frames. The synergy guide was checked this way on 2026-12-15. Still to capture: hero detail pages (stats and skill numbers per star), the other equipment tabs, Encyclopedia rules (starting HP, creep rounds, selling, Go Go Cards, Chou), and ranked matches for checking the score against real fights.

**In-game data:** the owner has the MCGG Windows client (`C:\Program Files (x86)\MagicChessGoGo\moontonmcgglauncher.exe`). The game runs elevated (anti-cheat), so automated screen reading is blocked. The plan is for the owner to screenshot encyclopedia, hero and synergy pages and leaderboards, then cross-check `heroes.ts` and `synergies.ts` against them. Treat in-game text as the source of truth over the fan site.

---

## 5. How scoring works (read before touching `lib/score.ts`)

Since 2026-12-15 the score uses **real per-star hero stats** from the in-game Hero Details pages (`src/data/s8/hero-stats.json`, read by `lib/heroStats.ts`). 52 of 56 heroes are captured in game; Alpha, Bane, Gatotkaca and Moskov (not in the Gallery) come from mcggdb hero pages (section 5i).

1. **Per hero:** HP, Hybrid ATK (the game shows Physical = Magic ATK), attack speed, Initial Mana Cap (first cast), Mana Cap (later casts), skill damage %. Skill % = biggest damage row + 50% of other damage rows (`SKILL_EXTRA_ROWS`); rows that are buffs, shields, stuns or HP-based are excluded by regex in `heroStats.ts`.
2. **Damage over one fight** (`ASSUMPTIONS.fightSeconds` = 25 s): ATK × attack speed × T, plus casts × ATK × skill %. Mana: `manaPerAttack` = 10 per attack (assumption) + Stargazer mana/s.
3. **Synergy mods** (unchanged `synergies.ts`, checked against the in-game guide) multiply ATK, attack speed (incl. Bruiser double hit), damage %, crit, penetration; Starbelle cheer adds a % of the Fan's real ATK; Frostrider adds a % of the mount's ATK and 80% of its HP.
4. **Durability** = HP × (1+DEF/100) × (1+shield%) / (1−DR) × heal and lifesteal factors.
5. **Weights:** carries ×1.25 (items); front/mid/back attack for 0.85/0.95/1.0 of the fight.
6. **Power** = `powerScale` × √(team damage × team durability) × (1 + utility/100). `powerScale` only sets the number range (SPECTRE reference board ≈ 700).
7. **Grade** compares power with `PAR_BY_LEVEL` = 85% of the optimizer's best 2★ board per level, **using only costs the shop offers at that level** (`maxShopCost`). Recalibrate with `npm run calibrate` after any data or weight change and paste the output.

Reference results (2★): SPECTRE+Mage+Balmond 700 (A at L10), Starbelle 6 board 620 (B), random junk 455 (C). The optimizer, the Fill button and the optimizer dialog default to the shop's max cost for the level.

**Known limits:** skill effects that aren't damage (stuns, knock-ups, summons, ally heals), skill target counts, items, Go Go Cards, positioning beyond row weights and Shadeweaver columns, and the mana-per-attack value are not modelled or are assumptions. Next step to make it "really work": log real fights (board vs board, result) and fit `fightSeconds`, `manaPerAttack`, `SKILL_EXTRA_ROWS` and the weights to them.

## 5b. Battle simulator, field and Best lineups (added 2026-12-15)

- `lib/battle.ts` — deterministic fight between two boards on a 6×7 arena (ours y 3–5, enemy mirrored onto y 0–2). Uses `combatProfiles()` from `score.ts` (real stats + synergy effects), plus skill shields/stuns (`skillExtras`), Shadeweaver knock-ups, Phasewarper heal, lifesteal, DEF vs penetration (`100/(100+DEF−pen)`), Battle Acceleration after 30 s. Assumptions are in `BATTLE` and shown in the Battle tab: move 2 tiles/s to the nearest enemy, 10 mana per attack (`ASSUMPTIONS.manaPerAttack`) and 3 per hit taken, skill splash 40% within 1 tile, base DEF 20, average-value crits. Side order alternates each tick. ~3 ms per fight.
- `lib/meta.ts` — `archetype(level, synergy)` builds the best board that runs a synergy as high as possible (shop-cost limited); `buildField` = one per synergy + highest power; `tournament` = round robin from both sides; `analyze(board, field)` → win rate, beats/loses to, strengths and weaknesses (win speed, front-line hold time, carry survival, damage concentration).
- `src/data/s8/field.json` — precomputed field for levels 6–10 (`npm run field`, ~12 s). **Re-run after changing hero data, synergies or scoring.** `lib/field.ts` loads it.
- UI is now three tabs: **Build** (board, Gallery-style hero table with search, sidebar: score, Strengths & weaknesses vs field, suggestions, synergies; blessings/commander under "options"), **Best lineups** (ranked field, optional "build around my heroes", Load / Battle / details), **Battle** (your board vs a field board, both sides, per-hero damage and death timeline). Boards over capacity are excluded from comparisons.
- Known limits: no items, Go Go Cards, summons (Melissa's dolls, Chrono Wanderers), targeting beyond nearest enemy, or skill area beyond the splash rule. The field fills spare slots with individually strong 4–5 Gold units, so it is tougher than a real lobby where those are contested. Alpha and the Chrono Wanderers have estimated stats (not in the Gallery).

## 5c. Owner rules and changes (2026-12-15, later)

- **Say "capacity", not "level"** in the UI (the owner's term; code still uses `level`).
- **Every lineup has a Magic Crystal (+1 synergy)** (`lib/crystal.ts`, `DEFAULT_CRYSTALS = 1`). In-game (Encyclopedia → Season Information) the Choice Magic Crystal's first two options are the **holder's own Faction and Role**; the third is random; minor synergies (max tier < 4) never appear. So automatic crystals (optimizer, Fill, field, suggestions) only go on a hero that already has the synergy, which then counts twice: 5 Starbelles + a Starbelle crystal on one of them = Starbelle 6. `countSynergies` adds +1 per crystal whether or not the hero has the synergy. A crystal for a synergy the hero lacks (creep-drop crystal / random option) can only be set by hand in the hero settings. (Fixed 2026-12-16 after the owner spotted Starbelle on Eudora.)
- **Boards are built and judged at 2★.** 3★ is an option: `lib/stars.ts` lists "3★ contenders" (power gain × reachability by cost: 1–2 Gold realistic … 5 Gold very hard, 9 copies in the pool).
- **Shadeweaver wind boosts every ally in the Shadeweaver's column** (owner confirmed; the in-game text says it sweeps the column from its last tile). `shadeReach`/`inShadeWind` in `score.ts`. Auto-arrange builds lanes: Shadeweaver and carry in the same column, a front-liner at the head. An earlier "only allies in front" rule was wrong.
- **Default rows come from real ATK Range** (`heroRange` in `heroes.ts`): 1 → front, 2 → middle, 3+ → back.
- **Positions are optimized by simulation** (`lib/position.ts`): hill climbing (swaps/moves, melee kept out of the back row) against the top 6 boards, both sides. "Best positions" button in Build; "Optimize positions" per board in Best lineups; applied to every field board in `npm run field`.
- **Realistic costs:** `rarityCaps(capacity)` in `rules.ts` caps 4/5-Gold heroes (e.g. no 5-Gold below capacity 8, at most 3 at 10). Used by the field, calibration and Fill.
- **Skill data fixes:** rows that only apply at 3★ but are listed at every star are marked `threeStarOnly` in `hero-stats.json` (Nana's Kirin, Popol's wolf pack). Basic/passive/per-hit/per-second rows don't count as per-cast damage. Before this, Nana's 2★ skill was double-counted (890% instead of 440%) and she appeared in every board.
- **Field = a collection:** per synergy the best board + a variant without the first board's 3 strongest support heroes; near-duplicates dropped; capacities 3–10. Best lineups has Reroll (random support heroes held back), Regenerate, Build around my heroes.
- **Battle:** Re-battle rolls crits and target ties (seeded); Run 50 battles gives win odds; the live arena replays recorded frames (`frames` in `BattleResult`).

## 5d. Skill models and safe positioning (owner feedback, 2026-12-15)

- The owner saw optimized boards put carries/mages in front (Kimmy in front of Kadita, Pharsa and Lucy in the front row). Cause: the sim only had "attack the nearest enemy", so exposed carries were never punished, and the optimizer had no row rules.
- **Skill models** (`model` per hero in `hero-stats.json`, `skillModel()` in `heroStats.ts`), mapped by hand from each skill text: `single`, `splash` (around target), `around` (around caster), `crowd` (the enemy with the most others nearby: Pharsa ×4, Lucy, Valir), `line`, `spread` (hits scattered over enemies anywhere: Popol ×18 — "shoots from the sky", Gray, Mathilda, Valentina), `all`. `move: "dive3"` (Helcurt, Karina blink to the furthest enemy within 3 tiles on first cast), `move: "leap"` (Thamuz, Terizla, Ling, Atlas, Sora land on the crowd). `hits` multiplies the per-hit table value where the text confirms it (Pharsa, Popol, Sora, Cici, Argus, Helcurt, Mathilda, Gray, Harley, Lapu-Lapu, Zhuxin, Irithel); this also feeds the score. Area damage falls 12% per extra enemy (floor 45%).
- **Formation rules** (`lib/formation.ts`, owner feedback — e.g. Pharsa as carry ended up in the middle row): range 3+ never in front, melee never at the back; **ranged carries always in the back row**; ranged heroes fill the back row first and only overflow into the middle row (more than 7); melee fill the front row first and only overflow into the middle. **Core = ★ carries + the three strongest ranged heroes** (`coreRanged`) — all core must be in the back row (owner: Melissa was put mid-row to shield Kimmy). Only exception to the overflow rule: mounted Frostrider riders. A short-lived "Shadeweaver may guard a carry from the middle row" exception was removed. Auto-arrange and the position optimizer only produce legal layouts; illegal boards are re-arranged before searching, so the search only chooses columns (lanes, spacing, which tank guards which carry). Without these rules the sim rewarded mid-row mages for reaching the enemy back line. Fitness = wins ×10 + core (carries) survival ×4 + HP difference. Auto-arrange keeps carries in the back row; a Shadeweaver shares the carry's column in front of it.

## 5e. Board tools and bigger collections (2026-12-15)

- **Collections**: capacity 3–11, per synergy the best board + 2 variants (capacity ≥ 5), ~40–60 boards at high capacity. `npm run field` also stores each board's round-robin record (w/d/l, beats, losesTo) in `field.json`, so Best lineups opens instantly; `rankWithMine()` (`lib/field.ts`) fights only your board against the collection and updates every record. Reroll/Regenerate build live and use `tournamentAsync`.
- **Board toolbar** (Build): Auto-position (re-optimizes ~0.9 s after the heroes change — composition key, not positions, so it can't loop; remembered in localStorage `ll-autopos`), Best positions, Fill, Optimizer, Clear, Layer. The Examples dropdown is gone (the owner loads boards from Best lineups).
- **Board display**: a blessed hero (crystal) shows a "◆ Synergy" badge on its icon; other synergies appear only on hover (owner wants a clean board); a synergy-count strip sits above the board.
- **Layers** (`lib/layers.ts`): damage dealt, damage taken, survival (share of the fight alive) and Shadeweaver wind, from fights against the 6 strongest boards, both sides. Tiles are tinted and labelled.

## 5f. Best positions = `lib/reposition.ts` (owner: "should be based on different arrangements tested against different lineups")

1. **Sparring set** (`sparringSet`): the 5 strongest boards plus boards chosen to cover other synergies and threats (divers, leapers, crowd bombardment, sky/spread hitters) — 12 opponents (8 for Auto-position).
2. **Starting formations** (`startFormations`): your layout (if legal), rule-based, mirrored, carries in the centre, tanks stacked left/right, spread corners, 2 random legal layouts. Each is hill-climbed (45 steps; 25 for Auto) under the formation rules against the sparring set, both sides.
3. **Validation** (`check`): the 3 best candidates and your layout fight the **whole collection** (both sides) and 4 randomized-crit fights per sparring opponent. Combined score = 0.6 × collection win + 0.4 × randomized win (+ core survival tiebreak). Applied only if it beats yours by > 0.01, or if your layout breaks the formation rules.
4. **Position report** panel under the board: before/after for collection win, randomized win and core survival; which collection boards it got better/worse against; winning formation; fights run (~6,000, ~4 s); Undo. `npm run field` now positions every collection board with this same method (one process per capacity in parallel via `scripts/field-parallel.mjs`, then merged; `node --import tsx scripts/build-field.ts 9,10 out.json` builds single capacities).

## 5g. Items = suggestions only (owner: "just suggest items, not on the actual lineup")

- `src/data/s8/items.json` (30 combat items from the in-game Equipment pages, effects hand-mapped; notes say what's approximated or not modelled) and `lib/items.ts`. Item effects exist in the score and simulator (`combatProfiles`: ATK/ATK Speed/crit/DEF/DR/lifesteal/shield/HP; penetration vs DEF, skill DMG, mana after cast, % max-HP on basics; adjacency items reach left/right neighbours) so suggestions are measured with real numbers.
- **Never applied**: boards, Best lineups, the field, rankings and positioning are item-free. The Build sidebar's "Item suggestions" card runs `autoItems` on a copy: `itemCount(capacity)` items (1 at 3–4 … 8 at 11), each next item where it adds most power, max 3 per hero, never the same item twice on a hero (unique passives). Chou's Sash only with Chou as commander. Share links can carry items (`it`) but the UI doesn't set them.

## 5h. Evolution: capacity +1 / −1 keeping the board (owner: "gift box +1 capacity should transition, not rebuild")

- `lib/transition.ts`. **+1** (`planNextCapacity`): plans for a free slot if there is one, else one more slot than the heroes on the board (max 11). Shortlists 14 shop-available heroes (rarity caps) by power, places each on its best legal empty tile (nobody else moves), and judges by simulated fights vs a 10-board sparring set at the new capacity; also tries add + one swap for the 3 best adds, and lists collection boards ≤ 3 heroes away. **−1** (`planPrevCapacity`) = a lower commander level: first every hero the shop can't realistically give at that capacity (cost above `maxShopCost`, or beyond the `rarityCaps` 4/5-Gold counts) is swapped on its tile for the best shop-available hero (by simulated fights), then the board drops what it will miss least until it fits (greedy multi-drop). The Evolution panel shows the shop odds and realistic 4/5-Gold counts per capacity. **Capacity 3 is the minimum** (the game starts at level 3): picker 3–11, share links clamp to ≥ 3.
- Board toolbar "−1 · Evolve · cap N · +1": applies the best option right away and opens the Evolution panel with alternatives (Use), nearby boards and "Undo step" (history stack). The Capacity picker evolves automatically on ±1 for a full board (the gift-box case).
- **Pinned path** (owner: going 9 → 6 → 9 didn't return to the same board): "📌 Pin" stores the board (localStorage `ll-pin`) and `buildEvolutionPath` maps capacity 3–11 once (down by `planPrevCapacity`, up by `planNextCapacity`, ~3 s). While pinned, −1/+1 and the Capacity picker jump along that path (exact boards, so round trips are consistent); the Evolution panel shows a timeline with each capacity's simulated win rate (click to jump) and "Explore ±1 alternatives" for the normal planner. Re-pin / unpin on the toolbar. **Loading a lineup from Best lineups pins it automatically.** If the board no longer matches any board on the pinned path (by heroes, stars, crystals, mount pairs — not tiles, so Auto-position doesn't count), the next ±1 re-pins the current board first; a stale pin can never pull an old board back.
- The Optimizer button and dialog were removed (Best lineups + Evolution replace them); `optimize()` is still the engine behind archetypes, Fill and the field.

## 5i. Low roll, shapes, Alpha, Chrono Wanderer and the whole-game simulator (2026-12-16)

Owner: "most low roll is 3★ 3-cost, so all our lineups are high roll"; "is 6-6 or 6-4 better than 6-2-2?"; "do battles include ults?" (yes: every hero casts its skill from mana, real skill numbers and shapes); "consider economy: real games start 1★ low cost, then 2★, then high cost"; "add Alpha and Echomancers"; "goal: the lineup that survives the most lineup variety".

- **Hero data:** Alpha, Bane, Gatotkaca and Moskov now have real per-star HP/ATK/mana/skill numbers from mcggdb hero pages (`source` field in `hero-stats.json`; they aren't in the in-game Gallery). ATK Speed for these four is assumed (0.7 melee, 0.8 others; mcggdb lists 1 for everyone).
- **Alpha** (`giftAlpha` in `meta.ts`): SPECTRE 6 + a 2★ Valentina gifts Alpha. Only 3 copies exist, so he's **1★**. The field adds him on a free slot or in place of the hero he beats by most, keeping SPECTRE 6.
- **Chrono Wanderer** (`summonUnit` in `score.ts`): derived, never stored in `units`, so it never uses capacity. Random each match in game (default `TYPICAL_WANDERER` = Gatotkaca, the middle one; `Lineup.wanderer` picks, the Build tab has a select under the board). Stands on a free tile (melee front, Moskov back). **Owner (in game, 2026-12-16): Echomancer energy builds each round; players open with Echomancer 4–6 to charge it fast, the summon reaches 2★ at some round, then they sell the Echomancers and keep Echomancer 2 with one Echomancer + an Echomancer blessing while the real lineup goes in.** So static boards need Echomancer 2 (heroes + crystals + blessings) and get the grown 2★ (`Lineup.wandererStar` overrides). It gets Echomancer's bonuses (approx Skill DMG/HP +8/18/28/30%). Game sim (`lib/game.ts`): plans whose final board keeps a Wanderer (`echoPlan`) open with up to `GAME.openerEchomancers` = 4 cheap (≤3 Gold) Echomancers (bought and fielded first, value ×2), it joins 1★ at 100 energy and grows to 2★ at `GAME.wandererGrowsAt` = 200 energy (**assumption**: the exact growth rule isn't known); then the opener's extra Echomancers are sold (`summonRound` recorded; shown as "Echomancer opener → 2★ summon by ~X" in Whole game).
- **Low roll** (`lowRollPlan`, `archetype(..., { lowRoll: true })`, optimizer `threeStarCost/threeStarMax`, `applyThreeStars`): capacity 5–8; up to 3 heroes of ≤3 Gold (≤2 Gold at capacity 5) at 3★ (the cheap heroes whose 3★ adds most), few 4-Gold, no 5-Gold. Field boards carry `roll: "low"` (`r: "low"` in `field.json`).
- **Shapes** (`shapeOf`, `shapeArchetype`): capacity 7+ adds boards forcing two deep synergies (6-6 and 6-4 at 9+, 6-4 and 4-4 at 7–8); the 3 strongest per shape join the collection. Best lineups → Fights shows a "Synergy shapes" table (best and average win share per shape, high-roll boards).
- **Whole-game simulator** (`lib/game.ts`, `npm run games` → `src/data/s8/games.json`, run after `npm run field`): 8 players, shared pool (`POOL_COPIES`), real shop odds, gold (base + stage bonus + interest capped at 20 + streaks + win gold), EXP (+2 free, 4 for 4), copies → stars (3 = 2★, 9 = 3★), SPECTRE gifts and Alpha, Echo Energy (Wanderer joins at 100; 300/600/999 milestones' gold and EXP). Each player follows a plan (a collection board): **high roll** levels with gold above 20, rolls down once at 8, then rolls above 20; **low roll** goes to its capacity early and slow-rolls above 20 until its 3★ are done, then levels. Everyone rolls to stabilise at ≤60 HP (stage III+) and all-in at ≤35. Boards each round: target heroes first (valued ×1.35) on the plan's tiles, then the strongest others; crystal from stage II. Loss = `baseDamage(stage, round)` + star levels of the winner's survivors. **Assumed:** starting HP 100; stage I = 3 creep rounds; later stages 5 player rounds + 1 creep round (3 gold); bench 8; full refund on selling; bots have no commander (your plan can have Chou). ~60 ms per game; `games.ts` plays 900 games over ~60 plans (high: cap 8–11 tops; low: cap 5–8 tops).
- **Errors fixed (2026-12-16):** duplicate React keys on the Board's hover chips when a hero's crystal is its own synergy (now shown once as "◆ Synergy"); the public site requested every portrait and got 404s — `scripts/portraits.mjs` (runs as `predev`/`prebuild`) writes the git-ignored `src/data/portraits.json` listing the portraits in `public/heroes`, and `HeroToken` only requests those (empty on Vercel).
- **UI:** Best lineups has two modes: **Fights at capacity N** (the collection, with All/High roll/Low roll filter, low-roll badge listing the 3★ heroes, shape tag, Synergy shapes table) and **Whole game** (plans ranked by average placement, top-4 and 1st rates, HP by stage, when the full board comes out, a typical game's board/gold/HP per stage; "Play my board through 32 games" with optional Chou gold).
- **Early findings** (30-game test before the final data): mid-game strength decides survival — a capacity-7 low-roll Stargazer/Echomancer board out-placed capacity-10 dream boards, because stage III–IV losses cost ~25 HP each and full cap-10 2★ boards rarely complete before stage V.

## 6. Code map

```
src/
  app/
    layout.tsx         metadata, viewport
    page.tsx           renders <Builder/>
    globals.css        Tailwind v4 @theme tokens (ink/panel/line/gold/violet), .hex clip-path
  components/
    Builder.tsx        all lineup state and actions (add, move, swap, pair, patch, remove, blessings, presets, modals, autosave)
    Board.tsx          3×7 grid, drag/drop, markers, Shadeweaver column highlight
    HeroPool.tsx       searchable list
    HeroToken.tsx      original hexagon badge (no game art)
    Inspector.tsx      per-unit settings
    SynergyPanel.tsx   active and near-active synergies
    ScorePanel.tsx     grade, power, bars, warnings (exports GRADE_COLORS)
    HowItWorks.tsx     transparency modal
    OptimizerModal.tsx search UI
    CreatorCard.tsx    fixed-size social card (inline styles only, for html-to-image)
    ExportModal.tsx    card options, PNG download, copy link
    Modal.tsx          native <dialog> wrapper
  lib/
    heroes.ts  synergies.ts  score.ts  optimize.ts  share.ts  presets.ts
scripts/score-check.ts  scores sample boards, round-trips share codes, times the optimizer
```

Conventions:
- Pure logic lives in `lib/` with **relative imports** so `tsx scripts/...` works without path aliases. Components use `@/`.
- `CreatorCard` must use **inline styles and fixed px sizes**: `html-to-image` clones the DOM, and Tailwind classes or transforms on ancestors can render wrong.
- The share format is versioned (`"1."` prefix) and stores hero **indices** into `HEROES` (and an optional `c: [commanderIdx, level]` into `COMMANDERS`, same append-only rule). **Reordering or removing heroes breaks old links**: append new heroes at the end, or bump to `"2."` with a migration in `decodeLineup`.
- localStorage access is always wrapped in try/catch.

---

## 7. Run and verify

```bash
npm install
npm run dev            # http://localhost:3000
npm run build          # must pass before every push
npm run test:score     # prints sample scores and optimizer results; should finish in a few seconds
npm run calibrate      # recomputes grade baselines after scoring or data changes
```

Manual smoke test after UI changes: load both Examples; open Melissa's settings; open Creator card and download the story PNG; run Find best lineup at level 10; check a 390px-wide viewport (the hero list must scroll inside its panel, and the footer must not overlap).

---

## 8. Backlog (priority order)

1. **Deploy to Vercel** (section 9) and put the live URL in the README.
2. **Data check against the in-game encyclopedia** (owner's screenshots): costs, synergies, tier numbers. Fix `heroes.ts` and `synergies.ts` and recalibrate par.
3. **Commander support:** done for Chou (Dec 15, 2026): picker, effect, fit verdict, share links, card. Next: add more commanders from the owner's in-game screenshots (append to `COMMANDERS`, never reorder: share links store indices), and new `style`s with their own fit rules for non-economy commanders.
4. **Compare mode:** A vs B side by side, and a compare card for TikTok ("Which is stronger?").
5. **Shareable OG images** for share links (Next.js `ImageResponse` at `/api/og?l=…`) so links preview nicely on social apps.
6. **Short share URLs:** if links get too long, add a tiny KV store (Vercel KV/Upstash) for `/l/<id>`.
7. **Counter helper:** given an enemy lineup, show which synergies hurt it (penetration vs DEF walls, DEF vs FAIRY TAIL damage, and so on). The reasoning from the design chat is in section 10.
8. **Optimizer quality:** add a "difficulty to assemble" penalty, allow forcing specific synergies (e.g. "must include Starbelle 6"), and lower the cost bias.
9. **Season switching:** move data into `data/s8/` so a new season is a new folder.
10. Analytics (privacy-friendly, e.g. Vercel Analytics) to see which features creators use.

---

## 9. Deploying to Vercel

- **Live: https://mcgg-sim.vercel.app** (first deployed 2026-12-16). Vercel project `mcgg-sim` under the owner's account, linked in `.vercel/` (git-ignored).
- Deploy: `npm run build` must pass. The repo is connected to Vercel: **every push to `main` deploys to production** (checked 2026-12-16: the push created a production deployment with a `git-main` alias). `vercel deploy --prod --yes` also works for a manual deploy.
- `.vercelignore` keeps `public/heroes/` (personal-use portraits) and `captures/` out of deploys; the live site shows the original badges. Never remove those lines.
- Per-deployment URLs (`mcgg-xxxx-raldblox.vercel.app`) redirect to a Vercel login (deployment protection); the production alias is public.

## 10. Strategy context from the design chat (useful for features and content)

- SPECTRE is the strongest flat damage synergy (60% at 6, free gifts, Alpha). Its weakness is a second SPECTRE player (only 7 heroes). The fallback is a Mage/Titan pivot through Pharsa.
- What counters SPECTRE+Mage: FAIRY TAIL 6 (+60% DMG, +40 DEF; true damage at 10), Swiftblade 6 (penetration cancels flat DEF), Dauntless and Defender walls, Weapon Master lifesteal, Phasewarper and Titan absorbing burst.
- Cheap single-slot adds that turn on two synergies (e.g. Hylos = Shadeweaver + Defender; Balmond = Titan with Pharsa + Dauntless with Hilda) are the kind of insight the optimizer should surface and the creator card could label.
- Owner preferences: data-driven reasoning from mechanics over community opinions; honesty about uncertainty; boards drawn on the real 3×7 grid.

---

## 11. Rules for working in this repo

- Keep the "not a battle simulator" honesty everywhere: UI copy, README, card text and marketing.
- No game art, logos or scraped images. No Moonton branding in the app name.
- Run `npm run build` and `npm run test:score` before committing. Don't push a failing build.
- Don't reorder `HEROES` without migrating share links.
- Small, descriptive commits on `main` (or PRs if the owner asks).
