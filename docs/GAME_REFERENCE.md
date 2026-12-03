# Pokémon Trivia Battle — Game Reference

> A comprehensive, source-accurate reference for the game exactly as it exists in the codebase. Every number, formula, cost, name, and effect below is transcribed directly from the source and cited inline as `` (`path`) `` so future readers can verify it. This is a living reference for the product owner; where the code itself flags a simplification or an unwired mechanic, that is called out honestly rather than papered over.

**Last updated:** 2026-12-02 (modes, rewards, signature engine, Pokédex, Home route, Arena). Sections 4, 5 and 7–11 were last fully re-verified in July 2026.

---

## Table of Contents

1. [Overview & Modes](#1-overview--modes)
2. [Progression: Levels / XP / Ranks](#2-progression-levels--xp--ranks)
3. [Rewards & Economy Calculations](#3-rewards--economy-calculations)
4. [Solo Battle Combat Math](#4-solo-battle-combat-math)
5. [Type Abilities](#5-type-abilities)
6. [Signature Abilities (Legendary / Mythical)](#6-signature-abilities-legendary--mythical)
7. [PvP System (Nearby Battle)](#7-pvp-system-nearby-battle)
8. [Status Conditions](#8-status-conditions)
9. [Items](#9-items)
10. [Berries (PvP-only)](#10-berries-pvp-only)
11. [Poké Egg & Hatching](#11-poké-egg--hatching)
12. [Pokédex / Partners / Evolution](#12-pokédex--partners--evolution)
13. [Shop](#13-shop)
14. [Backend / Architecture Appendix](#14-backend--architecture-appendix)
15. [Known Simplifications / Not-Yet-Wired](#15-known-simplifications--not-yet-wired)
16. [Home Route, Gyms & Elite Four](#16-home-route-gyms--elite-four)
17. [Arena, Matchmaking & Battlefields](#17-arena-matchmaking--battlefields)

---

## 1. Overview & Modes

The game is a Pokémon-trivia PWA. The player picks a partner Pokémon, answers multiple-choice trivia questions across several modes, and every mode feeds a shared economy (XP, coins, Training Points, items, Poké Eggs). Questions are served from a **curated Supabase bank** (AI question generation was removed — every mode now serves curated questions `` (`src/routes/api.*.ts`, `src/lib/curated-questions.ts`, `trivia-core.ts`) ``) with a bundled offline fallback bank of 30 questions `` (`src/lib/game-data.ts` `FALLBACK_QUESTIONS`) ``.

| Mode | Where | Length | Core loop |
|------|-------|--------|-----------|
| **Route battle** (wild / trainer) | `battle-screen.tsx`, `routes/battle.tsx`, `lib/route.ts` | 20 questions `` (`src/routes/api.trivia-batch.ts` `TOTAL = 20`) `` | The Home route's stops (§16). Wild wins catch the Pokémon; trainers register it as seen |
| **Gym** (code name `weekly`) | `battle-screen.tsx` (`isWeekly`) | 20 questions | The route's Gym Leader (§16). Boss battle, flat enemy HP 250, flat base damage 10 |
| **Gym Rematch** | `lib/route.ts` `REMATCH`, `nextRoute` | 20 questions | After a region's last badge: every gym at ★ (300 HP, 20 s, hard+expert, ×1.5 + 300 coins), ★★ (375 HP, 15 s, expert, ×2 + a `DAILY_PREMIUM_POOL` item), ★★★ (500 HP, 12 s, expert, fully evolved ace, ×3 + gold badge frame). Stars per leader in `rematchStars`; all ★★★ in a region = its Gym Master trophy (platinum) and `route.mastered` (End Credits, `end-credits.tsx`; the route ends). Old finished saves move to ★ via `upgradeFinishedRoute` |
| **Wild Legendary** | `lib/route.ts` `rollWildLegend`, `battle.tsx` `startBattle` | 20 questions | A route wild battle becomes one of the region's uncaught Legendaries (1% + 0.1% per wild battle without one, max 3%; `legendRadar`) or Mythicals (0.25%), box-art ones included. 250 HP, `medium` questions, raid field and music, gym-win rewards; a win catches it, a loss means it flees |
| **Pokédle** | `pokedle-screen.tsx`, `lib/pokedle.ts` | 6 guesses | A route step. Case File (`caseFile`) adds up what the clues proved; Officer Jenny (`/battle/jenny-overworld.png`) reports its masked Pokédex entry after guess 3, the shadow after guess 5 |
| **Elite Four** | `battle-screen.tsx` (`isElite`), `lib/elite-four.ts` | 20 questions | One member every 5 peak levels. Boss battle, flat enemy HP 200, flat base damage 10 |
| **Daily Quest** | `daily-screen.tsx` | 10 questions | A route step; beat Rotom. Every right answer pays, 10/10 doubles (§3.3) |
| **Who's That Pokémon?** | `routes/whos-that-pokemon.tsx` | one round | A route step, one round per clock hour; +100 XP per correct ID, registered as seen (not caught, 2026-12-03). Server-picked variation (`makeRound`): 1A silhouette, 1B silhouette types, 2 close-up, 3 cry, 4 typing, 5 Pokédex entry, 6 five clues (`whos-that-clues.ts`, data from `scripts/build-pokemon-clues.mjs`; 60 s; wrong names reveal the next clue locally, only the final guess is submitted). Mode 6 appears once the `whos-that` Edge Function is redeployed |
| **Memory Match** | `memory-match-screen.tsx`, `lib/memory-match.ts` | one board | Optional bonus coin beside Who's That. One try per route (`memoryMatchRoute`, spent on the first flip); the route picks the level (`memoryLevelFor`): Easy 6 pairs/60 s, Normal 8/75 s, Hard 10/90 s. Pokémon-only or mixed with trainers at random. A clear pays 40/60/90 XP + 1 per second left (×level), coins 25%; time up pays 10 XP. No Pokédex effect |
| **Mega Raid** | `src/components/mega/*`, `src/lib/mega/*` | 50 questions | Scheduled boss (400 HP), 2 tries; win awards the base Pokémon + egg |
| **Battle now** (Live PvP) | `live-pvp-battle-screen.tsx`, `routes/pvp.live.$matchId.tsx`, `routes/arena.tsx` | 20 questions | Matchmaking near your level; Clembot after 15 s with no match (§17) |
| **Nearby Battle** | same screens | 20 questions | Live battle started by scanning a friend's Battle Code |
| **Friend challenge** (async) | `pvp-battle-screen.tsx`, `routes/pvp.$matchId.tsx` | — | Invite flow on `pvp_matches` |

Enemy opponents in Solo modes are drawn from the full roster **excluding** Legendary/Mythical Pokémon (which come from Poké Eggs, or rarely as a wild Legendary on the route) `` (`src/lib/game-data.ts` `ENEMY_POOL`, `pickRandomEnemy`) ``. Shiny chance for a Solo enemy is `1/256` `` (`SHINY_CHANCE`) ``.

**League ranks** (title shown on profile) `` (`src/lib/game-data.ts` `RANKS`, `rankForLevel`) ``:

| Level range | League index | Rank title |
|-------------|--------------|------------|
| 1–5   | 0 | Little League Champ |
| 6–15  | 1 | Great League Champ |
| 16–25 | 2 | Ultra League Champ |
| 26–50 | 3 | Master League Champ |
| 51+   | 4 | Monarch (World Champion) |

**Difficulty band by level** `` (`difficultyForLevel`) ``: `easy` (L1), `medium` (L2–5), `hard` (L6–15), `expert` (L16–25), `master` (L26+).

---

## 2. Progression: Levels / XP / Ranks

XP is stored as a single cumulative total; level and in-level progress are derived `` (`src/lib/game-data.ts`) ``.

**Per-level XP requirement** `` (`xpForLevel`, `XP_TO_NEXT`) ``: the old linear-plus-quadratic formula was replaced (feedback adc10973) with a **Pokémon-GO trainer-level lookup table divided by 10** `` (`XP_TO_NEXT`) ``. `XP_TO_NEXT[k]` is the XP needed to advance **from** level `k+1`, so `xpForLevel(level) = XP_TO_NEXT[level - 1]`:

```
XP_TO_NEXT = [
   250,  300,  350,  400,  500,  600,  700,  800,  900, 1000,   // L1→2 .. L10→11
  1200, 1400, 1600, 1800, 2100, 2450, 2800, 3150, 3500, 4200,   // L11→12 .. L20→21
  4900, 5600, 6300, 7000, 8300, 9600,10900,12200,13500,15800,   // L21→22 .. L30→31
 18100,20400,22700,25000,29000,33000,37000,41000,45000,52000,   // L31→32 .. L40→41
 59000,66000,73000,80000,90000,100000,110000,120000,130000,     // L41→42 .. L49→50
]

xpForLevel(level) =
  level <= 49            → XP_TO_NEXT[level - 1]
  level  > 49 (past L50) → 130000 + (level - 49) * 10000   // +10,000 per level, endless tail
```

- The 49-entry table covers levels 1→2 through 49→50 (the last entry, 130,000, is the cost of reaching level 50, matching the source table's end). Past that the endless endgame keeps climbing at the table's final gradient, `+10,000 XP` per level.
- Worked values: Level 1 → 2 needs **250** XP; L2 → 3 needs **300**; L10 → 11 needs **1,200**; L49 → 50 needs **130,000**; L50 → 51 needs `130000 + 1*10000 = 140,000`.

**Derived helpers:**
```
totalXpToReachLevel(L) = Σ xpForLevel(k) for k = 1 .. L-1
levelFromTotalXp(totalXp)  — walks levels subtracting each xpForLevel until remainder < need (cap 999)
xpProgressInLevel(totalXp) = { current, need: xpForLevel(level), level }
```

**Rank / league index** are pure functions of level (see table in §1) `` (`rankForLevel`, `leagueIndex`) ``.

---

## 3. Rewards & Economy Calculations

### 3.1 Multipliers

**Level multiplier** — applied to most rewards `` (`src/lib/rewards/index.ts` `levelMultiplier`) ``:
```
levelMultiplier(level) = 1 + 0.05 * (level - 1)   // +5% per level above 1
```

**Streak multiplier** — combo of consecutive correct answers `` (`src/lib/game-data.ts` `streakMultiplier`) ``:

| Streak | Multiplier | Label `` (`streakLabel`) `` |
|--------|-----------|-------|
| 0–2 | 1.0× | — |
| 3–4 | 1.5× | NICE COMBO! |
| 5–6 | 2.0× | GREAT STREAK! |
| 7–9 | 2.5× | ON FIRE! |
| 10+ | 3.0× | UNSTOPPABLE! |

### 3.2 Battle rewards `` (`src/lib/rewards/index.ts` `battleReward`) ``

Let `lvl = levelMultiplier(level)`, `streak = streakMultiplier(maxStreak)`.

| Mode | Win | Loss |
|------|-----|------|
| **Regular** | `xp = round(50·lvl·streak)`, `coins = round(0.25·xp)`, `tp = round(0.1·xp)` | `xp = round(10·lvl·streak)`, coins 0, tp 0 |
| **Gym** (`weekly`) | `xp = round(100·lvl·streak)`, `coins = round(0.3·xp)`, `tp = round(0.2·xp)` | all 0 |
| **Elite** | `xp = 0`, `coins = 2000`, `tp = round(200·lvl·streak)` | all 0 |
| **Live / friend battle** `` (`pvpReward`) `` | `xp = round(25·lvl)` | same (win or lose) |

> Worked example — a Regular win at level 10 with a max streak of 5: `lvl = 1.45`, `streak = 2.0`, `xp = round(50·1.45·2.0) = 145`, `coins = round(0.25·145) = 36`, `tp = round(0.1·145) = 15`.

### 3.3 Daily Quest reward `` (`dailyReward`) ``

```
if correct === 0 → { xp: 0, tp: 0 }       // every right answer pays (owner, 2026-11-29)
perfectMult = (correct === total) ? 2 : 1  // 10/10 doubles XP
streakMult  = 1 + min(0.5, (streakDays − 1) · 0.05)   // consecutive days, counted server-side
xp = round(8 · correct · levelMultiplier(level) · perfectMult · streakMult)
tp = round(0.2 · xp)
```

The run is submitted to the `daily-run` Edge Function, which counts the day streak from `daily_runs` rather than trusting the client.

### 3.4 Who's That Pokémon `` (`WHOS_THAT_XP`) ``
Flat **+100 XP** per correct identification.

### 3.5 Mega Raid rewards `` (`src/lib/mega/schedule.ts`) ``
Boss HP `MEGA_BOSS_HP = 400`, `MEGA_BOSS_DMG = 10` per correct, so `MEGA_WIN_CORRECT = 40` correct answers wins. 50 questions per run `` (`MEGA_QUESTION_COUNT`) ``, up to 2 attempts (`MEGA_MAX_ATTEMPTS`), shiny chance `0.10` (`MEGA_SHINY_CHANCE`). **Leaving a run mid-way now counts as an attempt** — the back-button/leave path records the run as a loss via `submitMegaRun` instead of a free exit, so a player can't bail to preserve an attempt `` (`src/components/mega/MegaRaidScreen.tsx`) ``. Base win reward `` (`MEGA_REWARD`) ``: `{ xp: 2500, coins: 2500, tp: 1000, items: 10 }`, plus a Poké Egg and the base final-evolution Pokédex entry. Leaderboard rank scales the reward `` (`megaRankScale`) ``: rank 1 → 1.0×, rank 2 → 0.5×, rank 3 → 0.3×, else → 0.05×. (Actual per-event reward values come from the `mega_events` row columns `win_xp/win_tp/win_items` and `champ_*`.)

### 3.6 Level-up rewards `` (`src/lib/level-rewards.ts` `rollLevelUpRewards`) ``

Paid out for **each level crossed** (a single battle can cross several). For each level `lvl` from `fromLevel+1` to `toLevel`, with `mult = levelMultiplier(lvl)`:
- `coins += round(25 · mult)`
- **one random non-premium, non-PvP item** (qty 1) — kept scarce.
- **Every 5th level**: also `coins += round(100 · mult)` **plus one random premium item** (from `candy`, `luckyegg`, `focusband`, `assaultvest`, `bignugget`).
- **Every 10th level**: also **+1 Poké Egg**.

### 3.7 Referral reward `` (`src/lib/referral-rewards.ts` `rollReferralReward`) ``
Granted to **both** referrer and new user: `500 coins`, `1 Poké Egg`, and **5 distinct** random non-premium items (qty 1 each).

### 3.8 Training Points (TP) economy `` (`src/lib/game-data.ts` `TP_REWARDS`) ``

| Source | TP |
|--------|----|
| Battle win, per correct answer | 1 (capped at 20/battle) |
| Battle loss | 5 |
| Daily perfect | 30 |
| Daily partial | 15 |
| Elite win | 50 |
| Weekly win | 100 |

TP fuels **evolution** and a **partner damage bonus**. TP damage tiers `` (`TP_DAMAGE_TIERS`, `getTpMultiplier`) ``:

| TP threshold | Damage multiplier |
|--------------|-------------------|
| 0 | 1.00× |
| 100 | 1.05× |
| 300 | 1.10× |
| 700 | 1.15× |
| 1500 | 1.20× |

Evolution TP cost `` (`EVOLUTION_TP_COST`) ``: raised sharply (feedback 582e8210) to follow the mainline games' level-to-evolve requirement at **1 level = 1,000 TP**. Per-species evolve levels aren't in the generated dataset, so each stage uses the typical mainline level for that stage: stage 1 → 2 costs **16,000 TP** (≈ level 16), stage 2 → 3 costs **36,000 TP** (≈ level 36).

---

## 4. Solo Battle Combat Math

Constants: `QUESTIONS_PER_SET = 5`, `TIMER_BASE = 20` (seconds) `` (`src/components/battle-screen.tsx`) ``.

### 4.1 HP pools
- **Player max HP** = 100, or **105** if the partner's ability is `adaptable` `` (`battle-screen.tsx` `playerMaxHp`) ``.
- **Enemy max HP**: Weekly = 250, Elite = 200, otherwise `enemyHpForLevel(level)` `` (`src/lib/game-data.ts`) ``:
```
enemyHpForLevel(level) = 100 + 50 * leagueIndex(level)   // 100/150/200/250/300 across leagues
```

### 4.2 Base damage per correct answer
```
baseDamageForLevel(level) = 10 + 2 * leagueIndex(level)   // 10/12/14/16/18
```
Bosses (Elite/Weekly) use a flat base of **10** instead (their HP budgets are pre-balanced) `` (`battle-screen.tsx` line ~734) ``.

### 4.3 Correct-answer damage pipeline `` (`battle-screen.tsx` `handleAnswer`) ``

In order:
1. `baseDmg = isElite||isWeekly ? 10 : baseDamageForLevel(level)`; `dragon-dance` adds `floor(questionIdx/5)`.
2. `dmg = round(baseDmg · (metronome ? 3.0 : streakMultiplier(newStreak)))`.
3. **TP multiplier**: if `getTpMultiplier(tp) > 1`, `dmg = round(dmg · tpMult)`.
4. **Speed bonus**: `speedRatio = max(0, (totalTime - elapsedSec)/totalTime)`, `speedBonus = round(5 · speedRatio)`; `aerilate` ×1.5, `swift-swim` floors it at 3. Added to `dmg`. (`totalTime = TIMER_BASE + bonusTime`.)
5. **Super-effective**: if the matchup is super-effective, `dmg *= 2` (applied after the multiplier).
6. **X Attack**: `+20` and consumes the item.
7. **Silk Scarf** (auto, first correct): `dmg = round(dmg · (Normal-type partner ? 1.75 : 1.5))`.
8. Ability percentage/flat modifiers (see §5) then flat adds (`even-tempo`, `charge`, `swarm`, `moonblast`, `volt-absorb`, `counter`, `moxie`, `poison-touch` venom).

> Worked example — level 10 (league 1) regular battle, super-effective correct answer on a 3-streak, answered instantly, no items/TP: `baseDmg = 12`, `×1.5` streak → 18, speed bonus ≈ `round(5·~1) = 5` → 23, super-effective `×2` → **46 damage**. Enemy HP at level 10 is `100 + 50 = 150`.

### 4.4 Wrong-answer damage `` (`battle-screen.tsx`) ``
```
wrongDmg = 10   (base)
  immune matchup      → 5
  disadvantaged       → 15
  no-guard ability    → +2
  assault vest (auto) → floor(wrongDmg / 2)
  king's rock (auto)  → 50% chance → 0
```
Then ability reductions apply (see §5: `multiscale`, `filter`, `slush-rush`, `iron-barbs`, `solid-rock`, `static`, `snow-cloak`, `flame-body`, `cute-charm`). Survival items follow: `sturdy` (revive at 1 HP), Revive (25% HP), Focus Band (heal to 50% at ≤10 HP), Torrent / Oran Berry (heal on first drop below 30%).

**Type logic** `` (`src/lib/pokemon-data.ts`) ``:
- `isSuperEffective(attacker, defender)` — any of attacker's types is super-effective (per `TYPE_CHART`, a Gen 6+ simplified attacker→targets chart) against any of defender's types.
- `isPlayerDisadvantaged` — mirror check where the **enemy** is super-effective against the player.
- `isPlayerImmune` — every enemy type is fully blocked by a player-type immunity (`TYPE_IMMUNITIES`, e.g. Normal/Fighting → Ghost 0×, Ground → Flying, Poison → Steel, Ghost → Normal, Psychic → Dark, Dragon → Fairy).

### 4.5 Status effects in Solo
Solo battle only actively inflicts **Confused** and **Poisoned** (the two originally implemented) `` (`game-data.ts` `StatusKind` doc comment) ``:
- Confused triggers at `wrongStreak == 2` (`amnesia` delays to 3; `shield-dust` immune). On a correct answer while confused, **25%** chance the attack misses.
- Poisoned triggers at `wrongStreak == 5` (`amnesia` delays to 6; `toxic` immune). Poison DoT ticks every 2s for `max(1, floor(playerMaxHp · 0.02))` HP; `magic-guard` negates it entirely `` (`battle-screen.tsx` `startPoisonTick`) ``.

---

## 5. Type Abilities

Every type has **exactly three** abilities; a partner rolls one of its **primary** type's three at onboarding (re-rolled when the partner or its primary type changes). Index 0 is the legacy ability that unrolled saves resolve to `` (`src/lib/abilities.ts` `ABILITY_SETS`, `rollAbilityId`, `getAbility`) ``.

| Type | Ability | Effect (verbatim from source) |
|------|---------|-------------------------------|
| Normal | **Adaptable** | Starts with 105 HP instead of 100. |
| Normal | Pickup | Earns 25% more coins from battles. |
| Normal | Even Tempo | +2 damage on neutral type matchups. |
| Fire | **Flame Body** | 15% chance to ignore wrong-answer damage entirely. |
| Fire | Blaze | +20% damage while below 40% HP. |
| Fire | Flash Fire | All correct answers deal +8% damage. |
| Water | **Hydration** | Auto-cures the first Confused status of every battle. |
| Water | Torrent | Heals 10 HP the first time you drop below 30% HP each battle. |
| Water | Swift Swim | Speed bonus is never lower than 3. |
| Electric | **Static** | Wrong-answer damage is halved 20% of the time. |
| Electric | Volt Absorb | Answers within 5 seconds deal +3 damage. |
| Electric | Charge | Every correct answer deals +2 damage. |
| Grass | **Leech Seed** | Heals 2 HP for every correct answer. |
| Grass | Synthesis | Potions and Super Potions heal 50% more. |
| Grass | Overgrow | +12% damage while the enemy is above half HP. |
| Ice | **Snow Cloak** | The first wrong answer of every battle deals 0 damage. |
| Ice | Ice Body | Heals 6 HP every 4th correct answer. |
| Ice | Slush Rush | Wrong-answer damage is reduced by 5 when type-disadvantaged. |
| Fighting | **Guts** | Correct answers deal +15% damage when below 50% HP. |
| Fighting | No Guard | +18% damage on every correct answer, but wrong answers hit 2 harder. |
| Fighting | Counter | The correct answer right after a wrong one deals +4 damage. |
| Poison | **Toxic** | Immune to Poisoned, and Confused cures after 1 correct answer. |
| Poison | Corrosion | Wrong answers still deal 2 damage to the enemy. |
| Poison | Poison Touch | Correct answers poison the enemy for 2 extra damage on the next question. |
| Ground | **Sand Veil** | +2 seconds added to every question timer. |
| Ground | Sand Force | The first two wrong answers each battle don't reset your streak. |
| Ground | Bulldoze | +25% damage when type-disadvantaged. |
| Flying | **Tailwind** | +20% damage on the first 3 questions of every battle. |
| Flying | Aerilate | Speed bonuses are 50% bigger. |
| Flying | Acrobatics | +30% damage while at full HP. |
| Psychic | **Foresight** | Reveals one wrong option for free on every 5th question. |
| Psychic | Magic Guard | Statuses deal no HP damage. |
| Psychic | Amnesia | Confused and Poisoned need one extra wrong answer to trigger. |
| Bug | **Compound Eyes** | Auto-reveals a wrong option on the first and last question of every set. |
| Bug | Shield Dust | Immune to the Confused status. |
| Bug | Swarm | +3 damage while on a 3-streak or higher. |
| Rock | **Sturdy** | Survives the first otherwise-fatal hit at 1 HP. Once per battle. |
| Rock | Solid Rock | No single hit can deal more than 12 damage. |
| Rock | Stealth Rock | The enemy takes 3 damage at the start of every 5-question round. |
| Ghost | **Cursed Body** | Wrong answers heal back fully if the next question is answered correctly within 5 seconds. |
| Ghost | Shadow Tag | The enemy loses 2 HP whenever you take damage. |
| Ghost | Hex | +30% damage while you are Confused or Poisoned. |
| Dragon | **Multiscale** | Wrong-answer damage is halved while at full HP. |
| Dragon | Berserk | +12% damage after your first wrong answer of the battle. |
| Dragon | Dragon Dance | Base damage grows by +1 with every 5-question round. |
| Dark | **Intimidate** | The enemy starts at 90% HP instead of 100%. |
| Dark | Moxie | +1 permanent damage each time you reach a 3-streak (stacks all battle). |
| Dark | Dark Aura | +10% damage in Elite Four and Weekly League battles. |
| Steel | **Filter** | Reduces super-effective wrong-answer damage by 25%. |
| Steel | Iron Barbs | All wrong-answer damage is reduced by 3. |
| Steel | Metalworks | Shop items cost 10% less. |
| Fairy | **Cute Charm** | 15% chance to ignore wrong-answer damage entirely. |
| Fairy | Pixie Dust | Heals 5 HP every time you reach a 3-streak. |
| Fairy | Moonblast | +4 damage while on a 3-streak or higher. |

(Bold = index-0 legacy ability for that type.) These descriptions match the implemented logic in `battle-screen.tsx` (spot-checked: `bulldoze` = ×1.25 when disadvantaged, `moxie` +1/3-streak accumulation, `stealth-rock` 3 dmg every 5 questions, `sturdy` revive-at-1, `iron-barbs` −3 wrong dmg).

### 5.1 Type abilities in Nearby Battle (PvP) `` (`src/lib/pvp-type-abilities.ts`) ``

The table above describes each ability's **Solo** effect. As of the "Nearby Battle: working items, type abilities" pass, **every partner also runs its type ability in Nearby Battle** — non-legendary partners run only their type ability; a Legendary/Mythical runs its type ability **in addition to** its signature (see §6). `pvp-type-abilities.ts` re-implements every ability's effect for the HP-endurance PvP model, since PvP has no type-matchup damage, no super-effective hits, no economy, and a shared wall-clock timer.

- **Trust model** mirrors the signature system: pure damage / self-damage number tweaks are computed **client-side** and folded into the per-answer `dmg`/`selfDmg` that `submit_pvp_live_answer` already clamps to `[0, 60]`; anything that mutates the authoritative row (HP heals, stat stages, statuses, cures) routes through the server catalog `pvp_type_ability_effects` via `apply_pvp_type_ability_effect` — the client only names **which** ability + phase and the **timing**, the server owns every magnitude.
- **Wiring shapes** `` (`TypeAbilityPvp`) ``: `damage` (correct-answer bonus — flat + pct), `selfDmg` (wrong-answer chip reduction/zero), `battleStart` (one-time standing catalog effect), `postAnswerFires` (server heal/stat/status/cure after an answer), `keepsStreakOnWrong` (Sand Force), `revealsWrongAt` (Foresight / Compound Eyes UI aid), `clampsLethalSelfDmg` (Sturdy 1-HP survive), and `inert` (announced "in play" but no mechanical PvP effect).
- **Reinterpretations** (called out inline in source): abilities with no faithful HP-endurance analog are mapped to the closest conservative combat effect. E.g. `adaptable`/`swift-swim`/`sand-veil`/`aerilate` become a standing **+1 stat stage** at battle start (Defense or Speed); `intimidate` → opponent **−1 Attack**; `even-tempo` → flat +2 damage; `slush-rush`/`filter`/`iron-barbs` → flat/percent wrong-answer reduction; `bulldoze` → +25% while below half HP (underdog proxy). Abilities with no PvP hook are `inert`: `pickup`, `synthesis`, `magic-guard` (statuses never tick HP in PvP), `amnesia`, `solid-rock` (caps incoming damage, dealt by the *opponent's* client — unenforceable), `metalworks`, `dark-aura`.

---

## 6. Signature Abilities (Legendary / Mythical)

Only **Legendary/Mythical partners** get a signature ability (non-legendary partners get nothing) `` (`src/lib/signature-abilities.ts` `signatureAbilityFor`, gated by `isLegendaryOrMythical`) ``. **Scope is PvP (Nearby Battle) only** — the v2 doc's "Solo Effect" column is intentionally ignored.

> **Legendary partners now run DUAL abilities in Nearby Battle** (commit 8a0cab9). The signature and type-ability systems used to be mutually exclusive (two `signature ? null : resolveType(...)` gates in `live-pvp-battle-screen.tsx` and `pvp.live.$matchId.tsx`); those gates were removed. A Legendary/Mythical partner now fires **BOTH** its signature ability AND its primary-type ability (§5.1): `typeAbilityId` resolves unconditionally, the signature codepaths gate independently on the partner's `ability`, and both fold into the same per-answer `dmg`/`selfDmg`. Each combat panel's tappable info popover surfaces both ability chips for a legendary; a non-legendary surfaces only its type ability. The data layer confirms both sources resolve non-null simultaneously for the same partner `` (`src/lib/dual-ability.test.ts`) ``. The roster is **111 ids** `` (`src/lib/legendary-data.ts` `ALL_LEGENDARY_MYTHICAL_IDS`) `` and the catalog has one entry per id (Calyrex ships as two: dex 898 Ice Rider + synthetic id 10194 Shadow Rider).

### 6.1 The engine

Every one of the 111 rows is **engine-owned**: its behaviour comes from the row's `engine` spec in `src/lib/signature-abilities.ts`, and the legacy `{ trigger, effect, wiring }` evaluators return nothing for engine rows (`isEngineOwned`). An engine spec combines:

- **trigger**: a 3- or 5-answer streak, a status condition or HP below a threshold, start of battle, given question numbers, the opponent's signature firing, the opponent using an item, or the opponent having a multiple of your HP.
- **effects**: stat stages (one-shot, per-correct ramp, per-question decay), statuses with a chance and a duration, damage multipliers (always, by opponent type, by opponent species, by HP tier), ignore-Defense, phase windows by question number, shields, life steal, revive, damage over time, instant knock-out, removing a share of current HP, cutting the opponent's answer timer, removing wrong options, delayed strikes, and disabling the opponent's signature.
- **disable**: what switches it off (N wrong answers, N questions, once per battle, using a healing item, facing a given species).

Stages and multipliers revert as the row's `disable` says. Multipliers apply only on an answer where the row's own trigger holds; question-indexed phase damage follows the question number. The server owns every magnitude, chance roll and status (`pvp_sig_engine_tick`, the `engine_status` and `m4_fx` phases); the client mirrors the same spec for the in-battle cues.

### 6.2 What each ability does

- **In battle:** `describeEngineSpec` (`src/lib/signature-engine-describe.ts`) renders the text of the tappable ability popover straight from the spec, so the text cannot drift from the rules. `scripts/gen-ability-list.ts` prints the same text for all 111 rows.
- **In the Pokédex:** the owner's own wording per row lives in `src/lib/signature-dex-text.ts` (shown on a caught Legendary's entry). Rows where the owner's wording and the rules disagreed are marked `// differs` and reworded to the rules until decided.

### 6.3 Mew's Transform

Mew copies the opponent's signature at the start of battle, once per battle (`resolveMewTransform`); the server resolves the host's dex through Transform when applying shields.

---
## 7. PvP System (Nearby Battle)

The live PvP mode is an **HP-endurance duel** over a shared, wall-clock-synced question set `` (`src/components/live-pvp-battle-screen.tsx`) ``.

### 7.1 Core constants `` (`src/lib/pvp-combat.ts`) ``
- `PVP_MAX_HP = 120`, `PVP_QUESTIONS = 20`, `PVP_BASE_DAMAGE = 6`.
- `PVP_BASE_TIMER_MS = 20_000` (20s shared slot).
- Stat stages clamped `PVP_STAGE_MIN = -3` .. `PVP_STAGE_MAX = 3`.
- `PVP_STAGE_STEP = 0.1` → Attack/Defense multiplier ranges 0.70×..1.30×. `statStageMultiplier(stage) = 1 + 0.1·clamp(stage)`.
- `PVP_SPEED_PER_STAGE = 0.1` → each Speed stage lengthens/shortens the holder's **own** per-question timer by 10% (20s → 14s..26s). `timerMsForSpeedStage(stage)`.
- Crit: `PVP_BASE_CRIT = 0.05`, `PVP_CRIT_PER_STAGE = 0.05`, first-half bonus `+0.10`, `PVP_CRIT_MULT = 1.5`, `PVP_CRIT_MAX = 0.5`. `critRate(critStage, firstHalf) = clamp(0.05 + 0.05·stage + (firstHalf?0.1:0), 0, 0.5)`.
- Burn output cut `PVP_BURN_OUTPUT_MULT = 0.85` (−15%).

### 7.2 Damage formula `` (`computePvpDamage`) ``
```
speedFactor = 1 + 0.5 · clamp(speedRatio, 0, 1)     // up to 1.5× for instant answers
didCrit     = rng() < critRate(critStage, firstHalf)
dmg = round(
        baseDamage(=6)
      · streakMultiplier(streak)              // shared 1.0–3.0 curve (§3.1)
      · speedFactor
      · statStageMultiplier(attackStage)      // 0.7–1.3
      · (didCrit ? 1.5 : 1)
      · (burned ? 0.85 : 1)
      · (1 / statStageMultiplier(defenseStage))
      )
dmg = max(1, dmg)
```
Bounded: fully-buffed attacker vs fully-defended opponent swings ~0.70/1.30 … 1.30/0.70 — never a blowout.

### 7.3 Match resolution `` (`live-pvp-battle-screen.tsx` header, `routes/pvp.live.$matchId.tsx`) ``
- Both players answer the **same shared question set**; questions advance when both have answered (the 20s slot is the ceiling). Speed stages shift only *your* personal countdown, never past the shared slot boundary.
- **Sudden-KO** (a player hits 0 HP) ends the match early.
- Otherwise, after 20 questions the server resolves via **HP → accuracy → average time** tiebreak (highest HP wins; tie broken by accuracy, then avg answer time).
- Correct answers deal HP damage to the live opponent; wrong answers cost flat self damage.
- **Forfeit** `` (`forfeit_live_pvp_match`, `pvp-live.ts` `forfeitLivePvpMatch(matchId, concede)`) `` has two directions (commit da833dc reversed the manual button's meaning): the **Forfeit button** and the **back-button guard** call it with `concede = true`, so the caller **gives up and the opponent is recorded as the winner** — the quitter earns no rewards. The **presence watchdog** calls it with `concede = false`, **claiming** the win for the caller when the opponent has been gone for `FORFEIT_GRACE_MS = 30s`. (Guests-against-their-own-bot are exempted from the presence auto-claim so a human doesn't instantly win against their bot.)
- **Back-button forfeit guard** `` (`src/lib/use-forfeit-guard.ts`, `useForfeitGuard`) ``: while a battle is live, a hardware/browser back press pops a "Forfeit this battle?" confirm instead of silently leaving; confirming runs the concede path (commit b870672).
- **Defeat review** (commit 8a0cab9): on a Nearby/Training loss screen the player can **review the questions they missed** — each miss is retained (`onMissed` → `MissedAnswer { question, correctAnswer, explanation }`, with `correctAnswer` taken after the per-client option shuffle) `` (`live-pvp-battle-screen.tsx`, `trivia-core.ts`) ``.
- **Intro & toasts** (commits c0dca67, 11ddb3a): the Pokéball-throw SFX and battle-start buff toasts fire **only after the shared 3-2-1 countdown ends** (never mid-countdown), and local-side effect toasts announce your own ability/berry activations. See the presentation note below §7.6.

### 7.4 Items & berries in Nearby Battle
- **3 items total per battle** (`MAX_ITEMS_PER_BATTLE = 3`, shared with Solo) `` (`src/lib/store/slices/itemsSlice.ts`) ``, plus a **per-item-type cap of 1 use** per battle `` (`live-pvp-battle-screen.tsx` `usedItemIdsRef`) ``.
- **Working item set** (commit 91ed56b wired items into the live loop). The Nearby-Battle bag now carries three groups of usable items `` (`live-pvp-battle-screen.tsx`) ``:
  - **Server-effect healing** `` (`SERVER_EFFECT_ITEMS = ["potion", "superpotion", "maxpotion"]`) `` — the potion tier heals through the `pvp_item_effects` server catalog (authoritative HP).
  - **Client-only UI aids** `` (`CLIENT_ONLY_ITEMS = ["scope", "xaccuracy"]`) `` — Scope Lens (remove one wrong option) and X Accuracy (reveal the answer), applied client-side exactly like Solo.
  - **Berries** — all 14 (§10), applied through the server berry catalog.
  - Everything else (X Attack, Zoom Lens, the auto/premium items, etc.) is **deliberately out of the Nearby-Battle bag** in this pass — the allowed set is narrower than Solo.
- **Berries** (§10) are Nearby-Battle-only. **2 berries** are granted per battle **won** `` (`BERRIES_PER_NEARBY_BATTLE = 2`, `rollBerryDrops`) ``, rolled with replacement from the common drop pool (excludes the two premium berries). A one-time **Lum Berry** starter is granted on first entry `` (`STARTER_PVP_BERRY`, `routes/pvp.live.$matchId.tsx`) ``.

### 7.5 Weather mascots `` (`src/lib/pvp-weather.ts`) ``
- **Kyogre (382)** — rain: +1 Atk / +1 Speed standing.
- **Groudon (383)** — sun: +1 Atk + opponent −1 Speed.
- **Rayquaza (384)** — Air Lock: no standing weather of its own; **negates both** Kyogre's and Groudon's weather stat effects for the whole match (on either side).
- Opposing weather (one rain + one sun): "latest establisher wins"; a turn-1 tie breaks to the **host**. Mirror matchups resolve independently.

### 7.6 Bots `` (`src/lib/pvp-bot.ts`) ``
The Training Bot is **Clembot** (`src/lib/training-bot.ts` `TRAINING_BOT_NAME`). Players meet it when Battle now finds no human in 15 seconds (§17). The human is always host and drives the bot (guest) locally; the bot's skill profile is rolled once per match and its moves submitted through the bot RPCs. `pvp-bot.ts` is a pure, deterministic-given-`rng` brain (no server intelligence).

- **Difficulty tiers** `` (`BotTier`, `rollBotTier`, `TIER_ROLL`) `` — each match rolls one of three tiers, roughly bell-shaped so most matches are Trainer: **Rookie** `rng < 0.30`, **Trainer** `< 0.75`, **Ace** otherwise. Each tier owns a non-overlapping band `` (`TIER_BANDS`) ``:

  | Tier | Accuracy | Answer mean (ms) | Jitter (ms) | Aggression |
  |------|:--------:|:----------------:|:-----------:|:----------:|
  | Rookie  | 0.45–0.60 | 8,500–12,000 | 2,000–4,000 | 0.15–0.35 |
  | Trainer | 0.62–0.80 | 5,500–8,500  | 1,500–3,000 | 0.35–0.60 |
  | Ace     | 0.82–0.95 | 3,000–5,500  | 800–2,000   | 0.60–0.90 |

- **Answer timing** `` (`botAnswerTimeMs`) `` — `mean ± jitter`, clamped to `[800ms, PVP_BASE_TIMER_MS − 1000ms]` so the bot always lands inside the shared slot.
- **Ability/item use** `` (`botShouldFireAbility`, `botShouldUseItem`) `` — the bot fires its signature only after answering correctly (mirrors human `post_answer`) and having a fireable ability, rolled against `aggression`; it uses a healing item only when hurt (`hpPct ≤ 0.45`), likelier the more hurt and more aggressive it is, gated by the shared 3-item cap.
- **Confused / no-answer scoring** `` (`botConfusionMiss`; commit 6df001a) `` — while confused, an otherwise-correct answer has a **25%** miss chance (`CONFUSION_MISS_CHANCE`, matching the human roll), and a miss consumes one confused tick; a wrong answer never misses/decrements.
- **Re-seed & partner** — the bot's Legendary/Mythical partner is drawn from the exact egg-hatch roster `` (`rollBotPartner`, `ALL_LEGENDARY_MYTHICAL_IDS`) ``; the server rolls its own copy in `start_bot_pvp_match` and this client mirror shares the same source of truth (commit 1b0fd97 added the re-seed/protect logic so the bot's state stays consistent).

### 7.7 Presentation (battle-fx / toasts) `` (commits 6e4e875, 11ddb3a, fcab6b7, 36febed) ``
Cosmetic, but the doc references toasts: ability activations now show **grouped toasts** with an **info popover** carrying the ability's effect **and** its trigger ("when triggered") text, staggered one-by-one, gated on the countdown, with haptics. A **single global Toaster** is mounted (previously per-route, so toasts dropped on some routes — the Shop's local `<Toaster>` was removed). Cosmog's **Splash** looks like it does nothing for 3 questions (no damage), then removes half the opponent's current HP on question 4.

---

## 8. Status Conditions

`StatusKind` and `STATUS_META` `` (`src/lib/game-data.ts`) ``:

| Kind | Emoji | Label | Major? | Default cures | Effect |
|------|:-----:|-------|:------:|:-------------:|--------|
| confused | 🌀 | Confused | no | 2 (1 with `toxic`) | Volatile; low magnitude. Solo: 25% chance a correct answer misses. |
| poisoned | ☠️ | Poisoned | yes | 3 | Major DoT. Solo tick: `max(1, floor(maxHp·0.02))` every 2s. |
| badly-poisoned | ☠️☠️ | Badly Poisoned | yes | 5 | Ramping Toxic tier; only fully removed by a cure item. |
| burn | 🔥 | Burn | yes | 3 | −15% correct-answer output + (PvP) −1 Attack stage. |
| paralysis | ⚡ | Paralysis | yes | 3 | Shorter timer + chance to short an input. |
| sleep | 😴 | Asleep | yes | 2 | Buttons locked for first ~40% of timer; 1–2 questions, self-clears. |
| freeze | ❄️ | Frozen | yes | 2 | Skip current question; ~30% thaw/question, guaranteed after 2. |

- **Hard-lockout majors** (mutually exclusive with each other): `sleep`, `freeze`, `paralysis` `` (`HARD_LOCKOUT_STATUSES`) ``.
- Solo battle only actively tracks **Confused** and **Poisoned** (the rest were added for the PvP HP-endurance rework and are available to both modes via the shared `battleStatuses` store field). Status animations ship in `game-ui.tsx` (`StatusEffectOverlay`).

---

## 9. Items

`MAX_ITEMS_PER_BATTLE = 3` (manual + auto combined) `` (`src/lib/store/slices/itemsSlice.ts`) ``. Categories `` (`src/lib/item-categories.ts` `CATEGORY_OF`, `CATEGORIES`) ``: HEALING / BATTLE / UTILITY / PREMIUM (BERRY is a hidden 5th, never a Solo tab). Note the **shop-tab category (`CATEGORY_OF`) is independent of the premium flag**: King's Rock and Leftovers file under **Healing** and Metronome under **Battle**, even though all three are premium (the Category and Premium columns below reflect this). Default starting inventory: 2 Potion, 1 X Attack, 1 Escape Rope, 1 Scope Lens, 1 X Accuracy.

| Item | Emoji | Cost | Category | Premium | Effect (from `ITEMS` desc + `itemsSlice` logic) |
|------|:-----:|-----:|----------|:-------:|-------------------------------------------------|
| Potion | 🧪 | 100 | HEALING | | Heals 30 HP. Once/battle. (`synthesis` ability heals +50%.) |
| Super Potion | 🧪 | 300 | HEALING | | Heals 60 HP. Once/battle. |
| Max Potion | 🍶 | 1000 | HEALING | | Fully restores HP. Once/battle. |
| X Attack | ⚔️ | 100 | BATTLE | | +20 damage on next correct answer. Once/battle. |
| Scope Lens | 🔭 | 100 | BATTLE | | Removes one wrong answer. Once/battle. |
| X Accuracy | 🎯 | 500 | BATTLE | | Reveals the correct answer. Once/battle. |
| Zoom Lens | 🔍 | 200 | BATTLE | | Narrows one question to two choices. Once/battle. |
| Quick Claw | ⏱️ | 1000 | BATTLE | | **Auto**: when timer drops below 5s, reset it to 20s. Once/battle. |
| Assault Vest | 🦺 | 2000 | BATTLE | ✓ | **Auto**: halves damage in super-effective-against-you battles. Once/week. |
| Silk Scarf | 🧣 | 250 | BATTLE | | **Auto**: first correct answer +50% dmg (+75% for Normal-type partner). Once/battle. |
| Escape Rope | 🪢 | 500 | UTILITY | | End the battle, no XP lost. Once/battle. (Blocked in Weekly/Elite.) |
| Amulet Coin | 🪙 | 300 | UTILITY | | 2× coins this battle. Once/battle. |
| Repel | 🧴 | 400 | UTILITY | | Skip one question, no HP/streak penalty. Once/battle. |
| Exp. Share | 📿 | 400 | UTILITY | | +25% XP this battle. Once/battle. |
| Lucky Punch | 🥊 | 200 | UTILITY | | Double-or-nothing: 50% double XP+coins, 50% lose them. Once/battle. |
| Star Piece | ⭐ | 350 | UTILITY | | +50% coins and XP this battle, **if you win**. Once/battle. |
| Choice Specs | 🥽 | 800 | UTILITY | | 2× coins/XP/TP — but must be the **only** item used this battle. Once/battle. |
| Revive | ✨ | 1000 | HEALING | | **Auto**: survive a knockout at 25% HP. Once/battle. |
| Oran Berry | 🫐 | 600 | HEALING | | **Auto**: heals 15 HP when HP first drops below 30%. Once/battle. |
| Focus Band | 🎽 | 2000 | HEALING | ✓ | **Auto**: at ≤10 HP, restore to 50%. Once/week. |
| Rare Candy | 🍬 | 2000 | PREMIUM | ✓ | +50 TP to partner instantly. Usable anytime. |
| Lucky Egg | 🥚 | 2000 | PREMIUM | ✓ | 2× XP for 24 hours. Once/week. |
| King's Rock | 👑 | 2000 | HEALING | ✓ | **Auto**: 50% chance to negate wrong-answer HP loss, whole battle. Once/week. |
| Leftovers | 🍞 | 2000 | HEALING | ✓ | **Auto**: heals 5 HP after every correct answer, whole battle. Once/week. |
| Metronome | 🔁 | 2500 | BATTLE | ✓ | **Auto**: streak multiplier locked at max (3.0×), whole battle. Once/week. |
| Big Nugget | 🪙 | 1500 | PREMIUM | ✓ | Requires fully-evolved partner. TP earned → coins (1:1) for 3 days. Usable anytime. |

**Mechanics from `itemsSlice.ts`:**
- **Auto-only items** (can't be used manually): focusband, quickclaw, assaultvest, revive, oranberry, silkscarf, kingsrock, leftovers, metronome.
- **Once-per-battle manual items**: potion, superpotion, maxpotion, xattack, scope, xaccuracy, escape, zoomlens, repel, amuletcoin, expcharm, luckypunch, starpiece, choicespecs.
- **Weekly-cooldown items** (Monday 00:00 UTC reset): luckyegg, focusband, assaultvest, kingsrock, leftovers, metronome.
- **Choice Specs exclusivity**: once active it must be the only item; can't be activated if anything (auto or manual) already fired; blocks all other items afterward.
- **Big Nugget** requires a fully-evolved partner (`canEvolve(partner)` must be false); `BIG_NUGGET_DURATION_DAYS = 3`.
- Rare Candy grants +50 TP to the current partner on use.

Multiplier interplay (traced in `battle-screen.tsx` finish/reward path): amuletcoin (2× coins), expcharm (+25% XP), starpiece (+50% coins & XP on win), luckypunch (2× or 0), choicespecs (2× all), luckyegg (2× XP 24h), pickup ability (+25% coins), bignugget (TP→coins conversion).

---

## 10. Berries (PvP-only)

14 berries, all `isBerry: true` + `pvpOnly: true`, cost 0 (drop-only), never in the Solo shop/bag `` (`src/lib/game-data.ts` `ITEMS`) ``. Structured `berry: { target, effect }` so the Nearby-Battle loop applies them. Two premium berries (Lum, Starf) are excluded from the common drop pool `` (`NEARBY_BERRY_DROP_POOL`) ``.

| Berry | Emoji | Target | Effect | Kind |
|-------|:-----:|--------|--------|------|
| Cheri Berry | 🍒 | self | cure Paralysis | self-cure |
| Chesto Berry | 🫐 | self | cure Sleep | self-cure |
| Pecha Berry | 🍑 | self | cure Poison / Badly Poisoned | self-cure |
| Rawst Berry | 🍃 | self | cure Burn (removes −15% and −1 Atk) | self-cure |
| Persim Berry | 🫐 | self | cure Confusion | self-cure |
| **Lum Berry** (premium) | 🟢 | self | cure **any** status + 1q status immunity | self-cure |
| Liechi Berry | 🔴 | self | +1 Attack stage, 3q | self-buff |
| Ganlon Berry | 🔵 | self | +1 Defense stage, 3q | self-buff |
| **Starf Berry** (premium) | ⭐ | self | +2 to a **random** stat (Atk/Def/Spd/Crit), 3q | self-buff |
| Salac Berry | 🟡 | opponent | −1 Speed stage, 3q | opponent-facing |
| Tanga Berry | 🟠 | opponent | −1 Attack stage, 3q | opponent-facing |
| Kasib Berry | 🟣 | opponent | −1 Defense stage, 3q | opponent-facing |
| Colbur Berry | ⚫ | opponent | −2 Speed stage, 3q | opponent-facing |
| Chople Berry | 🌶️ | opponent | inflict Confusion, 2q | opponent-facing |

Notes: Salac and Colbur were reworked from timer-based effects to Speed-stage debuffs (no timer-based berries now that Speed is a real stat). Magnitudes above are from the **client** catalog; the server berry catalog lives in `pvp_item_effects` (17 rows).

---

## 11. Poké Egg & Hatching

Legendary/Mythical Pokémon are **egg-exclusive** — never battle opponents (except the Mega Raid capture exception, which awards a base Pokémon) `` (`src/lib/legendary-data.ts`, `game-data.ts`) ``.

- **Hatch requirement**: `EGG_HATCH_REQUIRED = 20` progress points `` (`game-data.ts`) ``.
- **Progress model**: at most **one** qualifying mode-completion per calendar day adds progress (a mode can't be farmed) `` (`store.ts` `pushBattleLog`) ``. Qualifying modes `` (`EggProgressMode`) ``: battle, weekly, daily, elite, mega, pvp, nearby, whosthat.
- **Progress per completion is streak-boosted** `` (`streakProgressBonus`, `currentPlayStreakDays`) ``: 1 (base) / 2 (≥3 days) / 3 (≥7) / 4 (≥14) / 5 (≥30 consecutive days played).
- **Egg sources**: every 10th level-up (§3.6), referral reward (§3.7), Mega Raid win.
- **Hatching** `` (`src/components/mega/EggHatch.tsx`) ``: picks a **uniformly random** id from `ALL_LEGENDARY_MYTHICAL_IDS` (all 111), shiny at `1/256` (`SHINY_CHANCE`), adds it to the Pokédex, and grants **1 Rare Candy** as a bonus.

---

## 12. Pokédex / Partners / Evolution

- **Dataset**: `ALL_POKEMON` = generated one-entry-per-National-Dex roster (Gens 1–9) + synthetic forme entries (currently only Shadow Rider Calyrex, id `10194`) `` (`src/lib/pokemon-data.ts`) ``.
- **Starting partners**: strict stage-1 Pokémon (`evolvesFromId === null`), pre-filtered as `STARTING_PARTNERS`. A chosen partner counts as captured (added to Pokédex) `` (`store.ts`) ``.
- **Guest onboarding** `` (`store.ts` `startGuestSession`) ``: a brand-new guest is auto-assigned a **non-legendary, base-stage starter that can still evolve** (`isStartingPartner(p) && canEvolve(p)`, excluding Legendary/Mythical; falls back to any non-legendary if that strict pool is ever empty) plus a **random kid-friendly trainer name** (adjective + trainer-noun + 2 digits, e.g. `SwiftChamp42`) `` (`trainer-name.ts` `randomGuestName`) `` — not a Pokémon name. Legendaries stay Poké-Egg exclusive, and a base-stage starter lets the guest experience levelling and evolving.
- **Partner re-pick** is limited to captured Pokémon (`partner-picker.tsx`).
- **Seen and caught** `` (`src/lib/pokedex.ts`) ``: an entry is *seen* (met, not caught) or *caught*; unregistered species show as silhouettes. Wild route wins, Who's That and eggs catch; trainer battles register *seen*. Every battle meeting with a seen-only Pokémon adds to `seenCount`, and the **4th meeting catches it** (`SEEN_TO_CATCH = 4`). Entries also carry `firstSeenAt`, `shinyUnlocked`, `defeatCount`. Always read status through `isCaught` / `dexStatus` (older saves have no `caught` key and count as caught).
- **Entry screen** (`dex-detail.tsx`): snow-globe sprite with type particles, height / weight / region, your history, the Pokédex text, abilities, Play cry, the signature ability for Legendaries (§6.2) and the evolution line.
- **Evolution** `` (`canEvolve`, `getEvolutionTargets`) ``: a partner can evolve if it has `evolvesToIds`; TP costs are **16,000** (stage 1→2) and **36,000** (stage 2→3) `` (`EVOLUTION_TP_COST`) `` — see §3.8 for the 1-level-=-1,000-TP derivation. Evolving carries over the Pokédex metadata.
- **Type chart**: attacker→super-effective-targets (`TYPE_CHART`) and attacker→immune-defenders (`TYPE_IMMUNITIES`), Gen 6+ simplified.

---

## 13. Shop

`src/routes/shop.tsx`:
- **Metalworks** ability (Steel partner) makes regular prices **10% off**: `priceOf(cost) = metalworks ? max(1, round(cost·0.9)) : cost`.
- **Featured daily deal**: one rotating discounted item (berries never featured), discount picked by `day % steps.length`; discounted cost `max(1, round(cost·(100-pct)/100))`. **Limited to one purchase per day** — gated by `featuredDealLastPurchase` (today's ISO date) `` (`markFeaturedDealPurchased`, `itemsSlice.ts`) ``. **Once bought, the big deal card collapses** to a slim "Daily deal claimed — a new deal lands tomorrow" note so a spent deal doesn't push the catalog down (feedback 994a9f8).
- Category tabs: Healing / Battle / Utility / Premium `` (`CATEGORIES`) `` — a 4-tab grid (BERRY is deliberately omitted so berries never appear in the Solo shop/bag).
- **Answer-option shuffling**: every mode shuffles a question's answer options client-side at display time so repeat questions can't be answered from memorized positions `` (`trivia-core.ts` `shuffleTriviaOptions` / `shuffleAllTriviaOptions`) `` — safe for PvP/Mega, which submit correctness/scores rather than the raw option index.
- **Hydration guard**: the shop's onboarding redirect now waits for the persisted store to rehydrate before firing `` (`shop.tsx` `useStoreHydrated`) `` so deep-linked users aren't bounced (see §14).
- **Bag** shows owned items grouped by category, plus a **read-only "Berries · Nearby Battle"** section (berries can't be used from the Solo bag).

---

## 14. Backend / Architecture Appendix

Supabase project `dvdorceiasaipdvyfhil` (read-only enumeration). High-level map — see `docs/ARCHITECTURE.md` for detail.

**Public tables** (`list_tables`):

| Table | Purpose |
|-------|---------|
| `curated_questions` (4000 rows) | Curated trivia bank |
| `daily_questions` | Daily-quest rotation |
| `profiles` | Player profiles |
| `friends`, `friend_requests` | Social graph |
| `mega_events`, `mega_event_questions`, `mega_runs` | Mega Raid events / question sets / runs |
| `feedback` | In-app feedback (→ GitHub issue pipeline) |
| `push_subscriptions` | Web-push subscriptions |
| `referrals` | Referral tracking |
| `pvp_matches` | Async/legacy PvP matches |
| `pvp_live_matches` | Live Nearby-Battle match rows (HP, stages, `*_sig_state`, partner ids) |
| `pvp_item_effects` (17 rows) | Server berry/item effect catalog |
| `pvp_live_effects` | Applied live-effect log (opponent-relay source) |
| `pvp_signature_effects` (83 rows) | Server signature-ability effect catalog |
| `pvp_type_ability_effects` | Server catalog for the PvP type-ability subsystem (§5.1) — heal/stat/status/cure magnitudes |

**Key RPCs / server logic** (from `list_migrations`):
- **PvP live**: `submit_pvp_live_answer` (authoritative answer + HP, clamped to `[0,60]`, + Ho-Oh Rainbow Rebirth revive), `apply_pvp_signature_effect` (phases: manual / post_answer / sig_state; server-clamped magnitudes + rate-limit + ownership), `apply_pvp_type_ability_effect` (server catalog for the type-ability subsystem, §5.1), `forfeit_live_pvp_match(_match_id, _concede)` (concede vs claim, §7.3), `_pvp_bump_stage`, suppress-ability (`suppress_ability`), weather columns, swap/cleanse kinds.
- **Bots**: `start_bot_pvp_match` + bot-move RPCs (`pvp_bot_match_rpcs`); the bot brain is client-side and pure (`pvp-bot.ts`, §7.6).
- **Questions**: `pick_battle_curated`, `get_curated_questions` (no-repeat rotation).
- **Social / referrals / push**: friend-request RPCs (`send_friend_request_by_id`), push cron jobs, referral tables.
- **Feedback → GitHub issue**: `feedback_to_issue_trigger` migration (server-side; the webhook secret is **not** included in this doc).

Client data access goes through `supabase` client; the signature/berry/type-ability trust model is "client names *which* effect/partner fired, server owns the magnitude and clamps."

**Client-side notes:**
- **Store hydration** `` (`src/lib/store-hydration.ts` `useStoreHydrated`) `` (new): returns `true` once the Zustand `persist` store has rehydrated from `localStorage`. Onboarding guards that redirect on persisted state (e.g. `hasOnboarded`) must wait for it, or they fire against default values mid-hydration and bounce deep-linked users away (fix bb60808).
- **Trivia questions**: AI question generation has been **removed** — every mode serves **curated** questions `` (`src/routes/api.*.ts`, `src/lib/curated-questions.ts`) `` with the bundled 30-question `FALLBACK_QUESTIONS` as the offline last resort; `trivia-core.ts` is now just shared types + the client option-shuffle helpers.
- **Sprite CDN chain** `` (`src/lib/pokemon-data.ts` `spriteUrl`) `` (commit 2855500): jsDelivr-first (`cdn.jsdelivr.net/gh/PokeAPI/sprites`), then `raw.githubusercontent.com` as fallback, then the official-artwork variants; the CORS-dead `img.pokemondb.net` fallbacks were dropped.

---

## 15. Known Simplifications / Not-Yet-Wired

Pulled honestly from source code and comments:

1. **Signature abilities are live-battle only.** Solo modes don't run them (§6).
2. **Signature heals are server-applied (fixed 2026-12-02).** Yveltal #717's lifesteal (30% of damage dealt) and Suicune #245's heal-back window (50% of damage taken for 3 questions, once per battle, cures on opening) run in `_pvp_sig_answer_heal`, called from both answer paths (`apply_pvp_live_answer_v2`, `apply_bot_pvp_move_v2`) with magnitudes from the `answer_heal` rows. Cresselia #488's heal is its `bespoke` row (18 HP = 15%, plus a cure). Before this none of the three ever landed. Balanced with the simulator: 53–55% vs a 50% field (75% lifesteal simmed 69%, a full Cresselia heal 73%).
3. **The route loops a finished region.** After a region's last gym, its route starts again at the first gym (badges are not paid twice) `` (`route.ts` `nextRoute`) ``; there is no post-game yet.
4. **Kalos, Alola, Galar and Paldea leaders are placeholders** (Ace Trainer art and a placeholder badge) `` (`gym-leaders.ts` `placeholder`) ``.
5. **Solo only actively tracks Confused & Poisoned.** The other five statuses exist in the shared model but Solo battle never inflicts burn/paralysis/sleep/freeze/badly-poisoned `` (`game-data.ts` `StatusKind` comment) ``.
6. **Nearby Battle carries a narrower item set than Solo** (no longer "mostly unwired" — the potion tier, Scope Lens, X Accuracy, and all 14 berries now work in the live loop, §7.4). `potion`/`superpotion`/`maxpotion` route through the server `pvp_item_effects` catalog; `scope`/`xaccuracy` are client-only UI aids `` (`SERVER_EFFECT_ITEMS`, `CLIENT_ONLY_ITEMS`) ``. The remaining Solo items (X Attack, Zoom Lens, the auto/premium items, etc.) are **deliberately excluded** from the Nearby-Battle bag in this pass, not merely unwired.

---

## 16. Home Route, Gyms & Elite Four

`src/lib/route.ts`, `src/components/route-home.tsx`.

- **Regions** in order: Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, Paldea (`ROUTE_REGIONS`). Each region has its own route; a player can switch region and each keeps its place.
- **Stops before gym `g`** (0-based): `4 + g` battles (`stopsForGym`); the first `floor(stops / 2)` are wild (`wildStops`), the rest trainers.
- **Step order** (`nextStep`): wild battles → one Who's That round → trainer battles → today's Daily Quest → the Gym. A Who's That round still on its hourly timer is skipped, and once a trainer after it is beaten it is no longer asked for; a Daily Quest already done today is skipped.
- **Opponents**: wild stops are base forms from the region (never Legendary), caught on a win (`regionWildPokemon`); trainer stops are any non-Legendary of the region, registered as seen (`regionPokemon`). Trainer names are fixed per stop (`stopTrainer`).
- **Gym**: open as soon as it is reached. Lose and one trainer win reopens it (`gymLost`). Win and the next route starts at once (`nextRoute`). 74 leaders across the 9 regions (Unova has 10; Alola uses trial captains) (`gym-leaders.ts`).
- **Elite Four**: 20 members (Elite Four + Champion for Kanto to Unova); one is faced every 5 peak levels (`elite-four.ts` `nextPendingElite`).
- **Mega Raid on Home**: a live raid takes over the Home screen for players with 2+ badges until they have tried it once (`battle.tsx` `megaBlocks`).

## 17. Arena, Matchmaking & Battlefields

`src/routes/arena.tsx`, `src/lib/arena-rewards.ts`, `src/lib/pvp-live.ts`, `src/lib/versus-backdrops.ts`.

- **Battle now**: joins the matchmaking queue (polled every 5 s) for a trainer near your level. With no match after **15 s** the player battles Clembot instead (`QUEUE_FALLBACK_S`). Human matches move an Elo-style rating; the Leaderboard tab shows a 3-row window around the player (`fetchPvpRatingWindow(3)`).
- **Battle Rewards**: a set of 5 slots per 5 battles; slot *i* unlocks at the (*i*+1)th win in the set: +25 TP, +60 XP, a common item, +150 coins, a premium item (`ARENA_REWARD_SLOTS`). Battling is blocked until every unlocked slot is collected.
- **Trophies**: Trainer Battles and Training Bot counts, tiers at 50 / 250 / 500 / 1,000 (bronze to platinum) (`trophyTier`).
- **Mega Raid card**: the live raid leads the page; otherwise the next raid, else the last one marked Expired (`fetchArenaMegaEvent`).
- **Battlefields** (Profile 8.3): Morning / Evening by the clock is free (`AUTO_FIELD_ID`); each of the 18 themed fields costs **2,000 coins plus 5 Arena battles since the last purchase** (`BACKDROP_COIN_COST`, `BACKDROP_BATTLE_COST`). Art: `public/battle/field/bg-<id>-tall.png`.

---

*End of reference. Values are transcribed from the cited source files; §1, 3, 6, 12, 15–17 as of 2026-12-02, the rest as of July 2026.*
