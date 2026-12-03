import type { GameState, WeeklyLeagueAttempt } from "@/lib/store/types";
import type { StoreSlice } from "@/lib/store/slice";
import { getWeekRangeUtc } from "@/lib/game-data";
import { ROUTE_START, nextRoute, regionRoute, routeGym, stopsLeft, upgradeFinishedRoute } from "@/lib/route";
import { MAX_STREAK_FREEZES, freezesToUse } from "@/lib/win-streak";

/** A badge earned while already holding the most freezes pays this instead. */
export const FULL_FREEZE_COINS = 250;

export const createLeaguesSlice: StoreSlice<
  Pick<
    GameState,
    | "weeklyLeague"
    | "weeklyLeagueHistory"
    | "gymBadges"
    | "streakFreezes"
    | "frozenDays"
    | "freezeNotice"
    | "lastBadgeGift"
    | "applyStreakFreezes"
    | "clearFreezeNotice"
    | "route"
    | "routeSaved"
    | "recordRouteStopWin"
    | "markRouteWhos"
    | "addPokedleGuess"
    | "markRouteDle"
    | "chooseRegion"
    | "rematchStars"
    | "legendRadar"
    | "creditsSeen"
    | "tickLegendRadar"
    | "markCreditsSeen"
    | "memoryMatchRoute"
    | "markMemoryMatchPlayed"
    | "trainingPoints"
    | "trainingPointsSpent"
    | "initWeeklyLeague"
    | "startWeeklyLeagueAttempt"
    | "recordWeeklyLeagueResult"
    | "addTrainingPoints"
    | "spendTrainingPoints"
    | "getPartnerTp"
  >
> = (set, get) => ({
  weeklyLeague: null,
  weeklyLeagueHistory: [],
  gymBadges: [],
  streakFreezes: 0,
  frozenDays: [],
  freezeNotice: null,
  lastBadgeGift: null,
  trainingPoints: {},
  trainingPointsSpent: {},

  route: ROUTE_START,

  initWeeklyLeague: () => {
    const s = get();
    const { start: weekStartTs } = getWeekRangeUtc();
    // The gym is the one at the end of the player's route, with no weekly schedule
    // (Paul, 2026-11-28): only a new route's leader starts a fresh record.
    const leader = routeGym(s.route);
    if (s.weeklyLeague && s.weeklyLeague.gymLeaderId === leader.id) return;
    set({
      weeklyLeague: {
        weekStartTs,
        gymLeaderId: leader.id,
        status: "not_started",
        attemptStartedAt: null,
        questionsAnswered: 0,
      },
    });
  },

  // Any number of tries; Home only offers one when the gym is open (lost: after a trainer win).
  startWeeklyLeagueAttempt: () => {
    const s = get();
    if (!s.weeklyLeague) return;
    set({ weeklyLeague: { ...s.weeklyLeague, status: "in_progress", attemptStartedAt: Date.now(), questionsAnswered: 0 } });
  },

  recordWeeklyLeagueResult: (won) => {
    const s = get();
    if (!s.weeklyLeague) return;
    const newHistory: WeeklyLeagueAttempt[] = [
      ...s.weeklyLeagueHistory,
      {
        weekStartTs: s.weeklyLeague.weekStartTs,
        gymLeaderId: s.weeklyLeague.gymLeaderId,
        won,
      },
    ].slice(-8);
    let newBadges = s.gymBadges;
    // Every NEW badge also gives a Streak Freeze, or coins when the most are already held.
    let gift: Partial<GameState> = {};
    if (won && !s.gymBadges.includes(s.weeklyLeague.gymLeaderId)) {
      newBadges = [...s.gymBadges, s.weeklyLeague.gymLeaderId];
      gift =
        s.streakFreezes < MAX_STREAK_FREEZES
          ? { streakFreezes: s.streakFreezes + 1, lastBadgeGift: "freeze" }
          : { coins: s.coins + FULL_FREEZE_COINS, lastBadgeGift: "coins" };
    }
    // Winning the route's gym opens the next route straight away; its gym can
    // be challenged from next week's Weekly League.
    const routeWon = won && s.weeklyLeague.gymLeaderId === routeGym(s.route).id;
    // A rematch win records its level for the badge case (and the region's Gym Master trophy).
    const tier = s.route.rematch;
    const rematchStars =
      routeWon && tier && (s.rematchStars[s.weeklyLeague.gymLeaderId] ?? 0) < tier
        ? { ...s.rematchStars, [s.weeklyLeague.gymLeaderId]: tier }
        : s.rematchStars;
    set({
      weeklyLeague: { ...s.weeklyLeague, status: won ? "won" : "lost" },
      gymBadges: newBadges,
      rematchStars,
      ...gift,
      weeklyLeagueHistory: newHistory,
      ...(routeWon ? { route: nextRoute(s.route) } : !won && s.weeklyLeague.gymLeaderId === routeGym(s.route).id ? { route: { ...s.route, gymLost: true } } : {}),
    });
  },

  applyStreakFreezes: () => {
    const s = get();
    if (s.streakFreezes <= 0) return;
    const days = freezesToUse(s.battleLog, s.frozenDays, s.streakFreezes);
    if (days.length === 0) return;
    set({
      streakFreezes: s.streakFreezes - days.length,
      frozenDays: [...s.frozenDays, ...days].slice(-60),
      freezeNotice: days,
    });
  },
  clearFreezeNotice: () => set({ freezeNotice: null }),

  recordRouteStopWin: (stop, kind) => {
    const r = get().route;
    if (stop !== null && stop === r.beaten && stopsLeft(r) > 0) set({ route: { ...r, beaten: r.beaten + 1 } });
    else if (stop === null && kind === "trainer" && r.gymLost) set({ route: { ...r, gymLost: false } });
  },
  markRouteWhos: () => {
    const r = get().route;
    if (!r.whos) set({ route: { ...r, whos: true } });
  },
  addPokedleGuess: (id) => {
    const r = get().route;
    if (!r.dle) set({ route: { ...r, dleGuesses: [...(r.dleGuesses ?? []), id] } });
  },
  markRouteDle: () => {
    const r = get().route;
    if (!r.dle) set({ route: { ...r, dle: true } });
  },

  routeSaved: {},
  rematchStars: {},
  legendRadar: 0,
  creditsSeen: [],
  memoryMatchRoute: null,
  markMemoryMatchPlayed: (routeKey) => set({ memoryMatchRoute: routeKey }),
  tickLegendRadar: (legend) => set({ legendRadar: legend ? 0 : get().legendRadar + 1 }),
  markCreditsSeen: (region) => {
    const seen = get().creditsSeen;
    if (!seen.includes(region)) set({ creditsSeen: [...seen, region] });
  },
  chooseRegion: (region) => {
    const s = get();
    if (region === s.route.region) return;
    const { region: _from, ...keep } = s.route;
    set({
      routeSaved: { ...s.routeSaved, [s.route.region]: keep },
      route: upgradeFinishedRoute(regionRoute(region, s.route, s.routeSaved), s.gymBadges),
    });
    // An untried week follows the route to the new region's gym.
    get().initWeeklyLeague();
  },

  addTrainingPoints: (pokemonId, amount) => {
    const s = get();
    const current = s.trainingPoints[pokemonId] ?? 0;
    set({
      trainingPoints: { ...s.trainingPoints, [pokemonId]: current + amount },
    });
  },

  // Anything that spends TP must also record it here: the damage multiplier
  // reads balance + spent, so a spend that goes unrecorded is a silent
  // multiplier cut. (`evolvePartner` does its own bookkeeping in store.ts
  // because it also moves the remainder onto the evolved species.)
  spendTrainingPoints: (pokemonId, amount) => {
    const s = get();
    const current = s.trainingPoints[pokemonId] ?? 0;
    if (current < amount) return false;
    set({
      trainingPoints: { ...s.trainingPoints, [pokemonId]: current - amount },
      trainingPointsSpent: {
        ...s.trainingPointsSpent,
        [pokemonId]: (s.trainingPointsSpent[pokemonId] ?? 0) + amount,
      },
    });
    return true;
  },

  getPartnerTp: (pokemonId) => get().trainingPoints[pokemonId] ?? 0,
});
