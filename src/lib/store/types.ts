// State shape for the game store. Type-only module: slices and the store
// both import from here, so neither needs to import the other.
import type { ItemId, EggProgressMode, EggSource, PokeEgg, StatusKind, PvpStat } from "../game-data";
import type { PokeEntry } from "../pokemon-data";
import type { AbilityId } from "../abilities";
import type { LevelUpRewards } from "../level-rewards";
import type { WhosThatRound } from "../whos-that";
import type { RouteState } from "../route";

export interface PlayerStats {
  battles: number;
  wins: number;
  losses: number;
  correct: number;
  answered: number;
  bestStreak: number;
  totalAnswerTime: number;
}

/**
 * A status condition active on a combatant. Lifted out of `battle-screen.tsx`'s
 * local component state so Solo and Nearby-Battle PvP share one representation.
 * The `curesRemaining` countdown is the model that already worked for solo
 * confused/poisoned — statuses clear when it reaches 0.
 */
export interface ActiveStatus {
  kind: StatusKind;
  curesRemaining: number;
  appliedAt: number;
}

export type StatusTarget = "self" | "opponent";

/** Nearby-Battle PvP stat stages (self + mirrored opponent), −3..+3 each. */
export interface PvpStatStages {
  attack: number;
  defense: number;
  speed: number;
  crit: number;
}

export interface BattleLogItem {
  setsCompleted: number;
}

export interface BattleLogEntry {
  opponent: string;
  won: boolean;
  xpGained: number;
  bestStreak: number;
  timestamp: number;
  /** Which mode this came from, for Poké Egg hatch-progress tracking. Missing
   * on legacy entries (all of which came from regular/weekly/daily battle). */
  mode?: EggProgressMode;
  /** The Pokémon faced, for the history's art on wild, PvP, Daily and Who's That entries (Paul 2026-11-30). */
  pokemonId?: number;
  /** A human opponent's avatar: Nearby / Trainer battles show the trainer, not their Pokémon (Paul 2026-12-06). */
  trainerSprite?: string;
}

export type DailyMark = "correct" | "wrong" | "timeout";

export interface DailyResult {
  date: string;
  correct: number;
  total: number;
  timeMs: number;
  pattern: DailyMark[];
}

export interface PokedexEntry {
  pokemonId: number;
  firstSeenAt: number;
  shinyUnlocked: boolean;
  defeatCount: number;
  /**
   * Whether this one is CAUGHT rather than merely SEEN.
   *
   * Optional, and that is a migration guarantee rather than laziness: every
   * entry written before this field existed was created by a capture, so a
   * persisted entry with no `caught` key has to read as caught. `undefined`
   * therefore means caught and only an explicit `false` means seen-only — see
   * `isCaught` in lib/pokedex.ts, which every consumer must go through instead
   * of testing the field directly.
   */
  caught?: boolean;
  /**
   * Battles this one was met in while still seen-only (Paul 2026-12-01: seen more than
   * 3 times = caught). Missing on entries written before it: read as 1.
   */
  seenCount?: number;
}

export interface WeeklyLeagueState {
  weekStartTs: number;
  gymLeaderId: string;
  status: "not_started" | "in_progress" | "won" | "lost";
  attemptStartedAt: number | null;
  questionsAnswered: number;
}

export interface WeeklyLeagueAttempt {
  weekStartTs: number;
  gymLeaderId: string;
  won: boolean;
}

/** Battle Arena lifetime stats + the current GO-style set-of-5 win-reward
 * tracker (5 battles per set, slot i unlocks at the (i+1)th win). */
export interface ArenaStats {
  nearbyBattles: number;
  trainingBattles: number;
  wins: number;
  battles: number;
  currentWinStreak: number;
  longestWinStreak: number;
  /** Berries picked up from Nearby Battle wins, cap 3, newest first. */
  lastBerries: ItemId[];
  set: {
    battles: number;
    wins: number;
    claimed: [boolean, boolean, boolean, boolean, boolean];
  };
}

export interface GameState {
  // profile
  hasOnboarded: boolean;
  isGuest: boolean;
  trainerName: string;
  trainerSprite: string;
  /**
   * Chosen face-off backdrop, as a `VERSUS_BACKDROPS` id. Null means "never
   * picked one", which resolves to the default rather than to no artwork —
   * see versusBackdrop(). Only ever draws on YOUR half of the VS screen; the
   * opponent's pick is not synced, so their half takes the shared default.
   */
  versusBackdropId: string | null;
  /** Backdrops bought. The default is free and never listed here. */
  ownedBackdropIds: string[];
  /**
   * Arena battles played since the last backdrop purchase — NOT since ever.
   * Buying resets it to zero, which is what stops one long session from
   * unlocking the whole catalogue for a player with coins to spare.
   */
  versusBackdropBattles: number;
  friendCode: string | null;
  engageDismissCount: number;
  engageDismissDate: string | null;
  engageShownThisSession: boolean;
  /** Pop-up queue (Figma 2.2), this app open only: which pop-up has shown, and
   *  whether the install sheet has decided. One per open, install before the carousel. */
  popupOwner: "install" | "carousel" | null;
  installSettled: boolean;
  /** ISO date (YYYY-MM-DD) the Facebook promo card was last put in front of the
   *  player. The card is offered at most once per calendar day, so this is the
   *  whole gate — there is no separate "dismissed" flag, because dismissing it
   *  and ignoring it should both cost the same: the rest of today. */
  facebookPromoDate: string | null;
  nameReconciled: boolean;
  needsNameReclaim: boolean;

  /**
   * How far the "turn on notifications" ask has got with this player.
   * `asked` is terminal — either they said yes, or they said no twice.
   */
  pushPromptState: "unasked" | "soft-declined" | "asked";
  /** YYYY-MM-DD of the last ask, so the second one waits for another day. */
  pushPromptLastDate: string | null;

  dailyGiftLastClaim: string | null;
  dailyGiftStreak: number;
  /** YYYY-MM-DD the one-per-week forgiven miss was last spent. */
  dailyGiftFreezeUsedDate: string | null;
  /** YYYY-MM-DD of the last day the discounted featured shop item was bought
   * (the weekly featured deal is limited to one purchase per week). */
  featuredDealLastPurchase: string | null;
  /** Bundle ids already bought. A bundle is a one-time starter offer, so it is
   *  retired from the shop once purchased rather than resold. */
  purchasedBundleIds: string[];
  guaranteedShinyPending: boolean;
  pokeEggs: PokeEgg[];
  megaTrophies: { eventId: string; name: string; pokeId: number; claimedAt: string }[];
  claimedMegaRewards: string[];
  pokemon: PokeEntry | null;
  /** Rolled ability id (one of the partner's primary-type trio); null = legacy default. */
  abilityId: AbilityId | null;
  /** Highest WHATS_NEW.version the user has dismissed. */
  lastSeenWhatsNew: number;
  markWhatsNewSeen: (version: number) => void;

  /** Optimistic-concurrency version last confirmed written to save-sync (0 =
   * never pushed). Used as `baseVersion` on the next push; see store-sync.ts. */
  serverSaveVersion: number;
  setServerSaveVersion: (v: number) => void;

  // progression
  level: number;
  peakLevel: number;
  xp: number;
  coins: number;
  stats: PlayerStats;
  inventory: Record<ItemId, number>;
  /** Bag expansions bought so far. Capacity is derived (bagCapacity()), not
   *  stored, so the base/step numbers stay in one place. */
  bagUpgrades: number;
  /** Rewards that did not fit in the bag, HELD until the player resolves each
   *  one (move to bag / 50% refund / forfeit). Berries never appear here. */
  pendingBagOverflow: Array<{ id: ItemId; qty: number }>;
  itemCooldowns: Partial<Record<ItemId, number>>; // sets-remaining cooldown

  // battle ephemeral state
  inBattle: boolean;
  battleScreenActive: boolean;
  /** How many full-screen surfaces currently want the bottom nav gone. Read
   *  `battleScreenActive` instead; this is the bookkeeping behind it. */
  fullScreenClaims: number;
  setsThisBattle: number;
  usedThisBattle: Partial<Record<ItemId, boolean>>;
  xAttackActive: boolean;
  scopeRevealedThisBattle: boolean;
  amuletCoinActive: boolean;
  expCharmActive: boolean;
  luckyPunchActive: boolean;
  starPieceActive: boolean;
  choiceSpecsActive: boolean;
  /** True once ANY item (auto or manual) has been used this battle — tracked
   * specifically so Choice Specs can enforce "must be the only item used". */
  anyItemUsedThisBattle: boolean;
  /** Total items activated this battle (manual + auto-triggered combined),
   * capped at MAX_ITEMS_PER_BATTLE so items can't be spammed/stacked. */
  itemsUsedThisBattleCount: number;
  bonusTimeThisBattle: number;

  // ── Shared status system (Solo + Nearby-Battle PvP) — ephemeral ──────────
  /** Status conditions on the local player. Ephemeral; never persisted. */
  battleStatuses: ActiveStatus[];
  /** Status conditions on the live opponent (Nearby Battle only). Ephemeral. */
  opponentStatuses: ActiveStatus[];

  // ── Nearby-Battle PvP stat stages (self + opponent) — ephemeral ──────────
  myStages: PvpStatStages;
  oppStages: PvpStatStages;

  // ── Persisted PvP flags ──────────────────────────────────────────────────
  /** Has the one-time starter Lum Berry been granted (first Nearby Battle entry)? */
  starterPvpBerryGranted: boolean;
  /** Has the player ever entered Nearby Battle (gates the starter-berry grant)? */
  hasEnteredNearbyBattle: boolean;
  luckyEggExpiresAt: number;
  bigNuggetExpiresAt: number;
  /**
   * Rewards from a level-up not yet celebrated on the dedicated Level Up
   * screen. Deliberately transient (not persisted, not reset by a battle
   * remount/rematch — see mergePendingLevelUp) so leveling up mid-rematch
   * chain doesn't lose the celebration; it's shown once the player returns
   * to the battle hub. The underlying coins/items/egg are already granted
   * the instant the level-up happens — this only tracks what to display.
   */
  pendingLevelUp: LevelUpRewards | null;
  mergePendingLevelUp: (rewards: LevelUpRewards) => void;
  clearPendingLevelUp: () => void;
  luckyEggUsedWeek: number;
  focusBandUsedWeek: number;
  assaultVestUsedWeek: number;
  kingsRockUsedWeek: number;
  leftoversUsedWeek: number;
  metronomeUsedWeek: number;
  autoItems: Partial<Record<ItemId, boolean>>;
  /** 17.3: the bag item shown as a one-tap chip beside the battle bag button. */
  starredItem: ItemId | null;
  whosThatHourKey: number;
  whosThatActiveRound: WhosThatRound | null;
  whosThatRoundHourKey: number | null;

  // question history (per-device)
  seenQuestionHashes: string[];
  seenQuestions: string[];
  seenCuratedIds: string[];
  /**
   * The last ADAPTIVE_WINDOW answers as 1/0, oldest first. Feeds the adaptive
   * difficulty shift — lifetime accuracy stops moving and cannot notice that
   * someone has started struggling.
   */
  recentAnswers: number[];

  // achievements / progression flags
  flags: string[];
  /** Achievement ids whose reward has been collected (see achievement-rewards.ts). */
  claimedAchievements: string[];
  /** Pokédex completion milestones already collected, as `"<gen>:<pct>"` keys
   *  (see dex-rewards.ts). Generation-scoped, so filling Johto pays its own
   *  ladder rather than arriving pre-claimed off Kanto. */
  claimedDexRewards: string[];

  // daily challenge
  dailyResult: DailyResult | null;

  // battle log (cap 20)
  battleLog: BattleLogEntry[];

  // Battle Arena stats + set-of-5 win rewards
  arenaStats: ArenaStats;

  // pokédex
  pokedex: Record<number, PokedexEntry>;
  defeatedEliteRegions: string[];
  defeatedElites: string[];

  // ability codex (Phase 2)
  abilityCodex: string[];

  // Phase 3: per-partner Training Points
  trainingPoints: Record<number, number>;
  /**
   * TP SPENT per Pokémon, which is what makes the damage multiplier read off
   * LIFETIME earnings rather than the current balance (owner ruling
   * 2026-08-17). Evolution is the only spender, and it used to knock a maxed
   * partner from ×1.20 back to ×1.00 — the game punishing you for the thing it
   * was asking you to do.
   *
   * Spent, not earned: `trainingPoints` is also written by the SERVER
   * (save-sync, daily-run and mega-reward-claim all fold TP grants into the
   * save), so a client-maintained "earned" total would silently miss every
   * grant that arrived from an Edge Function. Balance + spent reconstructs the
   * lifetime figure no matter who did the granting — see `lifetimeTp`.
   */
  trainingPointsSpent: Record<number, number>;

  // Phase 4: Weekly League
  weeklyLeague: WeeklyLeagueState | null;
  gymBadges: string[];
  /** Streak Freezes held, 0 to MAX_STREAK_FREEZES (Paul 2026-11-28). */
  streakFreezes: number;
  /** UTC days (YYYY-MM-DD) a freeze covered. */
  frozenDays: string[];
  /** Days just covered, for the one-time Streak frozen sheet; null once seen. */
  freezeNotice: string[] | null;
  /** What the last new badge also gave: a freeze, or coins when 2 were already held. */
  lastBadgeGift: "freeze" | "coins" | null;
  weeklyLeagueHistory: WeeklyLeagueAttempt[];
  /** Where the player is on the Home route (lib/route.ts). Its gym is the Weekly League. */
  route: RouteState;
  /** Each other region's place on its own route, kept while you battle elsewhere. */
  routeSaved: Record<number, Omit<RouteState, "region">>;
  /** Gym Rematch: the highest rematch level (1-3) each Gym Leader (by id) has been beaten at. */
  rematchStars: Record<string, number>;
  /** Wild battles since the last wild Legendary (the Legend Radar raises its chance). */
  legendRadar: number;
  /** Regions (ROUTE_REGIONS index) whose End Credits have played. */
  creditsSeen: number[];
  /** memoryRouteKey of the route whose one Memory Match try is spent. */
  memoryMatchRoute: string | null;

  // preferences
  darkMode: boolean;
  reducedMotion: boolean;

  // actions
  setOnboarded: (
    name: string,
    pokemon: PokeEntry,
    trainerSprite: string,
    abilityId?: AbilityId,
  ) => void;
  setFriendCode: (code: string) => void;
  recordEngageDismiss: () => void;
  markFacebookPromoSeen: () => void;
  recordPushPrompt: (outcome: "soft-declined" | "asked") => void;
  setNameReconciled: (v: boolean) => void;
  setNeedsNameReclaim: (v: boolean) => void;
  setEngageShownThisSession: (v: boolean) => void;
  /** Takes this open's one pop-up slot; false if another pop-up already has it. */
  claimPopup: (kind: "install" | "carousel") => boolean;
  settleInstall: () => void;
  setWhosThatRound: (round: WhosThatRound, hourKey: number) => void;
  clearWhosThatRound: () => void;

  claimDailyGift: () => {
    itemId: ItemId;
    qty: number;
    day: number;
    shiny: boolean;
    /** The streak survived a missed day because the weekly freeze absorbed it. */
    usedFreeze: boolean;
    /** Welcome-back coins granted alongside the gift; 0 for a regular claim. */
    comebackCoins: number;
  } | null;
  consumeGuaranteedShiny: () => void;
  grantPokeEgg: (n?: number, source?: EggSource) => void;
  claimMegaChampion: (eventId: string, name: string, pokeId: number) => boolean;
  /** Hatches a specific egg (must be at/above its required progress). Returns
   * false if the egg doesn't exist or isn't ready yet. */
  hatchPokeEgg: (eggId: string) => boolean;
  markMegaRewardClaimed: (eventId: string) => void;
  /** Play without a name. `partner`/`abilityId` come from the first-session
   *  partner picker; without them a random starter is rolled. */
  startGuestSession: (partner?: PokeEntry, abilityId?: AbilityId) => void;

  reset: () => void;
  setName: (name: string) => void;
  setPokemon: (p: PokeEntry) => void;
  setTrainerSprite: (id: string) => void;
  /** Equip an owned backdrop. Silently ignores one that is not owned. */
  setVersusBackdropId: (id: string) => void;
  /** Spend coins + banked battles on a backdrop, and equip it. Returns why
   *  it failed rather than throwing, so the caller can say which half is short. */
  buyVersusBackdrop: (
    id: string,
  ) => { ok: true } | { ok: false; reason: "owned" | "coins" | "battles" | "unknown" };
  markQuestionsSeen: (texts: string[]) => void;
  markCuratedSeen: (ids: string[]) => void;

  buyItem: (id: ItemId, cost: number) => boolean;
  /** One purchase, several items. False if unknown, unaffordable, or the whole
   *  bundle will not fit — a bundle never delivers partially. */
  buyBundle: (bundleId: string) => boolean;
  /** Record that today's discounted featured shop item was purchased (caps it
   * at one purchase per day). */
  markFeaturedDealPurchased: () => void;
  useItem: (id: ItemId) => boolean;
  tryAutoFocusBand: () => boolean;
  tryAutoQuickClaw: () => boolean;
  tryAutoAssaultVest: () => boolean;
  tryAutoRevive: () => boolean;
  tryAutoOranBerry: () => boolean;
  tryAutoSilkScarf: () => boolean;
  tryAutoKingsRock: () => boolean;
  tryAutoLeftovers: () => boolean;
  tryAutoMetronome: () => boolean;
  toggleAutoItem: (id: ItemId) => void;
  setStarredItem: (id: ItemId | null) => void;
  /** Adds items. A NEGATIVE qty spends them instead (Mega Raid consumes through
   *  this action), and only a positive delta is subject to bag capacity. */
  grantItem: (id: ItemId, qty?: number) => void;
  /** Throws items away to make room. No coin refund by design. */
  discardItem: (id: ItemId, qty?: number) => boolean;
  /** Moves a held overflow entry into the bag, as far as space allows. */
  claimOverflow: (id: ItemId) => boolean;
  /** Abandons a held entry for half its shop price. Returns coins paid. */
  refundOverflow: (id: ItemId) => number;
  /** Abandons a held entry for nothing. */
  forfeitOverflow: (id: ItemId) => boolean;
  /** Buys the next bag expansion at bagUpgradePrice(), then pulls in whatever
   *  the new room can hold. */
  purchaseBagUpgrade: () => boolean;
  consumeWhosThat: () => void;

  startBattle: () => void;
  endBattle: (won: boolean, xpGained: number) => void;
  abortBattle: () => void;
  setBattleScreenActive: (v: boolean) => void;
  recordAnswer: (correct: boolean, timeMs: number, streak: number) => void;
  completeSet: () => void;
  consumeXAttack: () => void;
  consumeScope: () => void;

  // ── Shared status actions ────────────────────────────────────────────────
  /** Apply/refresh a status. Enforces the global stacking rule: one major
   * status at a time (a new major replaces an old one); Confusion is the sole
   * volatile and coexists with any major. */
  applyBattleStatus: (status: ActiveStatus, target?: StatusTarget) => void;
  /** Tick one cure off a status. Returns true if this tick cleared it. */
  tickBattleStatusCure: (kind: StatusKind, target?: StatusTarget) => boolean;
  clearBattleStatus: (kind: StatusKind, target?: StatusTarget) => void;
  clearAllBattleStatuses: (target?: StatusTarget) => void;

  // ── Nearby-Battle PvP stat-stage actions ─────────────────────────────────
  /** Adjust a stat stage (clamped to −3..+3). `who` = whose stats to change. */
  bumpPvpStage: (who: StatusTarget, stat: PvpStat, delta: number) => void;
  resetPvpStages: () => void;
  /** Marks Nearby Battle as entered. Returns true the first time (so the caller
   * can grant the one-time starter Lum Berry). */
  markNearbyBattleEntered: () => boolean;
  addXp: (amount: number) => void;
  addCoins: (n: number) => void;
  raiseFlag: (name: string) => void;
  markAchievementClaimed: (id: string) => void;
  /** Records a Pokédex completion milestone as collected. Key from
   *  `dexRewardKey` — grant through `claimDexReward`, not this directly. */
  markDexRewardClaimed: (key: string) => void;
  recordDaily: (r: DailyResult) => void;
  pushBattleLog: (e: BattleLogEntry) => void;
  /** Records one Arena battle's outcome into `arenaStats` (mode counters, win
   * streak, berries, set-of-5 progress) — auto-granting any unclaimed but
   * unlocked set rewards before rolling over to a fresh set. */
  recordArenaBattle: (args: { won: boolean; isBot: boolean; berries: ItemId[] }) => void;
  /** Claims the Arena set-of-5 reward at `slot` (0-4). Returns the grant
   * descriptor for toasting, or null if the slot isn't unlocked/already
   * claimed/out of range. */
  claimArenaReward: (slot: number) => { text: string } | null;
  recordPokedexCapture: (pokemonId: number, isShiny: boolean) => void;
  /** Register an encounter without a capture: creates a seen-only entry, and
   *  never downgrades one that is already caught. */
  recordPokedexSeen: (pokemonId: number) => void;
  markEliteDefeated: (memberId: string, region: string, regionDone: boolean) => void;
  registerAbilityTriggered: (abilityId: string) => void;

  // Phase 3 actions
  addTrainingPoints: (pokemonId: number, amount: number) => void;
  spendTrainingPoints: (pokemonId: number, amount: number) => boolean;
  getPartnerTp: (pokemonId: number) => number;
  evolvePartner: (toPokemon: PokeEntry) => boolean;

  // Phase 4: Weekly League actions
  initWeeklyLeague: () => void;
  startWeeklyLeagueAttempt: () => void;
  recordWeeklyLeagueResult: (won: boolean) => void;
  /** On app open: cover missed days with held freezes when they can save the streak. */
  applyStreakFreezes: () => void;
  clearFreezeNotice: () => void;
  /** A trainer stop on the route was beaten. */
  /** A route battle won: a stop advances the route; a trainer win with no stop reopens a lost gym. */
  recordRouteStopWin: (stop: number | null, kind: "wild" | "trainer") => void;
  /** This route's Who's That round was played (caught or fled). */
  markRouteWhos: () => void;
  /** One Pokédle guess (a Pokédex id) on this route. */
  addPokedleGuess: (id: number) => void;
  /** This route's Pokédle is finished, solved or not. */
  markRouteDle: () => void;
  /** Switch to another region's route (Figma 6.2), keeping every region's place. */
  chooseRegion: (region: number) => void;
  /** A wild route battle was rolled: `legend` resets the radar, otherwise it climbs by one. */
  tickLegendRadar: (legend: boolean) => void;
  /** The region's End Credits have played. */
  markCreditsSeen: (region: number) => void;
  /** Spends this route's Memory Match try. */
  markMemoryMatchPlayed: (routeKey: string) => void;

  // preferences actions
  setDarkMode: (v: boolean) => void;
  setReducedMotion: (v: boolean) => void;
}
