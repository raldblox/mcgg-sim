import { HEROES } from "@/lib/heroes";
import { MISSING_STATS, SKILL_EXTRA_ROWS } from "@/lib/heroStats";
import { ASSUMPTIONS as A, PAR_BY_LEVEL } from "@/lib/score";

const CAPTURED = HEROES.length - MISSING_STATS.length;
import { SYNERGIES } from "@/lib/synergies";
import Modal from "./Modal";

export default function HowItWorks({ onClose }: { onClose: () => void }) {
  const approx = SYNERGIES.filter((s) => s.tiers.some((t) => t.approx)).map((s) => s.name);
  return (
    <Modal title="How the score works" onClose={onClose}>
      <div className="space-y-4 text-sm leading-relaxed text-muted">
        <p className="rounded-lg bg-amber-500/10 p-3 text-amber-100">
          This scores <b>team strength from real hero stats and synergies</b>; it is <b>not a battle simulator</b>. The
          game doesn&apos;t publish its damage formula, how much mana attacks give, how heroes pick targets or how many
          enemies a skill hits, so no outside tool can predict who wins a fight. Use the score to compare lineups,
          then test your top picks in a custom room.
        </p>

        <section>
          <h3 className="mb-1 font-semibold text-text">1. Real hero stats from the game</h3>
          <p>
            HP, ATK, attack speed, range, mana and skill damage for each star level come from the in-game Hero
            Details pages ({CAPTURED} of {HEROES.length} heroes captured). The rest use the median of heroes with the
            same cost and are flagged as estimates: {MISSING_STATS.join(", ")}.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">2. Damage over one fight</h3>
          <p>
            Each hero deals basic attacks (ATK × attack speed) for a {A.fightSeconds}-second fight, plus skill casts.
            Mana comes from attacks ({A.manaPerAttack} per attack, an assumption) and Stargazer mana per second; the
            first cast uses Initial Mana Cap, later casts use Mana Cap. Skill damage is the skill&apos;s damage % of ATK;
            when a skill lists several damage rows, the biggest counts fully and the others at{" "}
            {SKILL_EXTRA_ROWS * 100}%, since they are often separate or conditional hits.
          </p>
          <p className="mt-1">
            Synergy tiers then apply: damage %, ATK % (magic ATK counts fully for magic heroes, ¼ for others), attack
            speed, crit (base crit damage +{A.baseCritDamage}%), penetration (+{A.penValue} = double), Bruiser
            basic-attack bonus, Starbelle cheer (a % of the Fan&apos;s real ATK) and Frostrider mounts (a % of the
            mount&apos;s ATK and {A.mountHpShare}% of its HP). Carries count ×{A.carryWeight} (they hold items); front,
            middle and back rows attack for {A.offenseRowWeight.join(" / ")} of the fight.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">3. Durability</h3>
          <p>
            Each hero&apos;s real HP, multiplied by Hybrid DEF (+100 = double), shields, damage reduction, heals and
            lifesteal from synergies.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">4. Power and grade</h3>
          <p>
            Power grows with team damage × team durability (the square root of the product, so a board needs both),
            plus economy and utility from synergies like Echomancer and Scavenger. The grade compares power with a
            par for your capacity, set at 85% of the best 2★ board the optimizer finds from heroes the shop can roll at
            that capacity (capacity 10 par: {PAR_BY_LEVEL[10]}). S ≥ 115% of par, A ≥ 95%, B ≥ 75%, C ≥ 55%.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">5. Stars, crystals and positions</h3>
          <p>
            Lineups are built and compared at 2★; 3★ contenders are listed separately with how reachable 9 copies are.
            Every suggested lineup carries one Magic Crystal (+1 synergy), so 5 heroes plus a crystal count as 6.
            Shadeweaver wind boosts every ally in a Shadeweaver's column. Heroes start in the
            row their attack range suits, and Best positions tests other placements in simulated fights.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">6. High roll, low roll and the whole game</h3>
          <p>
            Collections have high-roll boards (2★, expensive heroes) and low-roll boards (capacity 5–8, cheap heroes
            rerolled to 3★). SPECTRE 6 with a 2★ Valentina adds a 1★ Alpha. Echomancer 2 (often one Echomancer and a
            blessing) keeps a grown 2★ Chrono Wanderer that fights without a capacity slot. The Whole game view plays
            8-player matches from round 1 with gold, EXP, shop odds, a shared hero pool and stars: plans that keep the
            Wanderer open with Echomancer 4, sell the extras once it&apos;s 2★, then build the real lineup.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">What it doesn&apos;t cover</h3>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Some skill effects (skill summons like Melissa&apos;s dolls, healing allies); stuns, shields and skill area are approximated</li>
            <li>Items and Go Go Cards. Commander skills are shown in the Commander panel with a rough fit check, but don&apos;t change power</li>
            <li>Targeting, movement, range and what your opponent is playing</li>
            <li>In the Whole game: real players&apos; decisions, Go Go Cards, items, creep drops and the exact round structure (assumed)</li>
          </ul>
        </section>

        <p className="border-t border-line pt-3 text-xs">
          Hero stats and synergy numbers checked against the game client (patch 8.1, December 2026); some rules from public community sources (mcggdb.com). Fan-made and not
          affiliated with Moonton. Hero and synergy names belong to their owners.
        </p>
      </div>
    </Modal>
  );
}
