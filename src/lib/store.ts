import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ItemId, PokeEgg } from "./game-data";
import {
  ITEMS,
  levelFromTotalXp,
  totalXpToReachLevel,
  TRAINER_SPRITES,
  EVOLUTION_TP_COST,
  EGG_HATCH_REQUIRED,
  currentPlayStreakDays,
  streakProgressBonus,
  STATUS_META,
  ADAPTIVE_WINDOW,
} from "./game-data";
import { clampStage } from "./pvp-combat";
import { rollAbilityId } from "./abilities";
import { ALL_POKEMON, rehydratePokemon, isStartingPartner, canEvolve } from "./pokemon-data";
import { isLegendaryOrMythical } from "./legendary-data";
import { ROUTE_START, upgradeFinishedRoute } from "./route";
import { randomGuestName } from "./trainer-name";
import { createMegaSlice } from "@/lib/store/slices/megaSlice";
import { createWhosThatSlice } from "@/lib/store/slices/whosThatSlice";
import { createLeaguesSlice } from "@/lib/store/slices/leaguesSlice";
import { createProfileSlice } from "@/lib/store/slices/profileSlice";
import { createItemsSlice, defaultInventory } from "@/lib/store/slices/itemsSlice";
import { createCollectionsSlice } from "@/lib/store/slices/collectionsSlice";
import { WHATS_NEW } from "./whats-new";
import { grantArenaReward } from "@/lib/arena-rewards";
import type { GameState, PlayerStats, PvpStatStages, DailyMark, ArenaStats } from "./store/types";

const zeroStages = (): PvpStatStages => ({ attack: 0, defense: 0, speed: 0, crit: 0 });

export * from "./store/types";

const MAX_SEEN_HASHES = 500;
const MAX_SEEN_TEXTS = 200;
// Curated question de-dup window. Kept at ~50% of the ~4,000-question bank so a
// player sees no repeats until they've exhausted roughly half the bank — the
// selection RPC serves unseen questions first, so a complete exclude list means
// repeats only begin once the unseen pool for a difficulty runs low. Past this
// many distinct seen questions the oldest roll off and can recur (by design).
const MAX_SEEN_CURATED = 2000;

export function normalizeQuestion(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashQuestion(s: string): string {
  // FNV-1a 32-bit
  const norm = normalizeQuestion(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16);
}

/**
 * The persisted subset of GameState — shared by the zustand `persist`
 * middleware (localStorage) and store-sync.ts (server save-sync push), so the
 * two never drift into serializing different shapes of "the save".
 */
export function buildSavePayload(s: GameState) {
  return {
    hasOnboarded: s.hasOnboarded,
    trainerName: s.trainerName,
    trainerSprite: s.trainerSprite,
    versusBackdropId: s.versusBackdropId,
    ownedBackdropIds: s.ownedBackdropIds,
    versusBackdropBattles: s.versusBackdropBattles,
    pokemon: s.pokemon,
    abilityId: s.abilityId,
    lastSeenWhatsNew: s.lastSeenWhatsNew,
    level: s.level,
    peakLevel: s.peakLevel,
    xp: s.xp,
    coins: s.coins,
    stats: s.stats,
    inventory: s.inventory,
    bagUpgrades: s.bagUpgrades,
    pendingBagOverflow: s.pendingBagOverflow,
    itemCooldowns: s.itemCooldowns,
    luckyEggExpiresAt: s.luckyEggExpiresAt,
    bigNuggetExpiresAt: s.bigNuggetExpiresAt,
    luckyEggUsedWeek: s.luckyEggUsedWeek,
    focusBandUsedWeek: s.focusBandUsedWeek,
    assaultVestUsedWeek: s.assaultVestUsedWeek,
    kingsRockUsedWeek: s.kingsRockUsedWeek,
    leftoversUsedWeek: s.leftoversUsedWeek,
    metronomeUsedWeek: s.metronomeUsedWeek,
    autoItems: s.autoItems,
    starredItem: s.starredItem,
    whosThatHourKey: s.whosThatHourKey,
    whosThatActiveRound: s.whosThatActiveRound,
    whosThatRoundHourKey: s.whosThatRoundHourKey,
    seenQuestionHashes: s.seenQuestionHashes,
    seenQuestions: s.seenQuestions,
    seenCuratedIds: s.seenCuratedIds,
    recentAnswers: s.recentAnswers,
    flags: s.flags,
    claimedAchievements: s.claimedAchievements,
    claimedDexRewards: s.claimedDexRewards,
    dailyResult: s.dailyResult,
    battleLog: s.battleLog,
    arenaStats: s.arenaStats,
    pokedex: s.pokedex,
    defeatedEliteRegions: s.defeatedEliteRegions,
    defeatedElites: s.defeatedElites,
    abilityCodex: s.abilityCodex,
    trainingPoints: s.trainingPoints,
    trainingPointsSpent: s.trainingPointsSpent,
    weeklyLeague: s.weeklyLeague,
    gymBadges: s.gymBadges,
    streakFreezes: s.streakFreezes,
    frozenDays: s.frozenDays,
    weeklyLeagueHistory: s.weeklyLeagueHistory,
    route: s.route,
    routeSaved: s.routeSaved,
    rematchStars: s.rematchStars,
    legendRadar: s.legendRadar,
    creditsSeen: s.creditsSeen,
    memoryMatchRoute: s.memoryMatchRoute,
    darkMode: s.darkMode,
    reducedMotion: s.reducedMotion,
    friendCode: s.friendCode,
    engageDismissCount: s.engageDismissCount,
    engageDismissDate: s.engageDismissDate,
    facebookPromoDate: s.facebookPromoDate,
    nameReconciled: s.nameReconciled,
    needsNameReclaim: s.needsNameReclaim,
    pushPromptState: s.pushPromptState,
    pushPromptLastDate: s.pushPromptLastDate,

    dailyGiftLastClaim: s.dailyGiftLastClaim,
    dailyGiftStreak: s.dailyGiftStreak,
    dailyGiftFreezeUsedDate: s.dailyGiftFreezeUsedDate,
    featuredDealLastPurchase: s.featuredDealLastPurchase,
    purchasedBundleIds: s.purchasedBundleIds,
    guaranteedShinyPending: s.guaranteedShinyPending,
    pokeEggs: s.pokeEggs,
    megaTrophies: s.megaTrophies,
    claimedMegaRewards: s.claimedMegaRewards,
    // PvP flags (ephemeral status/stat-stage fields are intentionally excluded).
    starterPvpBerryGranted: s.starterPvpBerryGranted,
    hasEnteredNearbyBattle: s.hasEnteredNearbyBattle,
  };
}

const defaultStats: PlayerStats = {
  battles: 0,
  wins: 0,
  losses: 0,
  correct: 0,
  answered: 0,
  bestStreak: 0,
  totalAnswerTime: 0,
};

const defaultArenaStats: ArenaStats = {
  nearbyBattles: 0,
  trainingBattles: 0,
  wins: 0,
  battles: 0,
  currentWinStreak: 0,
  longestWinStreak: 0,
  lastBerries: [],
  set: { battles: 0, wins: 0, claimed: [false, false, false, false, false] },
};

export const useGameStore = create<GameState>()(
  persist(
    (set, get, store) => ({
      ...createMegaSlice(set, get, store),
      ...createWhosThatSlice(set, get, store),
      ...createLeaguesSlice(set, get, store),
      ...createProfileSlice(set, get, store),
      ...createItemsSlice(set, get, store),
      ...createCollectionsSlice(set, get, store),
      pokemon: null,
      abilityId: null,
      lastSeenWhatsNew: 0,
      markWhatsNewSeen: (version) => set({ lastSeenWhatsNew: version }),

      serverSaveVersion: 0,
      setServerSaveVersion: (v) => set({ serverSaveVersion: v }),

      level: 1,
      peakLevel: 1,
      xp: 0,
      coins: 0,
      stats: defaultStats,

      inBattle: false,
      battleScreenActive: false,
      fullScreenClaims: 0,
      // A CLAIM COUNT behind a boolean, not a plain boolean.
      //
      // Several full-screen surfaces nest — the result screen renders inside
      // the battle screen, and both want the nav gone — and each is written as
      // `set(true)` on mount, `set(false)` on unmount. With a plain boolean the
      // outcome depends on which cleanup React happens to run last: the inner
      // one releasing after the outer left the nav hidden on every screen that
      // followed, which is how the Elite Four intro lost its nav. Counting the
      // claims makes the pairs compose whatever the order.
      //
      // Every caller must stay balanced (one release per claim); `Math.max(0)`
      // keeps an extra release from driving the count negative and wedging the
      // nav off.
      setBattleScreenActive: (v) =>
        set((s) => {
          const n = Math.max(0, (s.fullScreenClaims ?? 0) + (v ? 1 : -1));
          return { fullScreenClaims: n, battleScreenActive: n > 0 };
        }),
      pendingLevelUp: null,
      mergePendingLevelUp: (rewards) =>
        set((s) => {
          const existing = s.pendingLevelUp;
          if (!existing) return { pendingLevelUp: rewards };
          const items = new Map(existing.items.map((it) => [it.id, { ...it }]));
          for (const it of rewards.items) {
            const cur = items.get(it.id);
            if (cur) cur.qty += it.qty;
            else items.set(it.id, { ...it });
          }
          return {
            pendingLevelUp: {
              fromLevel: Math.min(existing.fromLevel, rewards.fromLevel),
              toLevel: Math.max(existing.toLevel, rewards.toLevel),
              coins: existing.coins + rewards.coins,
              eggs: existing.eggs + rewards.eggs,
              items: [...items.values()],
            },
          };
        }),
      clearPendingLevelUp: () => set({ pendingLevelUp: null }),
      setsThisBattle: 0,
      usedThisBattle: {},
      xAttackActive: false,
      scopeRevealedThisBattle: false,
      amuletCoinActive: false,
      expCharmActive: false,
      luckyPunchActive: false,
      starPieceActive: false,
      choiceSpecsActive: false,
      anyItemUsedThisBattle: false,
      itemsUsedThisBattleCount: 0,
      bonusTimeThisBattle: 0,
      battleStatuses: [],
      opponentStatuses: [],
      myStages: zeroStages(),
      oppStages: zeroStages(),
      starterPvpBerryGranted: false,
      hasEnteredNearbyBattle: false,

      seenQuestionHashes: [],
      seenQuestions: [],
      seenCuratedIds: [],
      recentAnswers: [],

      flags: [],
      claimedAchievements: [],
      claimedDexRewards: [],
      dailyResult: null,
      battleLog: [],
      arenaStats: defaultArenaStats,

      evolvePartner: (toPokemon) => {
        const s = get();
        if (!s.pokemon) return false;
        const fromId = s.pokemon.id;
        const stage = s.pokemon.evolutionStage;
        if (stage !== 1 && stage !== 2) return false;
        const cost = EVOLUTION_TP_COST[stage];
        const currentTp = s.trainingPoints[fromId] ?? 0;
        if (currentTp < cost) return false;
        if (!s.pokemon.evolvesToIds.includes(toPokemon.id)) return false;
        const remainingTp = currentTp - cost;
        const newTpMap = { ...s.trainingPoints };
        delete newTpMap[fromId];
        newTpMap[toPokemon.id] = (newTpMap[toPokemon.id] ?? 0) + remainingTp;
        // The spend follows the balance onto the EVOLVED species, along with
        // whatever the pre-evolution had already spent. The damage multiplier
        // reads balance + spent, so this is what stops evolving — the thing all
        // that TP was being saved for — from resetting the partner to ×1.00.
        const newSpentMap = { ...s.trainingPointsSpent };
        const carriedSpend = newSpentMap[fromId] ?? 0;
        delete newSpentMap[fromId];
        newSpentMap[toPokemon.id] = (newSpentMap[toPokemon.id] ?? 0) + carriedSpend + cost;
        set({
          pokemon: toPokemon,
          // Keep the rolled ability across evolution unless the primary type
          // changed (then re-roll from the new type's trio).
          abilityId:
            toPokemon.types[0] === s.pokemon.types[0]
              ? s.abilityId
              : rollAbilityId(toPokemon.types),
          trainingPoints: newTpMap,
          trainingPointsSpent: newSpentMap,
          pokedex: {
            ...s.pokedex,
            [toPokemon.id]: {
              pokemonId: toPokemon.id,
              firstSeenAt: s.pokedex[toPokemon.id]?.firstSeenAt ?? Date.now(),
              shinyUnlocked: s.pokedex[toPokemon.id]?.shinyUnlocked ?? false,
              defeatCount: s.pokedex[toPokemon.id]?.defeatCount ?? 0,
            },
          },
        });
        return true;
      },

      markQuestionsSeen: (texts) => {
        const s = get();
        const newHashes = [...s.seenQuestionHashes];
        const newTexts = [...s.seenQuestions];
        const have = new Set(newHashes);
        for (const t of texts) {
          const h = hashQuestion(t);
          if (have.has(h)) continue;
          have.add(h);
          newHashes.push(h);
          newTexts.push(t);
        }
        set({
          seenQuestionHashes: newHashes.slice(-MAX_SEEN_HASHES),
          seenQuestions: newTexts.slice(-MAX_SEEN_TEXTS),
        });
      },

      markCuratedSeen: (ids) => {
        if (ids.length === 0) return;
        const s = get();
        const merged = [...s.seenCuratedIds];
        const have = new Set(merged);
        for (const id of ids) {
          if (have.has(id)) continue;
          have.add(id);
          merged.push(id);
        }
        set({ seenCuratedIds: merged.slice(-MAX_SEEN_CURATED) });
      },

      startGuestSession: (partner, abilityId) => {
        // The first session plays before it asks for a name (Figma flow "First
        // session"): the player picks a partner, battles as a guest, and saves a
        // name after the first win. With no partner given (the old "Play as
        // Guest"), guests get a non-legendary, base-stage starter that can still
        // evolve (feedback 96098111 + d4e7dcc3): legendaries/mythicals are
        // Poké-Egg exclusive, and a base-stage Pokémon with an evolution ahead of
        // it lets the guest experience levelling up and evolving. Falls back to
        // any non-legendary if the strict pool were ever empty. Plus a random
        // trainer name, not a Pokémon name.
        const nonLegendary = ALL_POKEMON.filter((p) => !isLegendaryOrMythical(p.id));
        const guestPool = nonLegendary.filter((p) => isStartingPartner(p) && canEvolve(p));
        const pool = guestPool.length > 0 ? guestPool : nonLegendary;
        const poke = partner ?? pool[Math.floor(Math.random() * pool.length)];
        const trainer = TRAINER_SPRITES[Math.floor(Math.random() * TRAINER_SPRITES.length)];
        set({
          hasOnboarded: true,
          isGuest: true,
          lastSeenWhatsNew: WHATS_NEW.version,
          engageShownThisSession: true,
          trainerName: randomGuestName(),
          pokemon: poke,
          abilityId: abilityId ?? rollAbilityId(poke.types),
          pokedex: {
            ...get().pokedex,
            [poke.id]: {
              pokemonId: poke.id,
              firstSeenAt: Date.now(),
              shinyUnlocked: false,
              defeatCount: 0,
            },
          },
          trainerSprite: trainer.id,
        });
      },

      reset: () =>
        set({
          hasOnboarded: false,
          trainerName: "",
          trainerSprite: "red",
          versusBackdropId: null,
          ownedBackdropIds: [],
          versusBackdropBattles: 0,
          purchasedBundleIds: [],
          pokemon: null,
          abilityId: null,
          level: 1,
          peakLevel: 1,
          xp: 0,
          coins: 0,
          stats: defaultStats,
          inventory: { ...defaultInventory },
          bagUpgrades: 0,
          pendingBagOverflow: [],
          itemCooldowns: {},
          inBattle: false,
          setsThisBattle: 0,
          usedThisBattle: {},
          xAttackActive: false,
          scopeRevealedThisBattle: false,
          amuletCoinActive: false,
          expCharmActive: false,
          luckyPunchActive: false,
          starPieceActive: false,
          choiceSpecsActive: false,
          anyItemUsedThisBattle: false,
          itemsUsedThisBattleCount: 0,
          bonusTimeThisBattle: 0,
          battleStatuses: [],
          opponentStatuses: [],
          myStages: zeroStages(),
          oppStages: zeroStages(),
          starterPvpBerryGranted: false,
          hasEnteredNearbyBattle: false,
          luckyEggExpiresAt: 0,
          bigNuggetExpiresAt: 0,
          luckyEggUsedWeek: 0,
          focusBandUsedWeek: 0,
          assaultVestUsedWeek: 0,
          kingsRockUsedWeek: 0,
          leftoversUsedWeek: 0,
          metronomeUsedWeek: 0,
          autoItems: {},
          starredItem: null,
          whosThatHourKey: 0,
          whosThatActiveRound: null,
          whosThatRoundHourKey: null,
          engageShownThisSession: false,
          engageDismissCount: 0,
          engageDismissDate: null,
          facebookPromoDate: null,
          pushPromptState: "unasked",
          pushPromptLastDate: null,
          seenQuestionHashes: [],
          seenQuestions: [],
          seenCuratedIds: [],
          recentAnswers: [],
          flags: [],
          claimedAchievements: [],
          claimedDexRewards: [],
          dailyResult: null,
          battleLog: [],
          arenaStats: defaultArenaStats,
          pokedex: {},
          defeatedEliteRegions: [],
          defeatedElites: [],
          abilityCodex: [],
          trainingPoints: {},
          trainingPointsSpent: {},
          weeklyLeague: null,
          gymBadges: [],
          streakFreezes: 0,
          frozenDays: [],
          freezeNotice: null,
          lastBadgeGift: null,
          weeklyLeagueHistory: [],
          route: ROUTE_START,
          routeSaved: {},
          rematchStars: {},
          legendRadar: 0,
          creditsSeen: [],
          memoryMatchRoute: null,
          claimedMegaRewards: [],
          pokeEggs: [],
        }),

      setPokemon: (p) =>
        set((s) => {
          // Training Points stay with the trainer (Paul 2026-11-29, 17.4): a new partner
          // takes over the balance and what was spent, so changing partner never costs progress.
          const from = s.pokemon?.id;
          const move = from != null && from !== p.id;
          const tp = { ...s.trainingPoints };
          const spent = { ...s.trainingPointsSpent };
          if (move) {
            tp[p.id] = (tp[p.id] ?? 0) + (tp[from] ?? 0);
            spent[p.id] = (spent[p.id] ?? 0) + (spent[from] ?? 0);
            delete tp[from];
            delete spent[from];
          }
          return {
            ...(move ? { trainingPoints: tp, trainingPointsSpent: spent } : {}),
            pokemon: p,
            abilityId: rollAbilityId(p.types),
            // A chosen partner counts as captured.
            pokedex: {
              ...s.pokedex,
              [p.id]: {
                pokemonId: p.id,
                firstSeenAt: s.pokedex[p.id]?.firstSeenAt ?? Date.now(),
                shinyUnlocked: s.pokedex[p.id]?.shinyUnlocked ?? false,
                defeatCount: s.pokedex[p.id]?.defeatCount ?? 0,
              },
            },
          };
        }),

      startBattle: () =>
        set({
          inBattle: true,
          setsThisBattle: 0,
          usedThisBattle: {},
          xAttackActive: false,
          scopeRevealedThisBattle: false,
          amuletCoinActive: false,
          expCharmActive: false,
          luckyPunchActive: false,
          starPieceActive: false,
          choiceSpecsActive: false,
          anyItemUsedThisBattle: false,
          itemsUsedThisBattleCount: 0,
          bonusTimeThisBattle: 0,
          battleStatuses: [],
          opponentStatuses: [],
          myStages: zeroStages(),
          oppStages: zeroStages(),
        }),

      abortBattle: () =>
        set({
          inBattle: false,
          xAttackActive: false,
          scopeRevealedThisBattle: false,
          amuletCoinActive: false,
          expCharmActive: false,
          luckyPunchActive: false,
          starPieceActive: false,
          choiceSpecsActive: false,
          anyItemUsedThisBattle: false,
          itemsUsedThisBattleCount: 0,
          bonusTimeThisBattle: 0,
          battleStatuses: [],
          opponentStatuses: [],
          myStages: zeroStages(),
          oppStages: zeroStages(),
        }),

      endBattle: (won, xpGained) => {
        const s = get();
        const finalXp = xpGained;
        set({
          inBattle: false,
          xAttackActive: false,
          scopeRevealedThisBattle: false,
          amuletCoinActive: false,
          expCharmActive: false,
          luckyPunchActive: false,
          starPieceActive: false,
          choiceSpecsActive: false,
          anyItemUsedThisBattle: false,
          itemsUsedThisBattleCount: 0,
          bonusTimeThisBattle: 0,
          battleStatuses: [],
          opponentStatuses: [],
          myStages: zeroStages(),
          oppStages: zeroStages(),
          usedThisBattle: {},
          stats: {
            ...s.stats,
            battles: s.stats.battles + 1,
            wins: s.stats.wins + (won ? 1 : 0),
            losses: s.stats.losses + (won ? 0 : 1),
          },
        });
        get().addXp(finalXp);
      },

      addXp: (amount) => {
        const s = get();
        const mult = Date.now() < s.luckyEggExpiresAt ? 2 : 1;
        const gain = amount * mult;
        const newXp = s.xp + gain;
        const newLevel = levelFromTotalXp(newXp);
        const newPeak = Math.max(s.peakLevel, newLevel);
        set({ xp: newXp, level: newLevel, peakLevel: newPeak });
      },

      addCoins: (n) => {
        const v = Math.max(0, Math.round(n));
        if (v <= 0) return;
        set((s) => ({ coins: s.coins + v }));
      },

      recordAnswer: (correct, timeMs, streak) =>
        set((s) => ({
          stats: {
            ...s.stats,
            answered: s.stats.answered + 1,
            correct: s.stats.correct + (correct ? 1 : 0),
            totalAnswerTime: s.stats.totalAnswerTime + timeMs,
            bestStreak: Math.max(s.stats.bestStreak, streak),
          },
          // The one choke point every graded answer goes through, so the
          // rolling window cannot fall out of step with `stats`.
          recentAnswers: [...(s.recentAnswers ?? []), correct ? 1 : 0].slice(-ADAPTIVE_WINDOW),
        })),

      completeSet: () => {
        const s = get();
        const nextCd: Partial<Record<ItemId, number>> = {};
        for (const k of Object.keys(s.itemCooldowns) as ItemId[]) {
          const v = (s.itemCooldowns[k] ?? 0) - 1;
          if (v > 0) nextCd[k] = v;
        }
        set({
          setsThisBattle: s.setsThisBattle + 1,
          itemCooldowns: nextCd,
        });
      },

      consumeXAttack: () => set({ xAttackActive: false }),
      consumeScope: () => set({ scopeRevealedThisBattle: false }),

      applyBattleStatus: (status, target = "self") => {
        const key = target === "self" ? "battleStatuses" : "opponentStatuses";
        set((s) => {
          const prev = s[key];
          // Replace an existing instance of the same kind (refresh, not stack).
          let list = prev.filter((x) => x.kind !== status.kind);
          // One major status at a time: a new major evicts other majors.
          // Confusion (the sole volatile) coexists with everything.
          if (STATUS_META[status.kind].major) {
            list = list.filter((x) => !STATUS_META[x.kind].major);
          }
          return { [key]: [...list, status] } as Partial<GameState>;
        });
      },

      tickBattleStatusCure: (kind, target = "self") => {
        const key = target === "self" ? "battleStatuses" : "opponentStatuses";
        const prev = get()[key];
        const willClear = prev.some((s) => s.kind === kind && s.curesRemaining === 1);
        const updated = prev
          .map((s) => (s.kind === kind ? { ...s, curesRemaining: s.curesRemaining - 1 } : s))
          .filter((s) => s.curesRemaining > 0);
        set({ [key]: updated } as Partial<GameState>);
        return willClear;
      },

      clearBattleStatus: (kind, target = "self") => {
        const key = target === "self" ? "battleStatuses" : "opponentStatuses";
        set((s) => ({ [key]: s[key].filter((x) => x.kind !== kind) }) as Partial<GameState>);
      },

      clearAllBattleStatuses: (target = "self") => {
        const key = target === "self" ? "battleStatuses" : "opponentStatuses";
        set({ [key]: [] } as Partial<GameState>);
      },

      bumpPvpStage: (who, stat, delta) => {
        const key = who === "self" ? "myStages" : "oppStages";
        set((s) => {
          const cur = s[key];
          const next = clampStage(cur[stat] + delta);
          return { [key]: { ...cur, [stat]: next } } as Partial<GameState>;
        });
      },

      resetPvpStages: () => set({ myStages: zeroStages(), oppStages: zeroStages() }),

      markNearbyBattleEntered: () => {
        const s = get();
        const first = !s.hasEnteredNearbyBattle;
        if (first) set({ hasEnteredNearbyBattle: true });
        return first;
      },

      raiseFlag: (name) => {
        const s = get();
        if (s.flags.includes(name)) return;
        set({ flags: [...s.flags, name] });
      },

      markAchievementClaimed: (id) =>
        set((s) => {
          const claimed = s.claimedAchievements ?? [];
          return claimed.includes(id) ? s : { claimedAchievements: [...claimed, id] };
        }),

      markDexRewardClaimed: (key) =>
        set((s) => {
          const claimed = s.claimedDexRewards ?? [];
          return claimed.includes(key) ? s : { claimedDexRewards: [...claimed, key] };
        }),

      recordDaily: (r) => set({ dailyResult: r }),

      pushBattleLog: (e) => {
        const s = get();
        const nextLog = [e, ...s.battleLog].slice(0, 300);
        const mode = e.mode ?? "battle";
        const today = new Date(e.timestamp).toISOString().slice(0, 10);
        // At most one mode-completion per calendar day counts toward egg progress,
        // so the same mode can't be farmed for repeated bonuses.
        const alreadyCountedToday = s.battleLog.some(
          (x) =>
            (x.mode ?? "battle") === mode &&
            new Date(x.timestamp).toISOString().slice(0, 10) === today,
        );
        let nextEggs = s.pokeEggs;
        if (!alreadyCountedToday && s.pokeEggs.some((egg) => egg.progress < egg.required)) {
          const bonus = streakProgressBonus(currentPlayStreakDays(nextLog));
          nextEggs = s.pokeEggs.map((egg) => ({
            ...egg,
            progress: Math.min(egg.required, egg.progress + bonus),
          }));
        }
        set({ battleLog: nextLog, pokeEggs: nextEggs });
      },

      recordArenaBattle: ({ won, isBot, berries }) => {
        const s = get();
        const cur = s.arenaStats;
        const nextCurrentStreak = won ? cur.currentWinStreak + 1 : 0;
        const nextLongestStreak = Math.max(cur.longestWinStreak, nextCurrentStreak);
        const nextLastBerries = [...berries, ...cur.lastBerries].slice(0, 3);

        // Rollover check uses the PRE-battle set: if a full set-of-5 has
        // already been played, auto-grant any unlocked-but-unclaimed slots
        // BEFORE starting a fresh set, so a reward is never silently lost.
        // Each grant call is its own `set()` (it mutates coins/xp/items/TP via
        // the store's own actions) — they must all complete before this
        // action's own final `set()` below, or they'd race/overwrite.
        let nextSet = cur.set;
        if (cur.set.battles >= 5) {
          for (let i = 0; i < 5; i++) {
            if (i < cur.set.wins && !cur.set.claimed[i]) {
              grantArenaReward(i, get());
            }
          }
          nextSet = {
            battles: 1,
            wins: won ? 1 : 0,
            claimed: [false, false, false, false, false],
          };
        } else {
          nextSet = {
            battles: cur.set.battles + 1,
            wins: cur.set.wins + (won ? 1 : 0),
            claimed: cur.set.claimed,
          };
        }

        set({
          // Banked towards the next backdrop. Every Arena battle counts,
          // Training included — this is a play-time toll, not a PvP one.
          versusBackdropBattles: s.versusBackdropBattles + 1,
          arenaStats: {
            nearbyBattles: cur.nearbyBattles + (isBot ? 0 : 1),
            trainingBattles: cur.trainingBattles + (isBot ? 1 : 0),
            battles: cur.battles + 1,
            wins: cur.wins + (won ? 1 : 0),
            currentWinStreak: nextCurrentStreak,
            longestWinStreak: nextLongestStreak,
            lastBerries: nextLastBerries,
            set: nextSet,
          },
        });
      },

      claimArenaReward: (slot) => {
        const s = get();
        const { set: curSet } = s.arenaStats;
        if (slot < 0 || slot >= 5 || slot >= curSet.wins || curSet.claimed[slot]) return null;
        const result = grantArenaReward(slot, get());
        const nextClaimed = [...curSet.claimed] as [boolean, boolean, boolean, boolean, boolean];
        nextClaimed[slot] = true;
        set({ arenaStats: { ...get().arenaStats, set: { ...curSet, claimed: nextClaimed } } });
        return result;
      },
    }),

    {
      name: "poke-trivia-store",
      storage: createJSONStorage(() =>
        typeof window !== "undefined"
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => undefined,
              removeItem: () => undefined,
            },
      ),
      partialize: (s) => ({
        ...buildSavePayload(s),
        // Sync bookkeeping: not part of "the save" itself, but must survive
        // reloads so store-sync.ts knows the right baseVersion to push next.
        serverSaveVersion: s.serverSaveVersion,
        // Local only: a guest stays a guest across reloads, so the win screen
        // keeps asking them to save (Figma 1.5/1.6). Old saves merge as false.
        isGuest: s.isGuest,
      }),

      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<GameState>;
        // Migrate legacy dailyResult.pattern (string) -> DailyMark[]
        let dailyResult = p.dailyResult ?? null;
        if (
          dailyResult &&
          typeof (dailyResult as unknown as { pattern: unknown }).pattern === "string"
        ) {
          const str = (dailyResult as unknown as { pattern: string }).pattern;
          const marks: DailyMark[] = Array.from(str).map((c) =>
            c === "🟩" ? "correct" : c === "🟥" ? "wrong" : "timeout",
          );
          dailyResult = { ...dailyResult, pattern: marks };
        }
        const peak = p.peakLevel ?? 1;
        const migratedXp = Math.max(p.xp ?? 0, totalXpToReachLevel(peak));
        const migratedCoins = p.coins ?? p.xp ?? 0;
        // Migrate legacy pokeEggs (a plain count) -> PokeEgg[] with fresh progress.
        const rawEggs = p.pokeEggs as unknown;
        const pokeEggs: PokeEgg[] =
          typeof rawEggs === "number"
            ? Array.from({ length: rawEggs }, (_, i) => ({
                id: `legacy-${i}-${Date.now()}`,
                grantedAt: Date.now(),
                progress: 0,
                required: EGG_HATCH_REQUIRED,
              }))
            : ((rawEggs as PokeEgg[] | undefined) ?? []);
        return {
          ...current,
          ...p,
          xp: migratedXp,
          coins: migratedCoins,
          pokeEggs,
          pokemon: rehydratePokemon(p.pokemon ?? null),
          abilityId: p.abilityId ?? null,
          lastSeenWhatsNew: p.lastSeenWhatsNew ?? 0,
          flags: p.flags ?? [],
          purchasedBundleIds: Array.isArray(p.purchasedBundleIds) ? p.purchasedBundleIds : [],
          claimedAchievements: p.claimedAchievements ?? [],
          claimedDexRewards: p.claimedDexRewards ?? [],
          // A save from before backdrops were purchasable has neither field,
          // and `...p` would spread `undefined` over the initial values.
          ownedBackdropIds: p.ownedBackdropIds ?? [],
          versusBackdropBattles: p.versusBackdropBattles ?? 0,
          recentAnswers: p.recentAnswers ?? [],
          battleLog: p.battleLog ?? [],
          arenaStats: p.arenaStats ?? defaultArenaStats,
          dailyResult,
          pokedex: p.pokedex ?? {},
          defeatedEliteRegions: p.defeatedEliteRegions ?? [],
          defeatedElites: p.defeatedElites ?? [],
          abilityCodex: p.abilityCodex ?? [],
          trainingPoints: p.trainingPoints ?? {},
          // Absent on every save written before the multiplier moved to
          // lifetime TP. Defaulting to {} makes lifetime == balance, which is
          // exactly right for a partner that has never evolved and is the only
          // honest answer for one that has: what it spent was never recorded.
          trainingPointsSpent: p.trainingPointsSpent ?? {},
          weeklyLeague: p.weeklyLeague ?? null,
          gymBadges: p.gymBadges ?? [],
          // A finished region from before Gym Rematch was looping its gyms: start its ★ rematch.
          route: upgradeFinishedRoute(p.route ?? current.route, p.gymBadges ?? []),
          rematchStars: p.rematchStars ?? {},
          legendRadar: p.legendRadar ?? 0,
          creditsSeen: p.creditsSeen ?? [],
          memoryMatchRoute: p.memoryMatchRoute ?? null,
          weeklyLeagueHistory: p.weeklyLeagueHistory ?? [],
          starterPvpBerryGranted: p.starterPvpBerryGranted ?? false,
          hasEnteredNearbyBattle: p.hasEnteredNearbyBattle ?? false,
          facebookPromoDate: p.facebookPromoDate ?? null,
          // Saves written before the bag cap existed have neither field. A save
          // already over the new capacity is left alone rather than trimmed —
          // nothing is confiscated retroactively; the cap simply blocks further
          // gain until the player is back under it.
          bagUpgrades: p.bagUpgrades ?? 0,
          pendingBagOverflow: p.pendingBagOverflow ?? [],
        };
      },
    },
  ),
);

export function getItemDef(id: ItemId) {
  return ITEMS.find((i) => i.id === id)!;
}

// ALL_POKEMON re-exported from pokemon-data; kept here for back-compat consumers.
export { ALL_POKEMON };
