import { pageHead } from "@/lib/seo";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useGameStore } from "@/lib/store";
import { useStoreHydrated } from "@/lib/store-hydration";
import { whosReadyAt, ROUTE_REGIONS, REMATCH, battleKind, gymTown, nextStep, rollWildLegend } from "@/lib/route";
import { isCaught } from "@/lib/pokedex";
import { BattleScreen, type Trivia } from "@/components/battle-screen";
import { fetchBattleQuestions, fetchEliteQuestions, fetchDailyChallenge } from "@/lib/api/trivia";
import { playBgm } from "@/lib/audio";
import { ApiError } from "@/lib/api/client";
import { MegaRaidScreen } from "@/components/mega/MegaRaidScreen";
import { MegaLeaderboard } from "@/components/mega/MegaLeaderboard";
import { MegaIntro } from "@/components/mega/MegaIntro";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { NaSheet } from "@/components/na/sheet";
import { NaGlossIcon } from "@/components/na/gloss-icon";
import { NaIcon } from "@/components/na/icon";
import { RouteHome } from "@/components/route-home";
import { EliteChallenge } from "@/components/elite-challenge";
import { LevelUpScreen } from "@/components/level-up-screen";

import {
  fetchActiveMegaEvent,
  MEGA_MAX_ATTEMPTS,
  MEGA_WIN_CORRECT,
  type MegaEvent,
} from "@/lib/mega/schedule";
import { ensureMegaQuestions } from "@/lib/mega/questions";
import { WHATS_NEW } from "@/lib/whats-new";
import { FACEBOOK_PAGE_NAME, FACEBOOK_PAGE_URL } from "@/lib/social-links";
import { fetchMegaLeaderboard, getMyMegaRun, getMegaAttempts } from "@/lib/mega/runs";
import { nextPendingElite, type EliteMember } from "@/lib/elite-four";
import { findGymLeader, type GymLeader } from "@/lib/gym-leaders";
import { syncActivity } from "@/lib/social";
import { NaLoading } from "@/components/na/loading";
import { haptic } from "@/lib/haptics";
import { FitSprite, FittedTrainer } from "@/components/na/battle";
import { NaButton } from "@/components/na/button";

const ENGAGE_DELAY_MS = 10000; // safety cap: show carousel by now even if mega data never resolves

/**
 * The screen a mode card hands you to while its questions are fetched.
 *
 * It exists so the press has somewhere to go. Without it the player stays on
 * the hub for the length of a network round trip, and a card that highlights
 * but doesn't navigate reads as a tap that missed — the usual response is to
 * tap it again. Naming the mode also means the wait is legible: you can see
 * which card you actually hit.
 *
 * It claims `battleScreenActive` for the same reason the battle and daily
 * screens do: this is a full-screen takeover, and the floating nav docking over
 * the bottom of it both breaks the takeover and offers a tab to escape to
 * mid-fetch. Clearing on unmount covers the error path too — if the fetch
 * fails and we fall back to the hub, the nav comes back with it.
 */
function ModePrep({ label }: { label: string }) {
  // Night, like the battle it leads into (the old cream card flashed between two dark screens).
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [setBattleScreenActive]);
  return (
    <NaLoading label={label} />
  );
}

export const Route = createFileRoute("/battle")({
  head: () => pageHead("/battle"),
  component: BattlePage,
  validateSearch: (s: Record<string, unknown>) => ({
    autostart: s.autostart ? 1 : 0,
    mega: s.mega ? 1 : 0,
    mode: s.mode === "daily" ? "daily" : "battle",
  }),
});

function BattlePage() {
  const hasOnboarded = useGameStore((s) => s.hasOnboarded);
  const hydrated = useStoreHydrated();
  const level = useGameStore((s) => s.level);
  const peakLevel = useGameStore((s) => s.peakLevel);
  const defeatedElites = useGameStore((s) => s.defeatedElites);
  const gymBadges = useGameStore((s) => s.gymBadges);
  const freezeNotice = useGameStore((s) => s.freezeNotice);
  const streakFreezes = useGameStore((s) => s.streakFreezes);
  const clearFreezeNotice = useGameStore((s) => s.clearFreezeNotice);
  const seenHashes = useGameStore((s) => s.seenQuestionHashes);
  const seenQuestions = useGameStore((s) => s.seenQuestions);
  const seenCuratedIds = useGameStore((s) => s.seenCuratedIds);
  const markQuestionsSeen = useGameStore((s) => s.markQuestionsSeen);
  const markCuratedSeen = useGameStore((s) => s.markCuratedSeen);
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [phase, setPhase] = useState<
    "home" | "loading" | "fighting" | "daily" | "elite" | "weekly" | "mega" | "megaIntro" | "megaLeaderboard"
  >("home");
  // Which mode card was pressed, or null for a plain Start Battle.
  //
  // Pressing Daily Quest used to leave the player on Home watching the card
  // pulse while the questions were fetched, which reads as a tap that didn't
  // register rather than as a screen that is on its way. This drives a
  // full-screen prep view so the press moves you off Home immediately and the
  // loading happens after the transition, not in front of it.
  const [prepping, setPrepping] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Trivia[]>([]);
  const [eliteOpponent, setEliteOpponent] = useState<EliteMember | null>(null);
  const [weeklyOpponent, setWeeklyOpponent] = useState<GymLeader | null>(null);
  /** This route battle's wild Legendary, if the roll made it one. */
  const [legendId, setLegendId] = useState<number | null>(null);
  const [megaEvent, setMegaEvent] = useState<MegaEvent | null>(null);
  const [megaAttemptsLeft, setMegaAttemptsLeft] = useState(MEGA_MAX_ATTEMPTS);
  const [activeMega, setActiveMega] = useState<MegaEvent | null>(null);
  const [megaStats, setMegaStats] = useState<{
    rank: number;
    total: number;
    attempts: number;
    won: boolean;
  } | null>(null);
  const [battleKey, setBattleKey] = useState(0);

  const autoStartedRef = useRef(false);
  const megaAutoStartedRef = useRef(false);
  const dailyResult = useGameStore((s) => s.dailyResult);
  const today = new Date().toISOString().slice(0, 10);
  const dailyDone = dailyResult?.date === today;
  const whosThatHourKey = useGameStore((s) => s.whosThatHourKey);
  const pendingLevelUp = useGameStore((s) => s.pendingLevelUp);
  const homeOverlayOpen = useGameStore((s) => s.battleScreenActive);
  const clearPendingLevelUp = useGameStore((s) => s.clearPendingLevelUp);
  const engageDismissCount = useGameStore((s) => s.engageDismissCount);
  const lastSeenWhatsNew = useGameStore((s) => s.lastSeenWhatsNew);
  const markWhatsNewSeen = useGameStore((s) => s.markWhatsNewSeen);
  const facebookPromoDate = useGameStore((s) => s.facebookPromoDate);
  const markFacebookPromoSeen = useGameStore((s) => s.markFacebookPromoSeen);
  const engageDismissDate = useGameStore((s) => s.engageDismissDate);
  const recordEngageDismiss = useGameStore((s) => s.recordEngageDismiss);
  const engageShownThisSession = useGameStore((s) => s.engageShownThisSession);
  const setEngageShownThisSession = useGameStore((s) => s.setEngageShownThisSession);
  const installSettled = useGameStore((s) => s.installSettled);
  const popupOwner = useGameStore((s) => s.popupOwner);
  const [engageCards, setEngageCards] = useState<Array<{
    kind: "whatsnew" | "daily" | "weekly" | "whosthat" | "mega" | "megaleaderboard" | "facebook";
    title: string;
    desc: string;
    chip: string;
    cta: string;
    onPlay: () => void;
    heroSrc?: string;
    heroPokeId?: number;
  }> | null>(null);
  const [engageActive, setEngageActive] = useState(0);
  const engageShownRef = useRef(false);
  const [engageDelayPassed, setEngageDelayPassed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setEngageDelayPassed(true), ENGAGE_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  const weeklyLeague = useGameStore((s) => s.weeklyLeague);
  const initWeeklyLeague = useGameStore((s) => s.initWeeklyLeague);
  const startWeeklyLeagueAttempt = useGameStore((s) => s.startWeeklyLeagueAttempt);
  const recordWeeklyLeagueResult = useGameStore((s) => s.recordWeeklyLeagueResult);

  const pendingElite = nextPendingElite(peakLevel, defeatedElites);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  // 14.3: the load that failed, to run again from the No connection sheet.
  const [offlineRetry, setOfflineRetry] = useState<null | (() => void)>(null);
  const eliteTakeover = !!pendingElite && phase !== "elite";
  // 13.1 as a blocker (Paul 2026-11-28): a live raid, 2+ gym badges, no try yet. Elite Four goes first.
  const megaBlocks =
    !pendingElite && phase === "home" && !!activeMega && megaStats !== null && megaStats.attempts === 0 && gymBadges.length >= 2;

  // Background music per battle phase / mode. Keyed on `phase` (NOT level):
  // winning awards XP which can change `level` mid-battle — re-running this
  // would restart the battle BGM over the win/lose result music that
  // playBattleResult() just started. While the Elite Four takeover screen is
  // up, play the Elite Four Intro instead of the hub BGM.
  useEffect(() => {
    if (eliteTakeover) {
      playBgm("elite_intro");
      return;
    }
    switch (phase) {
      case "fighting":
        // A wild Legendary gets the raid's music.
        playBgm(legendId ? "mega" : "battle_regular");
        break;
      case "daily":
        playBgm("daily");
        break;
      case "elite":
        playBgm("battle_elite");
        break;
      case "weekly":
        playBgm("weekly_league");
        break;
      case "mega":
      case "megaIntro":
        playBgm("mega");
        break;
      case "megaLeaderboard":
        playBgm("leaderboard");
        break;
      default:
        playBgm("home", { level });
    }
    // battleKey too: Next battle from the victory screen stays in "fighting" (no loading phase since
    // 30 Nov), so without it the win music kept playing over the new battle (Paul 2026-12-01).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, eliteTakeover, battleKey, legendId]);

  // Keep the battle-hub band in sync with the player's level, but only while on
  // the hub (never during a battle or the elite takeover) so it can't override
  // the active track.
  useEffect(() => {
    const inBattle =
      phase === "fighting" ||
      phase === "daily" ||
      phase === "elite" ||
      phase === "weekly" ||
      phase === "mega" ||
      phase === "megaIntro" ||
      phase === "megaLeaderboard";
    if (!inBattle && !eliteTakeover) playBgm("home", { level });
  }, [level, phase, eliteTakeover]);

  useEffect(() => {
    initWeeklyLeague();
  }, [initWeeklyLeague]);

  // The prep view only exists for the duration of a load. Clearing it from the
  // phase itself rather than from each start function means no error path can
  // leave a "Preparing Daily Quest" banner stranded over the hub.
  useEffect(() => {
    if (phase !== "loading") setPrepping(null);
  }, [phase]);

  const loadMegaStats = useCallback(async () => {
    // A failed lookup reads as "no raid" so the Home stop greys out instead of checking forever.
    const ev = await fetchActiveMegaEvent().catch(() => null);
    if (!ev) {
      setActiveMega(null);
      setMegaStats({ rank: 0, total: 0, attempts: 0, won: false });
      return;
    }
    try {
      const [board, mineRun] = await Promise.all([
        fetchMegaLeaderboard(ev.id, 500),
        getMyMegaRun(ev.id),
      ]);
      const total = board.length;
      const rank = mineRun ? board.findIndex((r) => r.user_id === mineRun.user_id) + 1 : 0;
      const attempts = mineRun?.attempts ?? 0;
      const won = !!mineRun && mineRun.correct >= MEGA_WIN_CORRECT;
      setActiveMega(ev);
      setMegaStats({ rank, total, attempts, won });
    } catch {
      setActiveMega(ev);
      setMegaStats({ rank: 0, total: 0, attempts: 0, won: false });
    }
  }, []);

  useEffect(() => {
    void loadMegaStats();
  }, [loadMegaStats]);

  const prevPhaseRef = useRef(phase);
  useEffect(() => {
    const prev = prevPhaseRef.current;
    if (phase === "home" && (prev === "mega" || prev === "megaLeaderboard")) {
      void loadMegaStats();
    }
    prevPhaseRef.current = phase;
  }, [phase, loadMegaStats]);

  // Hide the persistent bottom nav while a Mega Raid or its end screens are on-screen,
  // so the nav pill can't overlay raid action buttons or be tapped by accident.
  useEffect(() => {
    const inMega = phase === "mega" || phase === "megaIntro" || phase === "megaLeaderboard";
    if (!inMega) return;
    const { setBattleScreenActive } = useGameStore.getState();
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [phase]);

  // On mount: if a weekly battle was left in_progress (app closed mid-fight), count it as loss
  useEffect(() => {
    if (useGameStore.getState().weeklyLeague?.status === "in_progress") {
      recordWeeklyLeagueResult(false);
      toast.error("Your last gym battle was left early, so it counted as a loss.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (hydrated && !hasOnboarded) navigate({ to: "/" });
  }, [hydrated, hasOnboarded, navigate]);

  useEffect(() => {
    if (hasOnboarded && search.autostart === 1 && !autoStartedRef.current && phase === "home") {
      autoStartedRef.current = true;
      startBattle(); // straight to the battle (1.2 → 3.1): the render below shows Preparing, never Home
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasOnboarded, search.autostart, phase]);

  useEffect(() => {
    if (hasOnboarded && search.mega === 1 && !megaAutoStartedRef.current && phase === "home") {
      megaAutoStartedRef.current = true;
      // From the Arena's Mega Raid card: the rules first (13.1), then Start raid.
      void openMegaIntro();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasOnboarded, search.mega, phase]);

  async function startBattle() {
    if (pendingElite) {
      toast.error(`${pendingElite.name} blocks the way! Defeat them first.`);
      return;
    }
    const st = useGameStore.getState();
    if (st.route.mastered) return;
    // A wild battle can turn out to be one of the region's Legendaries (Paul 2026-12-02).
    const kind = battleKind(st.route, whosReadyAt(st.whosThatHourKey));
    let legend: number | null = null;
    if (kind === "wild") {
      legend = rollWildLegend(st.route.region, (id) => isCaught(st.pokedex[id]), st.legendRadar);
      st.tickLegendRadar(legend !== null);
    }
    setLegendId(legend);
    // Straight to the battle (Paul 2026-11-30): the intro plays while the questions load behind it.
    setQuestions([]);
    setPhase("fighting");
    try {
      const data = await fetchBattleQuestions({
        // Route battles (Paul, 2026-11-28): wild Pokémon ask easy questions, trainers medium to
        // hard, both from the route's region first (topped up from anywhere when it runs short).
        // A wild Legendary asks one step harder.
        difficulties: kind === "wild" ? (legend ? ["medium"] : ["easy"]) : ["medium", "hard"],
        regions: [ROUTE_REGIONS[useGameStore.getState().route.region]],
        seenHashes,
        seenSamples: seenQuestions.slice(-80),
        excludeIds: seenCuratedIds,
        flowSeed: Math.floor(Math.random() * 1_000_000),
      });
      if (!data.questions || data.questions.length < 5) {
        toast.error("Couldn't prepare battle. Try again.");
        backHome();
        return;
      }
      markQuestionsSeen(data.questions.map((q) => q.question));
      markCuratedSeen(data.servedIds ?? []);
      setQuestions(data.questions);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        toast.error("Lots of trainers are battling right now. Try again in a moment!");
        backHome();
        return;
      }
      if (e instanceof ApiError && e.status === 402) {
        toast.error("Battles are taking a short break. Try again soon!");
        backHome();
        return;
      }
      console.error(e);
      backHome();
      setOfflineRetry(() => () => void startBattle());
    }
  }

  async function startElite() {
    if (!pendingElite) return;
    setPhase("loading");
    try {
      const data = await fetchEliteQuestions({
        type: pendingElite.type,
        memberName: `${pendingElite.title} ${pendingElite.name}`,
        difficultyTiers: ["hard", "expert"],
        curatedTarget: 36,
        aiCount: 4,
        seenHashes,
        seenSamples: seenQuestions.slice(-80),
        flowSeed: Math.floor(Math.random() * 1_000_000),
      });
      if (!data.questions?.length) {
        toast.error("Couldn't prepare Elite battle.");
        setPhase("home");
        return;
      }
      markQuestionsSeen(data.questions.map((q) => q.question));
      setEliteOpponent(pendingElite);
      setQuestions(data.questions);
        setPhase("elite");
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        toast.error("Lots of trainers are battling right now. Try again in a moment!");
        setPhase("home");
        return;
      }
      if (e instanceof ApiError && e.status === 402) {
        toast.error("Battles are taking a short break. Try again soon!");
        setPhase("home");
        return;
      }
      console.error(e);
      setPhase("home");
      setOfflineRetry(() => () => void startElite());
    }
  }

  async function startDaily() {
    if (dailyDone) return;
    // Straight to the Daily intro; its Start waits for the questions.
    setQuestions([]);
    setPhase("daily");
    try {
      const data = await fetchDailyChallenge();
      if (!data.questions?.length) {
        toast.error("Daily challenge unavailable. Try again later.");
        backHome();
        return;
      }
      markQuestionsSeen(data.questions.map((q) => q.question));
      setQuestions(data.questions);
    } catch (e) {
      console.error(e);
      backHome();
      setOfflineRetry(() => () => void startDaily());
    }
  }

  async function startWeekly() {
    if (!weeklyLeague) return;
    // No weekly schedule (Paul, 2026-11-28): the gym opens whenever the route reaches it.
    if (nextStep(useGameStore.getState().route, dailyDone, whosReadyAt(useGameStore.getState().whosThatHourKey)).kind !== "gym") return;
    const leader = findGymLeader(weeklyLeague.gymLeaderId);
    if (!leader) return;
    // Straight to the gym leader (who waits for your tap); the attempt is only counted once questions are in.
    setQuestions([]);
    setWeeklyOpponent(leader);
    setPhase("weekly");
    try {
      const tier = useGameStore.getState().route.rematch;
      const data = await fetchEliteQuestions({
        type: leader.type,
        memberName: `Gym Leader ${leader.name}`,
        difficultyTiers: tier ? REMATCH[tier].tiers : ["hard"],
        curatedTarget: 26,
        aiCount: 4,
        seenHashes,
        seenSamples: seenQuestions.slice(-80),
        flowSeed: Math.floor(Math.random() * 1_000_000),
      });
      if (!data.questions?.length) {
        toast.error("Couldn't prepare the gym battle.");
        backHome();
        return;
      }
      markQuestionsSeen(data.questions.map((q) => q.question));
      startWeeklyLeagueAttempt();
      void syncActivity("last_weekly_attempt");
      setQuestions(data.questions);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        toast.error("Lots of trainers are battling right now. Try again in a moment!");
        backHome();
        return;
      }
      if (e instanceof ApiError && e.status === 402) {
        toast.error("Battles are taking a short break. Try again soon!");
        backHome();
        return;
      }
      console.error(e);
      backHome();
      setOfflineRetry(() => () => void startWeekly());
    }
  }

  async function startMega() {
    setPrepping("Mega Raid");
    setPhase("loading");
    try {
      const ev = await fetchActiveMegaEvent();
      if (!ev) {
        toast.error("No Mega Raid is active right now.");
        setPhase("home");
        return;
      }
      const used = await getMegaAttempts(ev.id);
      if (used >= MEGA_MAX_ATTEMPTS) {
        toast.error("You've used all your Mega Raid attempts for this event.");
        setPhase("home");
        return;
      }
      const qs = await ensureMegaQuestions(ev);
      if (!qs.length) {
        toast.error("Mega Raid questions aren't ready yet. Try again soon.");
        setPhase("home");
        return;
      }
      setMegaEvent(ev);
      setQuestions(qs);
      setBattleKey((k) => k + 1);
      setPhase("mega");
    } catch (e) {
      console.error(e);
      setPhase("home");
      setOfflineRetry(() => () => void startMega());
    }
  }

  /** Home's Mega Raid stop opens the 13.1 intro first; its Start raid calls startMega. */
  async function openMegaIntro() {
    setPrepping("Mega Raid");
    setPhase("loading");
    try {
      const ev = await fetchActiveMegaEvent();
      if (!ev) {
        toast.error("No Mega Raid is active right now.");
        setPhase("home");
        return;
      }
      setMegaAttemptsLeft(Math.max(0, MEGA_MAX_ATTEMPTS - (await getMegaAttempts(ev.id))));
      setMegaEvent(ev);
      setPhase("megaIntro");
    } catch (e) {
      console.error(e);
      setPhase("home");
      setOfflineRetry(() => () => void openMegaIntro());
    }
  }

  async function openMegaLeaderboard() {
    const ev = megaEvent ?? (await fetchActiveMegaEvent());
    if (!ev) {
      toast.error("No Mega Raid leaderboard yet.");
      return;
    }
    setMegaEvent(ev);
    setPhase("megaLeaderboard");
  }

  /**
   * Leaves the app for the Facebook page. `noopener,noreferrer` so the opened tab
   * gets neither a handle back to this window nor a referrer — same treatment as
   * Profile's Community link.
   *
   * Kept as a callback rather than an <a> because the carousel's CTA is one
   * shared button for every card kind; this still runs inside the real click, so
   * it is not treated as an unrequested popup.
   */
  const openFacebookPage = useCallback(() => {
    window.open(FACEBOOK_PAGE_URL, "_blank", "noopener,noreferrer");
  }, []);

  /** A battle screen that opened before its questions, whose fetch then failed: back to Home, nothing counted. */
  function backHome() {
    setPhase("home");
    setQuestions([]);
    setWeeklyOpponent(null);
    setBattleKey((k) => k + 1);
    useGameStore.getState().abortBattle();
  }

  function exitBattle() {
    setPhase("home");
    setQuestions([]);
    setEliteOpponent(null);
    setWeeklyOpponent(null);
    setBattleKey((k) => k + 1);
    useGameStore.getState().abortBattle();
  }

  /**
   * "Next Battle" / "Rematch" from a result screen: fetch a fresh set of
   * questions and drop straight back into a battle, rather than routing through
   * the hub (owner request 2026-07-26 — the Training screen's Rematch already
   * works this way).
   *
   * The one thing that cannot be skipped is a pending Elite Four challenger:
   * `startBattle` refuses while one is waiting, and re-keying the screen without
   * it changing phase would replay the battle just finished, question for
   * question. Bounce to the hub so the takeover screen gets its turn.
   *
   * A pending level-up is deliberately NOT a reason to bail out. It stays queued
   * in the store, so its screen simply waits until the player does step out —
   * nothing is lost, and the loop keeps going.
   */
  function continueBattling() {
    if (pendingElite) {
      exitBattle();
      return;
    }
    // Next battle follows the route (Paul 2026-11-30): its Who's That, Daily Quest or gym when
    // that is what it asks for next, never an extra battle the route did not show.
    const st = useGameStore.getState();
    const step = nextStep(st.route, st.dailyResult?.date === today, whosReadyAt(st.whosThatHourKey));
    if (step.kind === "whos") {
      exitBattle();
      void navigate({ to: "/whos-that-pokemon" });
      return;
    }
    // The region's route has ended (End Credits on Home).
    if (step.kind === "mastered") {
      exitBattle();
      return;
    }
    setBattleKey((k) => k + 1);
    if (step.kind === "daily") void startDaily();
    else if (step.kind === "gym") void startWeekly();
    else void startBattle();
  }

  /**
   * The same, from an Elite Four result. A loss leaves that challenger pending,
   * so this retries them; a win clears them and hands off to a regular battle
   * (or, if the win crossed another threshold, to the next challenger's takeover
   * screen via `continueBattling`).
   */
  function continueAfterElite() {
    if (pendingElite) {
      setBattleKey((k) => k + 1);
      void startElite();
      return;
    }
    continueBattling();
  }

  // The carousel's buttons call the latest versions; as effect deps these changed every render
  // and re-ran the carousel effect each time.
  const play = useRef({ startDaily, startWeekly, startMega, openMegaLeaderboard });
  play.current = { startDaily, startWeekly, startMega, openMegaLeaderboard };

  useEffect(() => {
    if (!hasOnboarded) return;
    if (engageShownRef.current || engageShownThisSession) return;
    // Not over a Home overlay (the Pokédle, the End Credits): it waits until they close.
    if (phase !== "home" || pendingElite || pendingLevelUp || homeOverlayOpen) return;
    // One pop-up per app open (Figma 2.2): level-up, then the install sheet, then this.
    if (!installSettled && !engageDelayPassed) return;
    if (popupOwner && popupOwner !== "carousel") return;
    const dismissedToday = engageDismissDate === today ? engageDismissCount : 0;
    if (dismissedToday >= 3) return;
    // Never over a Mega Raid blocker: that screen is the one thing to do.
    if (megaBlocks) return;
    const hasMega = !!activeMega && Date.parse(activeMega.endsAt) > Date.now();
    if (megaStats === null && !engageDelayPassed) return;
    const now = Date.now();
    const hourKey = Math.floor(now / 3_600_000);
    const msToNextDay =
      Date.UTC(
        new Date(now).getUTCFullYear(),
        new Date(now).getUTCMonth(),
        new Date(now).getUTCDate() + 1,
      ) - now;
    const dailyClock = `${Math.floor(msToNextDay / 3_600_000)}H ${String(Math.floor((msToNextDay % 3_600_000) / 60_000)).padStart(2, "0")}M`;
    const leader = weeklyLeague ? findGymLeader(weeklyLeague.gymLeaderId) : null;
    const cards: Array<{
      kind: "whatsnew" | "daily" | "weekly" | "whosthat" | "mega" | "megaleaderboard" | "facebook";
      title: string;
      desc: string;
      chip: string;
      cta: string;
      onPlay: () => void;
      heroSrc?: string;
      heroPokeId?: number;
    }> = [];
    // 14.6: a new release's What's New is this open's one pop-up, in place of the carousel.
    if (lastSeenWhatsNew < WHATS_NEW.version) {
      engageShownRef.current = true;
      setWhatsNewOpen(true);
      return;
    }
    const dailyIncluded = !dailyDone;
    if (dailyIncluded) {
      cards.push({
        kind: "daily",
        title: "Daily Quest is ready!",
        desc: "Beat Rotom in 10 fast questions for bonus XP.",
        chip: `RESETS IN ${dailyClock}`,
        cta: "Play Daily Quest",
        onPlay: () => void play.current.startDaily(),
      });
    }
    const weeklyIncluded = !!leader && nextStep(useGameStore.getState().route, dailyDone, whosReadyAt(useGameStore.getState().whosThatHourKey)).kind === "gym";
    if (weeklyIncluded) {
      cards.push({
        kind: "weekly",
        title: `${gymTown(leader)} is open!`,
        desc: `Beat ${leader.name} for the ${leader.badge}!`,
        chip: "ON YOUR ROUTE",
        cta: `Challenge ${leader.name}`,
        onPlay: () => void play.current.startWeekly(),
        heroSrc: leader ? `/trainers/gym/${leader.trainerSpriteId}.png` : undefined,
      });
    }
    const whosThatIncluded = hourKey !== whosThatHourKey;
    if (whosThatIncluded) {
      cards.push({
        kind: "whosthat",
        title: "A new round is live!",
        desc: "Guess the hidden Pokémon to earn rewards.",
        chip: "NEW ROUND EVERY HOUR",
        cta: "Play now",
        onPlay: () => navigate({ to: "/whos-that-pokemon" }),
      });
    }
    if (hasMega && activeMega) {
      const s2 = Math.floor((Date.parse(activeMega.endsAt) - Date.now()) / 1000);
      const dd = Math.floor(s2 / 86400),
        hh = Math.floor((s2 % 86400) / 3600);
      const megaClock = dd > 0 ? `${dd}D ${hh}H` : `${hh}H`;
      const lbCopy =
        megaStats && megaStats.rank > 0
          ? `You're ranked #${megaStats.rank} of ${megaStats.total} by accuracy.`
          : megaStats && megaStats.total > 0
            ? `${megaStats.total} trainers competing — top 3 earn exclusive rewards.`
            : "Be the first to set the pace — top 3 earn exclusive rewards.";
      const attemptsUsed = megaStats?.attempts ?? 0;
      const exhausted = attemptsUsed >= MEGA_MAX_ATTEMPTS;
      // Once the boss is beaten (or tries are used up) stop advertising the
      // raid; the leaderboard card below stays until the event ends.
      const beaten = megaStats?.won ?? false;
      if (!exhausted && !beaten) {
        cards.push({
          kind: "mega",
          title: `${activeMega.name} appeared!`,
          desc: "Outsmart 50 brutal questions — only the sharpest trainer is crowned.",
          chip: `ENDS IN ${megaClock}`,
          cta: "Enter Mega Raid",
          onPlay: () => void play.current.startMega(),
          heroPokeId: activeMega.megaId,
        });
      }
      cards.push({
        kind: "megaleaderboard",
        title: `${activeMega.name} Rankings`,
        desc: lbCopy,
        chip: "LIVE RANKINGS",
        cta: "View Leaderboard",
        onPlay: () => void play.current.openMegaLeaderboard(),
      });
    }
    // Facebook promo, at most once a calendar day. Deliberately LAST: the
    // carousel is headed "Ready to play?" and counts "activities available", so
    // a promo in front of an unplayed Daily Quest would be advertising over the
    // thing the player opened the app for.
    const facebookIncluded = facebookPromoDate !== today;
    if (facebookIncluded) {
      cards.push({
        kind: "facebook",
        title: `Follow ${FACEBOOK_PAGE_NAME}`,
        desc: "News, events and new questions — see what's coming next.",
        chip: "COMMUNITY",
        cta: "Open Facebook",
        onPlay: openFacebookPage,
      });
    }
    if (cards.length > 0) {
      // Marked on DISPLAY, not on tap. Once per day has to mean once the player
      // has had the chance to see it: crediting only a tap would bring the card
      // back every session until they engaged, which is the nagging this gate
      // exists to prevent.
      if (!useGameStore.getState().claimPopup("carousel")) return;
      if (facebookIncluded) markFacebookPromoSeen();
      engageShownRef.current = true;
      setEngageShownThisSession(true);
      setEngageActive(0);
      setEngageCards(cards);
    }
  }, [
    phase,
    pendingElite,
    megaBlocks,
    pendingLevelUp,
    homeOverlayOpen,
    installSettled,
    popupOwner,
    today,
    dailyDone,
    weeklyLeague,
    whosThatHourKey,
    navigate,
    activeMega,
    megaStats,
    engageDelayPassed,
    engageDismissCount,
    engageDismissDate,
    engageShownThisSession,
    setEngageShownThisSession,
    hasOnboarded,
    lastSeenWhatsNew,
    markWhatsNewSeen,
    facebookPromoDate,
    markFacebookPromoSeen,
    openFacebookPage,
  ]);

  // The pop-up carousel in the Night Arena kit (Paul 2026-11-30): one accent per activity, no sunbursts.
  const ENGAGE_THEME: Record<string, { label: string; accent: string; cta: "primary" | "gold" | "secondary" }> = {
    daily: { label: "Daily Quest", accent: "#FF8A1F", cta: "primary" },
    weekly: { label: "Gym", accent: "#FFC83D", cta: "gold" },
    whosthat: { label: "Who's That?", accent: "#5B8CFF", cta: "primary" },
    mega: { label: "Limited event", accent: "#FF3B4E", cta: "primary" },
    megaleaderboard: { label: "Leaderboard", accent: "#FFC83D", cta: "gold" },
    whatsnew: { label: "What's new", accent: "#9B7BFF", cta: "primary" },
    facebook: { label: "Community", accent: "#1877F2", cta: "secondary" },
  };

  if (!hydrated || !hasOnboarded) return null;

  return (
    <>
      {engageCards && engageCards.length > 0 && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-[rgb(4_6_15/0.78)] backdrop-blur-[2px]" />
          <div className="relative w-full max-w-[430px]">
            <div className="flex flex-col items-center gap-1 px-6 text-center">
              <h2 className="na-display-m text-foreground">READY TO PLAY?</h2>
              {/* Counts things there are to PLAY: the Facebook promo is a card but not an activity. */}
              {(() => {
                const activities = engageCards.filter((c) => c.kind !== "facebook").length;
                if (activities === 0) return null;
                return (
                  <span className="na-label uppercase text-reward-gold">
                    {activities} {activities === 1 ? "activity" : "activities"} waiting
                  </span>
                );
              })()}
            </div>
            <div
              className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ paddingInline: "calc(50% - 140px)" }}
              onScroll={(e) => {
                const i = Math.max(0, Math.min(engageCards.length - 1, Math.round(e.currentTarget.scrollLeft / 292)));
                if (i !== engageActive) {
                  setEngageActive(i);
                  haptic(8);
                }
              }}
            >
              {engageCards.map((card, i) => {
                const th = ENGAGE_THEME[card.kind];
                const on = i === engageActive;
                return (
                  <div
                    key={card.kind}
                    className={`na-raised relative flex w-[280px] shrink-0 snap-center flex-col overflow-hidden rounded-[24px] border transition-[filter,opacity,transform] duration-200 ${
                      on ? "" : "scale-[0.92] opacity-55 blur-[1.5px]"
                    }`}
                    style={{ borderColor: on ? th.accent : "rgb(255 255 255 / 0.12)" }}
                  >
                    <div
                      className="relative flex h-[168px] items-center justify-center overflow-hidden"
                      style={{ background: `radial-gradient(circle at 50% 55%, ${th.accent}55 0%, transparent 62%), linear-gradient(180deg, color-mix(in oklab, ${th.accent} 34%, #0b1026) 0%, #141a3f 100%)` }}
                      {...(card.kind === "facebook"
                        ? {
                            role: "link" as const,
                            tabIndex: 0,
                            "aria-label": `Open ${FACEBOOK_PAGE_NAME} on Facebook`,
                            onClick: () => {
                              setEngageCards(null);
                              openFacebookPage();
                            },
                          }
                        : {})}
                    >
                      {card.kind === "daily" && <FitSprite id={479} size={132} />}
                      {card.kind === "weekly" && card.heroSrc && (
                        <FittedTrainer art={card.heroSrc} alt="Gym Leader" height={140} cx={140} feetY={160} />
                      )}
                      {card.kind === "whosthat" && (
                        <span className="flex h-[124px] w-[124px] items-center justify-center rounded-full bg-white">
                          <FitSprite id={25} size={96} className="[filter:brightness(0)]" />
                        </span>
                      )}
                      {card.kind === "mega" && card.heroPokeId && <FitSprite id={card.heroPokeId} size={140} />}
                      {card.kind === "megaleaderboard" && <NaRewardIcon kind="Trophy" size={104} />}
                      {card.kind === "facebook" && <NaGlossIcon kind="facebook" size={96} />}
                      <span className="na-label absolute left-3.5 top-3.5 rounded-full px-2.5 py-1 uppercase text-night-deep" style={{ background: th.accent, color: th.accent === "#1877F2" ? "#fff" : undefined }}>
                        {th.label}
                      </span>
                      {/* Dismissing the promo drops just this card; any real activity stays. */}
                      {card.kind === "facebook" && (
                        <button
                          aria-label="Dismiss Facebook promo"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEngageCards((prev) => {
                              const next = (prev ?? []).filter((c) => c.kind !== "facebook");
                              return next.length > 0 ? next : null;
                            });
                            setEngageActive(0);
                          }}
                          className="press absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-night-deep/60 text-foreground"
                        >
                          <NaIcon name="x" size={16} />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-3.5">
                      {card.title && <span className="na-title text-foreground">{card.title}</span>}
                      <span className="na-body whitespace-pre-line text-text-secondary">{card.desc}</span>
                      <span className="mt-auto flex w-fit items-center gap-1.5 rounded-full bg-white/[0.1] py-1 pl-2 pr-2.5">
                        <NaIcon name="clock" size={14} className="text-reward-gold" />
                        <span className="na-label uppercase text-foreground">{card.chip}</span>
                      </span>
                      <NaButton
                        block
                        kind={th.cta}
                        size="M"
                        className="mt-2"
                        onClick={() => {
                          const p = card.onPlay;
                          setEngageCards(null);
                          p();
                        }}
                      >
                        {card.cta}
                      </NaButton>
                    </div>
                  </div>
                );
              })}
            </div>
            {engageCards.length > 1 && (
              <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
                {engageCards.map((c, i) => (
                  <span key={c.kind} className={`h-1.5 rounded-full transition-all ${i === engageActive ? "w-4 bg-primary" : "w-1.5 bg-white/30"}`} />
                ))}
              </div>
            )}
            <div className="mt-2 flex justify-center">
              <NaButton
                kind="text"
                size="M"
                onClick={() => {
                  recordEngageDismiss();
                  setEngageCards(null);
                }}
              >
                Maybe later
              </NaButton>
            </div>
          </div>
        </div>
      )}
      {phase === "fighting" ? (
        <BattleScreen
          key={battleKey}
          questions={questions}
          onExit={exitBattle}
          onRematch={continueBattling}
          route
          legendId={legendId}
        />
      ) : phase === "elite" && eliteOpponent ? (
        <BattleScreen
          key={battleKey}
          questions={questions}
          onExit={exitBattle}
          onRematch={continueAfterElite}
          mode="elite"
          eliteMember={eliteOpponent}
        />
      ) : phase === "mega" && megaEvent ? (
        <MegaRaidScreen
          key={battleKey}
          event={megaEvent}
          questions={questions}
          onExit={exitBattle}
          onViewLeaderboard={() => setPhase("megaLeaderboard")}
          onRematch={() => setBattleKey((k) => k + 1)}
        />
      ) : phase === "megaIntro" && megaEvent ? (
        <MegaIntro
          event={megaEvent}
          attemptsLeft={megaAttemptsLeft}
          loading={false}
          onStart={() => void startMega()}
          onLeaderboard={() => setPhase("megaLeaderboard")}
          onBack={() => setPhase("home")}
        />
      ) : phase === "megaLeaderboard" && megaEvent ? (
        <MegaLeaderboard event={megaEvent} onBack={() => setPhase("home")} onBattle={startMega} />
      ) : phase === "weekly" && weeklyOpponent ? (
        <BattleScreen
          key={battleKey}
          questions={questions}
          onExit={exitBattle}
          mode="weekly"
          gymLeader={weeklyOpponent}
        />
      ) : phase === "daily" ? (
        <BattleScreen key={battleKey} questions={questions} onExit={exitBattle} mode="daily" />
      ) : phase === "home" && pendingLevelUp && !homeOverlayOpen ? (
        // Held while a Home overlay (the Pokédle) is open, or it would unmount the overlay mid-result.
        <LevelUpScreen rewards={pendingLevelUp} onContinue={clearPendingLevelUp} />
      ) : pendingElite ? (
        // Paul 2026-11-28: a pending Elite Four member blocks Home outright (the old
        // takeover), never a stop on the route. The tab bar stays for Shop and Pokédex.
        <EliteChallenge elite={pendingElite} onStart={startElite} loading={phase === "loading"} takeover />
      ) : megaBlocks && activeMega ? (
        // Paul 2026-11-28: with 2+ badges a live raid blocks Home until the first try.
        <MegaIntro
          event={activeMega}
          attemptsLeft={MEGA_MAX_ATTEMPTS}
          loading={false}
          onStart={() => void startMega()}
          onLeaderboard={() => {
            setMegaEvent(activeMega);
            setPhase("megaLeaderboard");
          }}
          takeover
        />
      ) : (search.autostart === 1 && (phase === "loading" || !autoStartedRef.current)) || (phase === "loading" && prepping) ? (
        // An autostart (from choosing your partner, or Next battle) shows this from the first frame.
        <ModePrep label={prepping ?? "Battle"} />
      ) : (
        <RouteHome
          onStart={startBattle}
          onStartDaily={startDaily}
          onStartWeekly={startWeekly}
          loading={phase === "loading"}
          dailyDone={dailyDone}
        />
      )}
      {/* Streak frozen (4.2b): a freeze covered the days you missed; shown once, on Home. */}
      <NaSheet
        open={!!freezeNotice && phase === "home" && !pendingElite && !megaBlocks}
        onOpenChange={(o) => !o && clearFreezeNotice()}
        title="Streak frozen!"
        body={`A Streak Freeze kept your streak safe for ${freezeNotice?.length === 1 ? "the day" : `${freezeNotice?.length} days`} you missed. Win a battle today to keep it going!`}
        primary={{ label: "Keep it going!", onClick: clearFreezeNotice }}
        footnote={streakFreezes === 0 ? "No Streak Freezes left. Win a gym badge to earn another!" : `${streakFreezes} Streak Freeze${streakFreezes === 1 ? "" : "s"} left.`}
      >
        <span className="flex justify-center">
          <NaRewardIcon kind="Freeze" size={96} />
        </span>
      </NaSheet>
      {/* Figma 14.6 "What's new, as one of the pop-ups": once per release. */}
      <NaSheet
        open={whatsNewOpen}
        onOpenChange={(o) => {
          if (o) return;
          setWhatsNewOpen(false);
          markWhatsNewSeen(WHATS_NEW.version);
        }}
        title="What's New"
        body="A new adventure awaits! Here's what's new."
        primary={{
          label: "Let's go!",
          onClick: () => {
            setWhatsNewOpen(false);
            markWhatsNewSeen(WHATS_NEW.version);
          },
        }}
      >
        {WHATS_NEW.items.map(([icon, text]) => (
          <span key={text} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-foreground">
              <NaIcon name={icon} size={20} />
            </span>
            <span className="na-caption text-foreground">{text}</span>
          </span>
        ))}
      </NaSheet>
      {/* Figma 14.3 "No connection": a load failed; Try again runs it again, Home stays put. */}
      <NaSheet
        open={!!offlineRetry}
        onOpenChange={(o) => !o && setOfflineRetry(null)}
        title="No connection"
        body="You need an internet connection to load battle questions. Check your connection and try again!"
        primary={{
          label: "Try again",
          onClick: () => {
            const go = offlineRetry;
            setOfflineRetry(null);
            go?.();
          },
        }}
        secondary={{ label: "Home", onClick: () => setOfflineRetry(null) }}
        footnote="Don't worry! Your progress is saved on this device."
      >
        <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white/10">
          <NaGlossIcon kind="wifi-off" size={36} />
        </span>
      </NaSheet>
    </>
  );
}
