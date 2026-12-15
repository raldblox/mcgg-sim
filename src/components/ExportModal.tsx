"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import type { Lineup, Score } from "@/lib/score";
import CreatorCard, { type CardOptions } from "./CreatorCard";
import Modal from "./Modal";

const ACCENTS = ["#ffb547", "#8b7cff", "#38bdf8", "#f472b6", "#4fb286"];

export default function ExportModal({
  lineup,
  score,
  shareUrl,
  onClose,
}: {
  lineup: Lineup;
  score: Score;
  shareUrl: string;
  onClose: () => void;
}) {
  const [opts, setOpts] = useState<CardOptions>(() => {
    let handle = "@yourhandle";
    try {
      handle = localStorage.getItem("ll-handle") || handle;
    } catch {}
    return { format: "story", handle, subtitle: `Capacity ${lineup.level}`, showScore: true, accent: ACCENTS[0] };
  });
  const [status, setStatus] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const set = (p: Partial<CardOptions>) => setOpts((o) => ({ ...o, ...p }));

  const W = 1080;
  const H = opts.format === "story" ? 1920 : 1080;
  const scale = opts.format === "story" ? 0.26 : 0.4;

  const download = async () => {
    if (!cardRef.current) return;
    setStatus("Rendering…");
    try {
      try {
        localStorage.setItem("ll-handle", opts.handle);
      } catch {}
      const url = await toPng(cardRef.current, { width: W, height: H, pixelRatio: 1, cacheBust: true });
      const a = document.createElement("a");
      const name = (lineup.title || "lineup").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "lineup";
      a.href = url;
      a.download = `${name}-${opts.format}.png`;
      a.click();
      setStatus("Downloaded.");
    } catch {
      setStatus("Couldn't render the image. Try again, or take a screenshot of the preview.");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus("Link copied. Paste it in your bio or comments.");
    } catch {
      setStatus(shareUrl);
    }
  };

  return (
    <Modal title="Creator card" onClose={onClose} wide>
      <div className="grid gap-5 md:grid-cols-[1fr_auto]">
        <div className="space-y-3 text-sm">
          <fieldset>
            <legend className="mb-1 text-xs text-muted">Format</legend>
            <div className="flex gap-2">
              {(["story", "square"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => set({ format: f })}
                  aria-pressed={opts.format === f}
                  className={`min-h-10 flex-1 rounded-lg font-semibold ${opts.format === f ? "bg-gold text-gold-ink" : "bg-panel-2 text-muted"}`}
                >
                  {f === "story" ? "9:16 TikTok / Reels" : "1:1 Post"}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Your handle</span>
            <input value={opts.handle} onChange={(e) => set({ handle: e.target.value })} className="rounded-lg border border-line bg-panel-2 px-3 py-2" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Subtitle (commander, patch, tip)</span>
            <input value={opts.subtitle} onChange={(e) => set({ subtitle: e.target.value })} className="rounded-lg border border-line bg-panel-2 px-3 py-2" />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={opts.showScore} onChange={(e) => set({ showScore: e.target.checked })} />
            Show grade and power
          </label>
          <fieldset>
            <legend className="mb-1 text-xs text-muted">Accent colour</legend>
            <div className="flex gap-2">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  onClick={() => set({ accent: c })}
                  aria-label={`Accent ${c}`}
                  aria-pressed={opts.accent === c}
                  className={`h-9 w-9 rounded-full ${opts.accent === c ? "ring-2 ring-white ring-offset-2 ring-offset-panel" : ""}`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2 pt-2">
            <button onClick={download} className="rounded-xl bg-gold py-3 font-display font-bold text-gold-ink">
              Download PNG ({W}×{H})
            </button>
            <button onClick={copyLink} className="rounded-xl border border-line py-3 font-semibold">
              Copy share link
            </button>
            {status && <p className="break-all text-xs text-muted" role="status">{status}</p>}
          </div>
        </div>

        <div
          className="mx-auto overflow-hidden rounded-xl border border-line"
          style={{ width: W * scale, height: H * scale }}
        >
          <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: W, height: H }}>
            <CreatorCard ref={cardRef} lineup={lineup} score={score} opts={opts} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
