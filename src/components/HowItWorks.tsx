import { ASSUMPTIONS as A, PAR_BY_LEVEL } from "@/lib/score";
import { SYNERGIES } from "@/lib/synergies";
import Modal from "./Modal";

export default function HowItWorks({ onClose }: { onClose: () => void }) {
  const approx = SYNERGIES.filter((s) => s.tiers.some((t) => t.approx)).map((s) => s.name);
  return (
    <Modal title="How the score works" onClose={onClose}>
      <div className="space-y-4 text-sm leading-relaxed text-muted">
        <p className="rounded-lg bg-amber-500/10 p-3 text-amber-100">
          This is a <b>synergy scorer, not a battle simulator</b>. The game doesn&apos;t publish hero HP for every
          star level, its damage formula or how heroes pick targets, so no outside tool can predict who wins a fight.
          Use the score to compare lineups, then test your top picks in a custom room.
        </p>

        <section>
          <h3 className="mb-1 font-semibold text-text">1. Every hero starts with a base value</h3>
          <p>
            Cost weight ({Object.entries(A.costWeight).map(([k, v]) => `${k}g ${v}`).join(", ")}) × star weight
            (1★ {A.starWeight[1]}, 2★ {A.starWeight[2]}, 3★ {A.starWeight[3]}).
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">2. Active synergy tiers turn into stat bonuses</h3>
          <p>
            The published tier numbers (damage %, ATK %, attack speed, crit, penetration, DEF, shields, lifesteal,
            mana) are applied to the heroes they affect: members, all allies, the Fan, a Shadeweaver&apos;s
            column, the Mech Platform Titan or mounted riders.
          </p>
          <p className="mt-1">
            Estimates are used where the game gives no fixed number: {approx.join(", ")} (for example, Dragonslayer
            assumes 2 Dragon Soul stacks). Defender&apos;s DEF counts 1.5× because it doubles for the first 20 seconds.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">3. Offense and defense</h3>
          <p>
            Offense multiplies damage %, ATK % (magic ATK counts fully for magic heroes, ¼ for others),
            attack speed (×{A.attackSpeedValue}), crit (base crit damage +{A.baseCritDamage}%), penetration
            (+{A.penValue} = double), mana (+{A.manaValue * 100}% per mana/s) and Bruiser bonuses. Carries count
            {" "}{A.carryWeight}×; otherwise front, middle and back rows count {A.offenseRowWeight.join(" / ")}.
          </p>
          <p className="mt-1">
            Defense multiplies Hybrid DEF (+100 = double), shields, damage reduction and heals. Front, middle and
            back rows count {A.defenseRowWeight.join(" / ")}. A Frostrider mount adds its value to its rider.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">4. Power and grade</h3>
          <p>
            Power = 10 × ({A.offShareOfPower} × offense + {A.defShareOfPower} × defense + {A.utilityValue} × utility).
            The grade compares power with a par for your level, set at 85% of the best 2★ board the optimizer
            finds (level 10 par: {PAR_BY_LEVEL[10]}). S ≥ 115% of par, A ≥ 95%, B ≥ 75%, C ≥ 55%.
          </p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold text-text">What it doesn&apos;t cover</h3>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Individual hero skills and stats beyond cost and star level</li>
            <li>Items and Go Go Cards. Commander skills are shown in the Commander panel with a rough fit check, but don&apos;t change power</li>
            <li>Targeting, movement, range and what your opponent is playing</li>
            <li>Contested heroes and how hard a lineup is to assemble</li>
          </ul>
        </section>

        <p className="border-t border-line pt-3 text-xs">
          Season 8 data compiled from public community sources (mcggdb.com, December 2026). Fan-made and not
          affiliated with Moonton. Hero and synergy names belong to their owners.
        </p>
      </div>
    </Modal>
  );
}
