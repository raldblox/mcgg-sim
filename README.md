# Lineup Lab: Magic Chess: Go Go lineup builder & scorer

A fan-made Next.js app for building Magic Chess: Go Go (Season 8) lineups, scoring them, finding the strongest board for your level, and exporting creator cards for TikTok / Reels.

## Features

- **3×7 board builder**: click or drag heroes from the pool, move or swap them, set star level, carries, Lightstick (Starbelle Fan), Mech Platform (Titan), Magic Crystals and Frostrider mounts (rider and mount share a tile).
- **Live synergies**: every active tier, the next breakpoint and the published effect text.
- **Blessings**: add +1 to any synergy (e.g. Dragonslayer blessing, Starbelle crystal).
- **Scorer**: offense, defense and utility scores, plus how much your synergies multiply them. Power and a grade relative to your level. Every assumption is listed in the app under "How the score works".
- **Optimizer**: beam search over the hero pool for the highest-power board at a given level, optionally keeping your current heroes.
- **Share links**: the whole lineup is encoded in `?l=…`. It's also saved in the browser automatically.
- **Creator card**: 1080×1920 (9:16) or 1080×1080 PNG with board, synergies, carries, grade and your handle. Content stays clear of TikTok's bottom caption area.

## The score is not a battle simulator

The game doesn't publish full hero stats, its damage formula or how heroes pick targets, so the app scores synergy value with transparent assumptions. Use it to shortlist lineups, then test them in a custom room.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # production build
npm run test:score   # scores sample boards + runs the optimizer
```

## Updating data

- `src/lib/heroes.ts`: hero pool (cost, synergies)
- `src/lib/synergies.ts`: tier numbers and how each maps to stats (`approx: true` marks estimates)
- `src/lib/score.ts`: scoring weights (`ASSUMPTIONS`) and grade baselines (`PAR_BY_LEVEL`)

Season 8 data was compiled from public community sources (mcggdb.com, December 2026). Check their terms before launching publicly, and credit them.

## Deploy

Push to GitHub and import the repo on Vercel. There's nothing to configure.

---

Fan-made, not affiliated with Moonton. Hero and synergy names belong to their owners. No game art is used: heroes are shown as original initial badges.
