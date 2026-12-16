"use client";

import { useEffect, useRef, useState } from "react";
import portraits from "@/data/portraits.json";
import { COST_COLORS, type Hero } from "@/lib/heroes";

// Portraits that exist on this machine (scripts/portraits.mjs); empty on the public site.
const HAS_PORTRAIT = new Set<string>(portraits as string[]);

const initials = (name: string) => {
  const parts = name.replace(/-/g, " ").split(" ").filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
};

/**
 * Hero badge. Uses the real portrait from /heroes/<id>.png when it exists on this
 * machine (cut from the owner's own game screenshots, git-ignored, personal use only).
 * Otherwise an original hexagon in the hero's cost colour with initials.
 */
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
  const [failed, setFailed] = useState(false);
  const noIcon = failed || !HAS_PORTRAIT.has(hero.id);
  const img = useRef<HTMLImageElement>(null);
  // A missing file can fail before React attaches onError (server-rendered <img>), so check once mounted.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, [hero.id]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {noIcon ? (
        <>
          <div className="hex absolute inset-0" style={{ background: color }} aria-hidden="true" />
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
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img}
          src={`/heroes/${hero.id}.png`}
          alt=""
          width={size}
          height={size}
          draggable={false}
          onError={() => setFailed(true)}
          style={{
            width: size,
            height: size,
            borderRadius: "50%",
            boxShadow: `0 0 0 ${Math.max(1.5, size * 0.05)}px ${color}`,
            display: "block",
          }}
        />
      )}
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
