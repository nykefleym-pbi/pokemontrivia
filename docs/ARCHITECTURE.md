# Architecture

## Project structure

- `src/routes/`: file-based TanStack Start routes. `index.tsx` (onboarding), `battle.tsx` (Home route and every solo mode: route battles, gyms, Elite Four, Daily Quest, Mega Raid), `arena.tsx`, `shop.tsx`, `pokedex.tsx`, `profile.tsx`, `whos-that-pokemon.tsx`, `pvp.live.$matchId.tsx` (live battles), `pvp.$matchId.tsx` (friend challenges), `pvp.chat.$matchId.tsx`, `refer.tsx`, and API server routes `api.*.ts`.
- `src/components/`: React UI. Battle screens (`battle-screen.tsx`, `live-pvp-battle-screen.tsx`, `daily-screen.tsx`, `mega/*`), Home (`route-home.tsx`), results (`result-screen.tsx`, `mistakes-review.tsx`), Pokédex entry (`dex-detail.tsx`), the face-off (`versus-screen.tsx`), and two kits: `na/` (the Night Arena design: buttons, sheets, glass rows, battle field, question panel, icons) and `ui/` (shadcn primitives).
- `src/engine/`: pure battle math (damage, turns, live-battle answers), shared with Edge Functions.
- `src/lib/`: pure logic and data. Route and progression (`route.ts`, `gym-leaders.ts`, `elite-four.ts`, `pokedex.ts`, `level-curve.ts`), rewards (`rewards/`, `arena-rewards.ts`, `level-rewards.ts`), live battles (`pvp-live.ts`, `pvp-combat.ts`, `pvp-bot.ts`, `training-bot.ts`), signature abilities (`signature-*.ts`), Mega Raid (`mega/`), state (`store.ts` + `store/slices/`), navigation (`back-stack.ts`), and helpers (`haptics.ts`, `use-reduced-motion.ts`, `audio.ts`).
- `src/content/`: item and status definitions.
- `src/integrations/supabase/`: generated client and auth middleware (do not edit).
- `supabase/`: migrations (source of truth for schema and RPCs) and Edge Functions.
- Tests live next to source as `*.test.ts(x)` and run under Vitest.

## Conventions

- **Rewards.** Formulas live in `src/lib/rewards/` (`battleReward` for route, gym and Elite battles, `pvpReward`, `dailyReward`, `WHOS_THAT_XP`), `src/lib/arena-rewards.ts` and `src/lib/mega/schedule.ts` (`MEGA_REWARD`, `megaRankScale`). Components call these helpers; never inline the arithmetic.
- **API calls.** Client HTTP goes through `src/lib/api/` (`client.ts`, `trivia.ts`, `pokeapi.ts`); Supabase RPCs through the `lib/pvp*.ts`, `lib/social.ts` and `lib/mega/` wrappers.
- **UI.** Build screens from the `na-*` kit and the theme tokens in `src/styles.css`. Dark theme only. Icons come from the Figma set (`NaIcon`, `NaGlossIcon`, `NaRewardIcon`); trainer art from `public/trainers`.
- **Navigation.** Every full-screen overlay registers with the back stack (`NaSheet`, `NaScreenDialog`, or `useBackLayer` from `lib/back-stack.ts`) so the phone's Back closes one level at a time.
- **Loading.** Loading stays inside the screen (skeletons, `na-loadbar`); never show a dash for missing data.
- **Motion.** Every looping animation honours Reduce Motion (`useReducedMotion`, or the `:root.reduce-motion` CSS class plus the media query).
- **Tests.** Pure functions in `src/lib/` and `src/engine/` carry `*.test.ts` coverage; battle screens have characterization tests that pin behaviour.
