# Lineup Lab: Magic Chess: Go Go lineup builder & scorer

A fan-made Next.js app for Magic Chess: Go Go (Season 8): build lineups, battle them in a simulator built on real in-game hero stats, find the best lineups per capacity, evolve your board as capacity changes, and export creator cards for TikTok / Reels.

**Live: https://mcgg-sim.vercel.app**

## Features

- **Build**: 3×7 board with the in-game Gallery hero table; carries, Lightstick, Mech Platform, Magic Crystals (the holder's own synergy, counts twice), Frostrider mounts. Synergy strip above the board; crystal badges on blessed heroes; synergies on hover.
- **Real stats**: per-star HP, ATK, attack speed, range, mana and skill numbers for 52 of 56 heroes, from the in-game Hero Details pages.
- **Battle simulator**: board vs board on the arena with skill shapes from the in-game texts (divers, leapers, crowd bombardment, spread hits), live replay, re-battles with rolled crits, win odds over 50 fights.
- **Best lineups**: for capacity 3–11, the best board around each synergy plus variants, positioned and ranked by a full round robin (thousands of simulated fights); your board joins the ranking.
- **Best positions / Auto-position**: many starting formations tested against varied opponents, checked against the whole collection before applying; position report with Undo.
- **Evolution**: capacity +1 adds the best hero without rebuilding; −1 follows the lower level's shop. Pin a lineup to follow its full path 3–11 both ways.
- **Analysis**: strengths and weaknesses, heatmap layers (damage, damage taken, survival, Shadeweaver wind), 3★ contenders, item suggestions.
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
