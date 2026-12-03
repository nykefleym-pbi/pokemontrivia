# Pokémon Trivia Battle

A mobile-first **Pokémon trivia battler**, installable as a PWA. Answer Pokémon questions to battle wild Pokémon, trainers and Gym Leaders along a route, fill your Pokédex, hatch Legendary and Mythical eggs, and battle other players live in the Arena.

Live: https://pokemontriviabattle.vercel.app

> Trivia is the combat system: each correct answer is an attack. Speed, streaks, type matchups, abilities, items and status conditions all key off how fast and how well you answer.

---

## The game

The app has five tabs: **Home, Shop, Arena, Dex, Profile**. The look is the dark "Night Arena" design with pixel-art battlefields (Figma file `VXn2VXVqc9o7G8YujacXbr`).

### Home: the route

Home is a path of stops leading to the next Gym, region by region (Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, Paldea; Alola's trial captains stand in for gyms). A region's first gym needs 4 battle stops, each gym after it one more. In order:

1. **Wild battles** in the tall grass (base forms of the region). Win and you catch it. Rarely, one is the region's **Legendary** (1%, rising 0.1% per wild battle without one, up to 3%) or **Mythical** (0.25%): a 250 HP boss under a red sky with harder questions. Win and you catch it; lose and it flees. One you've caught never appears in the wild again.
2. **Who's That Pokémon?** One round per clock hour, in one of seven variations picked at random: silhouette (name or types), close-up, cry, typing, Pokédex entry, or **5 Clues** (typing, region, forms and evolution, category, appearance; a wrong name shows the next clue). A right answer registers it as *seen*. A round still on its timer is skipped. Beside it, **Memory Match** is an optional bonus coin: match the pairs (Pokémon only, or Pokémon and trainers) before time runs out; one try per route, at a level the route picks (Easy 6 pairs/60 s, Normal 8/75 s, Hard 10/90 s).
3. **Trainer battles.** Their Pokémon is scanned into your Pokédex as *seen*, never caught.
4. **Pokédle.** Name the route's mystery Pokémon in 6 guesses. A Case File adds up what each guess proved; Officer Jenny gives a witness report after guess 3 and a sketch (its shadow) after guess 5. Solving it registers it as *seen* (only battles catch).
5. **Daily Quest.** Beat Rotom in 10 questions; every right answer pays, a perfect run doubles it. Skipped if already done today.
6. **The Gym.** Beat the leader for the badge and move to the next route. Lose, and one trainer win reopens it.

After a region's last badge its route becomes the **Gym Rematch** route: every gym again at ★ (300 HP, 20 s answers, 1.5× rewards + 300 coins), then ★★ (375 HP, 15 s, 2× + a premium item), then ★★★ (500 HP, 12 s, the fully evolved ace, 3× + a gold badge frame). All ★★★ earns that region's Gym Master trophy, plays the **End Credits** and ends the region's route.

The **Elite Four** steps in once every 5 peak levels (Kanto to Unova). A **Mega Raid**, when one is live, appears on Home for players with 2+ badges.

### Arena

- **Battle now:** live matchmaking against a player near your level (rated, with a leaderboard). No match in 15 seconds and you battle **Clembot**, the Training Bot.
- **Battle Rewards:** a set of 5 rewards (TP, XP, an item, coins, a premium item) unlocked by trainer-battle wins; collect them before battling on.
- **Nearby Battle:** scan a friend's Battle Code (QR) for a live battle.
- **Mega Raid:** a scheduled boss (400 HP, 50 questions, 2 tries); a live raid leads the page.
- Your record, the Trainer Battles and Training Bot trophies (50 / 250 / 500 / 1,000 battles), and recent battles.

### Pokédex

Every species is a silhouette, *seen*, or *caught*. Meeting a seen-only Pokémon in battle 4 times catches it. Entries show the snow-globe sprite, facts, the Pokédex text, abilities, the evolution line, and for Legendaries and Mythicals their **signature ability**.

### Partners, eggs and progression

- Your **partner** battles for you. Training Points (TP) make it stronger and pay for evolution.
- **Legendary and Mythical** Pokémon (111 of them, including the seven Ultra Beasts Nihilego to Guzzlord) come only from **Poké Eggs**, and each has a signature ability on top of its type ability.
- XP and levels, league ranks, a daily gift (7-day cycle, one missed day forgiven), a day streak with up to 2 Streak Freezes, trophies and gym badges.
- **Battlefields** (Profile): Morning/Evening is free; each themed field costs 2,000 coins plus 5 Arena battles since the last purchase.

### Social

Friends and friend codes, a Trainer Card share poster, friend challenges, a referral campaign, and an in-app feedback form that files GitHub issues.

---

## Tech stack

- **Framework:** TanStack Start / TanStack Router (file-based routes) on React 19 + Vite 7, TypeScript.
- **State:** Zustand (sliced store) persisted to `localStorage`, synced to Supabase (`save-sync`).
- **UI:** Tailwind CSS v4 tokens in `src/styles.css`, the `na-*` component kit in `src/components/na/`, Framer Motion. Dark theme only.
- **Backend:** Supabase: Postgres with RLS, Auth, Realtime, Edge Functions, `pg_cron` / `pg_net`.
- **PWA / Push:** `vite-plugin-pwa` (injectManifest) + Web Push (VAPID).
- **Tests:** Vitest, colocated `*.test.ts(x)`.

## Getting started

Node.js 20+ and npm. The app expects the Supabase environment variables below.

```bash
npm install
npm run dev          # prints the local URL
npm run typecheck && npm run lint && npm run test && npm run build
```

| Script | Does |
| --- | --- |
| `npm run dev` | Vite dev server. |
| `npm run build` | Production build + service worker copy (`scripts/copy-sw.mjs`). |
| `npm run preview` | Preview the production build. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run lint` / `format` | ESLint / Prettier. |
| `npm run test` | Vitest, once. |
| `npm run bundle:edge` | Bundle an Edge Function that imports app code (`scripts/bundle-edge-function.mjs`). |

## Environment variables

**Client** (`VITE_` prefix): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_CURATED_SUPABASE_URL`, `VITE_CURATED_SUPABASE_PUBLISHABLE_KEY` (the curated question bank; may be the same project).

**Edge Functions** (`supabase secrets set`, never committed): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, the push cron secret, and `GITHUB_TOKEN` + `FEEDBACK_WEBHOOK_SECRET` for feedback-to-issue.

## Project structure

```
src/
  routes/       index (onboarding), battle (Home route + every solo mode), arena,
                shop, pokedex, profile, whos-that-pokemon, pvp.live.$matchId,
                pvp.$matchId (friend challenge), pvp.chat.$matchId, refer, api.*
  components/   battle-screen, live-pvp-battle-screen, daily-screen, route-home,
                mega/*, result-screen, dex-detail, versus-screen,
                na/ (Night Arena kit: buttons, sheets, battle field, icons), ui/ (shadcn)
  engine/       pure battle math (damage, turns, live PvP answers)
  lib/          route.ts, gym-leaders.ts, elite-four.ts, pokedex.ts, rewards/,
                arena-rewards.ts, mega/, pvp-*.ts, signature-*.ts, store/ ...
  content/      item definitions
supabase/
  migrations/   schema, RLS and RPCs (source of truth)
  functions/    battle-solo, daily-run, whos-that, mega-run, mega-reward-claim,
                pvp-live-resolve-turn, rewards-grant, save-sync, send-push,
                daily-reminders, feedback-to-issue, chat-report-to-issue
public/         battle/ (pixel fields, FX, face-off art), dex/, trainers/, badges/,
                types/, ui/, icons/, loading/, trophies/, song/
```

## Backend (Supabase)

- **Postgres + RLS** for profiles, friends, curated questions, Mega events and runs, Daily runs, referrals, push subscriptions, feedback, and the live PvP tables (`pvp_live_matches`, `pvp_live_effects`, the matchmaking queue).
- **Server-authoritative PvP:** live battles resolve through SECURITY DEFINER RPCs (`submit_pvp_live_answer`, the signature-engine tick, the bot RPCs); damage is clamped and ability and item magnitudes are looked up server-side.
- **Migrations** in `supabase/migrations/` mirror every applied change.

## Documentation

- [`docs/GAME_REFERENCE.md`](./docs/GAME_REFERENCE.md): mechanics and formulas (rewards, damage, abilities, items, modes).
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md): code structure and conventions.
- [`docs/REPO_MAP.md`](./docs/REPO_MAP.md): a July 2026 "where to read" map. For the current call graph run `node scripts/repo-map.mjs` (writes `graphify-out/`).
- [`docs/agent-team/`](./docs/agent-team/): the sub-agent team and how work is handed between agents.
- [`CLAUDE.md`](./CLAUDE.md): rules for agents working in this repo.

## Conventions

- Reward and damage arithmetic lives in `src/lib/rewards/`, `src/engine/`, `src/lib/pvp-combat.ts` and `src/lib/game-data.ts`. Call the helpers; never inline the math.
- Use the theme tokens and the `na-*` kit; icons come from the Figma icon set (`NaIcon`, `NaGlossIcon`, `NaRewardIcon`), trainer art from `public/trainers`.
- Every full-screen overlay uses the shared back layer (`NaSheet`, `NaScreenDialog` or `useBackLayer`) so the phone's Back goes one level.
- Loading stays inside the screen (skeletons, slim bars); never show a dash for missing data.
- Every new looping animation respects Reduce Motion.
- Any applied Supabase change is mirrored as a migration.
- Typecheck, lint, test and build green before pushing to `main` (which deploys to production).
