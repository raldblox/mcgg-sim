import { forwardRef } from "react";
import { COMMANDER_BY_ID } from "@/lib/commanders";
import { COST_COLORS, HERO_BY_ID } from "@/lib/heroes";
import { COLS, ROWS, mechaUnit, type Lineup, type Score } from "@/lib/score";
import { SYNERGY_BY_NAME } from "@/lib/synergies";
import { GRADE_COLORS } from "./ScorePanel";
import HeroToken from "./HeroToken";

export type CardOptions = {
  format: "story" | "square";
  handle: string;
  subtitle: string;
  showScore: boolean;
  accent: string;
};

/** Fixed-size social card (1080×1920 story or 1080×1080 square), exported as PNG. */
const CreatorCard = forwardRef<HTMLDivElement, { lineup: Lineup; score: Score; opts: CardOptions }>(
  function CreatorCard({ lineup, score, opts }, ref) {
    const story = opts.format === "story";
    const W = 1080;
    const H = story ? 1920 : 1080;
    const tile = story ? 134 : 104;
    const fighters = lineup.units.filter((u) => !u.mountOf);
    const mounts = Object.fromEntries(lineup.units.filter((u) => u.mountOf).map((u) => [u.mountOf!, u]));
    const mecha = mechaUnit(lineup);
    const at = (r: number, c: number) => fighters.find((u) => u.row === r && u.col === c);
    const activeSyn = score.active.filter((a) => a.tier);
    const carries = fighters.filter((u) => u.carry);

    return (
      <div
        ref={ref}
        style={{
          width: W,
          height: H,
          background: "#0c0e13",
          color: "#e9ecf2",
          fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif',
          padding: story ? "96px 64px 300px" : "56px 56px 48px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: story ? 44 : 28,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, background: opts.accent }} />

        <div style={{ display: "flex", alignItems: "flex-start", gap: 28 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: story ? 26 : 22, letterSpacing: 6, color: opts.accent, fontWeight: 700, textTransform: "uppercase" }}>
              Magic Chess: Go Go · Lineup
            </div>
            <div style={{ fontSize: story ? 88 : 68, fontWeight: 800, lineHeight: 1.02, marginTop: 14, wordBreak: "break-word" }}>
              {lineup.title || "My lineup"}
            </div>
            {opts.subtitle && (
              <div style={{ fontSize: story ? 36 : 28, color: "#9aa3b5", marginTop: 14 }}>{opts.subtitle}</div>
            )}
          </div>
          {opts.showScore && (
            <div style={{ textAlign: "center", flexShrink: 0 }}>
              <div
                style={{
                  width: story ? 168 : 132, height: story ? 168 : 132, borderRadius: 28,
                  background: GRADE_COLORS[score.grade], color: "#0c0e13",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: story ? 112 : 88, fontWeight: 900,
                }}
              >
                {score.grade}
              </div>
              <div style={{ fontSize: story ? 30 : 24, marginTop: 10, color: "#9aa3b5" }}>
                Power <b style={{ color: "#e9ecf2" }}>{score.power}</b>
              </div>
            </div>
          )}
        </div>

        <div>
          <div style={{ textAlign: "center", fontSize: 22, letterSpacing: 6, color: "#6b7385", marginBottom: 12 }}>ENEMY SIDE</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${COLS}, ${tile}px)`, gap: 12, justifyContent: "center" }}>
            {Array.from({ length: ROWS }).map((_, r) =>
              Array.from({ length: COLS }).map((_, c) => {
                const u = at(r, c);
                const h = u ? HERO_BY_ID[u.heroId] : null;
                const m = u ? mounts[u.uid] : undefined;
                return (
                  <div
                    key={`${r}${c}`}
                    style={{
                      width: tile, height: tile * 1.18, borderRadius: 16,
                      background: u ? "#1b202b" : "#12151c",
                      border: `2px solid ${u?.carry ? opts.accent : u ? "#2a3140" : "#1d222c"}`,
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                      gap: 8, position: "relative",
                    }}
                  >
                    {u && h && (
                      <>
                        <HeroToken hero={h} size={tile * 0.56} star={u.star} />
                        <div style={{ fontSize: tile * 0.15, fontWeight: 700, maxWidth: tile - 10, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 6 }}>
                          {h.name}
                        </div>
                        <div style={{ position: "absolute", top: 6, left: 8, fontSize: tile * 0.15, display: "flex", gap: 4 }}>
                          {u.carry && <span style={{ color: opts.accent }}>★</span>}
                          {u.lightstick && <span style={{ color: "#f472b6" }}>✦</span>}
                          {mecha?.uid === u.uid && <span style={{ color: "#cbd5e1" }}>⬢</span>}
                        </div>
                        {m && (
                          <div style={{ position: "absolute", top: 6, right: 6, fontSize: tile * 0.11, background: "#0c4a6e", color: "#bae6fd", padding: "2px 6px", borderRadius: 6, fontWeight: 700 }}>
                            +{HERO_BY_ID[m.heroId].name.split(" ")[0]}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: story ? 14 : 10 }}>
          {activeSyn.map((a) => (
            <div
              key={a.name}
              style={{
                display: "flex", alignItems: "center", gap: 12,
                background: SYNERGY_BY_NAME[a.name].color, color: "#0c0e13",
                borderRadius: 14, padding: story ? "12px 22px" : "8px 16px",
                fontSize: story ? 34 : 26, fontWeight: 800,
              }}
            >
              <span>{a.count}</span>
              <span>{a.name}</span>
            </div>
          ))}
        </div>

        {story && carries.length > 0 && (
          <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
            <div style={{ fontSize: 28, color: "#9aa3b5", letterSpacing: 4 }}>CARRIES</div>
            {carries.map((c) => {
              const h = HERO_BY_ID[c.heroId];
              return (
                <div key={c.uid} style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <HeroToken hero={h} size={64} />
                  <span style={{ fontSize: 36, fontWeight: 800, color: COST_COLORS[h.cost] }}>{h.name}</span>
                </div>
              );
            })}
          </div>
        )}

        {story && opts.showScore && (
          <div style={{ display: "flex", gap: 20 }}>
            {[
              ["Offense", score.offense, score.offenseGain, "#ff7a59"],
              ["Defense", score.defense, score.defenseGain, "#4fb286"],
            ].map(([label, v, g, c]) => (
              <div key={label as string} style={{ flex: 1, background: "#141821", border: "2px solid #2a3140", borderRadius: 20, padding: "22px 26px" }}>
                <div style={{ fontSize: 26, color: "#9aa3b5", letterSpacing: 3 }}>{(label as string).toUpperCase()}</div>
                <div style={{ fontSize: 56, fontWeight: 900, color: c as string, marginTop: 4 }}>{v as number}</div>
                <div style={{ fontSize: 26, color: "#9aa3b5" }}>synergies ×{(g as number).toFixed(2)}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: story ? 30 : 24, color: "#9aa3b5" }}>
          <span style={{ color: "#e9ecf2", fontWeight: 800, fontSize: story ? 40 : 30 }}>{opts.handle}</span>
          <span>
            Capacity {lineup.level}
            {lineup.commander && COMMANDER_BY_ID[lineup.commander.id] ? ` · ${COMMANDER_BY_ID[lineup.commander.id].name}` : ""}
            {" "}· made with Lineup Lab
          </span>
        </div>
      </div>
    );
  },
);

export default CreatorCard;
