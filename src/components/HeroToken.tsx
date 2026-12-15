import { COST_COLORS, type Hero } from "@/lib/heroes";

const initials = (name: string) => {
  const parts = name.replace(/-/g, " ").split(" ").filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
};

/** Original badge: hexagon in the hero's cost colour with initials. No game art. */
export default function HeroToken({
  hero,
  size = 40,
  star,
}: {
  hero: Hero;
  size?: number;
  star?: number;
}) {
  const color = COST_COLORS[hero.cost];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className="hex absolute inset-0"
        style={{ background: color }}
        aria-hidden="true"
      />
      <div
        className="hex absolute flex items-center justify-center font-bold"
        style={{
          inset: Math.max(2, size * 0.07),
          background: "#141821",
          color,
          fontSize: size * 0.34,
        }}
        aria-hidden="true"
      >
        {initials(hero.name)}
      </div>
      {star ? (
        <div
          className="absolute left-1/2 -translate-x-1/2 rounded-full px-1 font-bold leading-none"
          style={{
            bottom: -size * 0.12,
            fontSize: Math.max(9, size * 0.22),
            background: color,
            color: "#0c0e13",
          }}
          aria-label={`${star} star`}
        >
          {"★".repeat(star)}
        </div>
      ) : null}
    </div>
  );
}
