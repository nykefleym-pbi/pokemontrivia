import { pageHead } from "@/lib/seo";
import { useBackLayer } from "@/lib/back-stack";
import { battleFieldIdFor } from "@/lib/battle-field";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { NaIcon } from "@/components/na/icon";
import { ShareCardDialog } from "@/components/share-card-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useGameStore } from "@/lib/store";
import { bestDayStreak, dayStreak } from "@/lib/win-streak";
import { NaTopBar } from "@/components/na/top-bar";
import { NaToggleRow } from "@/components/na/toggle-row";
import { NaGlossIcon } from "@/components/na/gloss-icon";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { NaSheet } from "@/components/na/sheet";
import { NaGlassRow } from "@/components/na/celebration";
import { NaButton } from "@/components/na/button";
import { FitSprite, FittedTrainer } from "@/components/na/battle";
import { NaScreenDialog, NaSearchField } from "@/components/na/screen-dialog";
import { useStoreHydrated } from "@/lib/store-hydration";
import { hardReset } from "@/lib/hard-reset";
import {
  listFriends,
  syncProfile,
  isTrainerNameAvailable,
  claimTrainerName,
  bootstrapSocial,
  type TrainerProfile,
} from "@/lib/social";
import {
  pushSupported,
  getPushSubscriptionState,
  enablePushNotifications,
  disablePushNotifications,
} from "@/lib/push";
import { validateTrainerName, claimErrorMessage, TRAINER_NAME_MAX } from "@/lib/trainer-name";
import { inviteUrl } from "@/lib/referral-rewards";
import {
  rankForLevel,
  lifetimeTp,
  TRAINER_SPRITES,
  trainerSpriteUrl,
} from "@/lib/game-data";
import { ALL_POKEMON, type PokeEntry, type PokeType } from "@/lib/pokemon-data";
import { PartnerTypeFilter } from "@/components/partner-type-filter";
import { matchesPartnerFilters, partnerTypeOptions } from "@/lib/partner-filter";

import { EvolutionScreen } from "@/components/evolution-screen";
import { FriendsScreen, FRIENDS_REFRESH_EVENT, OPEN_FRIENDS_EVENT, takePendingFriendsView, type FriendsView } from "@/components/friends-screen";
import { FACEBOOK_PAGE_URL } from "@/lib/social-links";
import {
  EvolutionCard,
  BadgesTab,
  CareerStats,
} from "@/components/profile-parts";
import { NaCarousel } from "@/components/na/carousel";
import { NoResults } from "@/components/na/no-results";
import { Spinnable } from "@/components/joyful";

import { ACHIEVEMENTS, unlockedAchievements } from "@/lib/achievements";
import {
  achievementReward,
  claimAchievementReward,
} from "@/lib/achievement-rewards";
import {
  BACKDROP_BATTLE_COST,
  BACKDROP_COIN_COST,
  VERSUS_BACKDROPS,
  ownsBackdrop,
  versusBackdrop,
  AUTO_FIELD_ID,
  battleFieldOf,
  battleFieldSrc,
} from "@/lib/versus-backdrops";
import { GYM_LEADERS } from "@/lib/gym-leaders";
import {
  isMusicOn,
  setMusicOn,
  isSfxOn,
  setSfxOn,
  playSfx,
  getMusicVolume,
  setMusicVolume,
  getSfxVolume,
  setSfxVolume,
} from "@/lib/audio";
import { Slider } from "@/components/ui/slider";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/profile")({
  head: () => pageHead("/profile"),
  component: ProfilePage,
});

function ProfilePage() {
  const hasOnboarded = useGameStore((s) => s.hasOnboarded);
  const hydrated = useStoreHydrated();
  const navigate = useNavigate();
  const trainerName = useGameStore((s) => s.trainerName);
  const trainerSprite = useGameStore((s) => s.trainerSprite);
  const pokemon = useGameStore((s) => s.pokemon);
  const level = useGameStore((s) => s.level);

  const stats = useGameStore((s) => s.stats);

  const setName = useGameStore((s) => s.setName);
  const setPokemon = useGameStore((s) => s.setPokemon);
  const setTrainerSprite = useGameStore((s) => s.setTrainerSprite);
  const versusBackdropId = useGameStore((s) => s.versusBackdropId);
  const setVersusBackdropId = useGameStore((s) => s.setVersusBackdropId);
  const coins = useGameStore((s) => s.coins);
  const ownedBackdropIds = useGameStore((s) => s.ownedBackdropIds);
  const versusBackdropBattles = useGameStore((s) => s.versusBackdropBattles);
  const activeField = battleFieldOf(versusBackdropId, ownedBackdropIds);
  const buyVersusBackdrop = useGameStore((s) => s.buyVersusBackdrop);
  const battleLog = useGameStore((s) => s.battleLog);
  const flags = useGameStore((s) => s.flags);
  const peakLevel = useGameStore((s) => s.peakLevel);
  const pokedex = useGameStore((s) => s.pokedex);

  const trainingPoints = useGameStore((s) => s.trainingPoints);
  const arenaWins = useGameStore((s) => s.arenaStats?.wins ?? 0);
  const trainingPointsSpent = useGameStore((s) => s.trainingPointsSpent);
  const evolvePartner = useGameStore((s) => s.evolvePartner);
  const gymBadges = useGameStore((s) => s.gymBadges);
  const unlocked = useMemo(() => {
    const ctx = { stats, flags, peakLevel, pokedex } as Parameters<typeof unlockedAchievements>[0];
    return new Set(unlockedAchievements(ctx));
  }, [stats, flags, peakLevel, pokedex]);
  const claimedAchievements = useGameStore((s) => s.claimedAchievements);
  const claimableCount = useMemo(
    () => [...unlocked].filter((id) => !claimedAchievements.includes(id)).length,
    [unlocked, claimedAchievements],
  );

  /** Claimable, then unlocked, then locked.
   *
   *  The row you can act on comes first, and everything you have actually
   *  earned sits above everything you have not. Collecting a trophy used to
   *  send it to the very bottom, below trophies the player had never earned,
   *  which read as a demotion for doing the right thing. */
  const trophySortRank = (id: string) => {
    if (!unlocked.has(id)) return 2;
    return claimedAchievements.includes(id) ? 1 : 0;
  };

  const claimTrophy = (id: string, name: string) => {
    const res = claimAchievementReward(id, useGameStore.getState());
    if (!res) return;
    playSfx("claim_reward");
    toast.success(`${name} claimed`, { description: res.text, duration: 4000 });
  };

  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const friendCode = useGameStore((s) => s.friendCode);
  const pokedexCount = Object.keys(pokedex).length;
  const [cardOpen, setCardOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendsView, setFriendsView] = useState<FriendsView>("list");
  const openFriends = (v: FriendsView) => {
    setFriendsView(v);
    setFriendsOpen(true);
  };
  const [friends, setFriends] = useState<TrainerProfile[]>([]);
  const [cardShareOpen, setCardShareOpen] = useState(false);

  const refreshFriends = React.useCallback(async () => {
    setFriends(await listFriends());
  }, []);
  useEffect(() => {
    void refreshFriends();
  }, [refreshFriends]);
  useEffect(() => {
    const handler = () => {
      void refreshFriends();
    };
    window.addEventListener(FRIENDS_REFRESH_EVENT, handler);
    return () => window.removeEventListener(FRIENDS_REFRESH_EVENT, handler);
  }, [refreshFriends]);
  // A request toast or another screen asks for Friends: open it here.
  useEffect(() => {
    const open = (e: Event) => openFriends(((e as CustomEvent).detail as FriendsView | undefined) ?? "list");
    const pending = takePendingFriendsView();
    if (pending) openFriends(pending);
    window.addEventListener(OPEN_FRIENDS_EVENT, open);
    return () => window.removeEventListener(OPEN_FRIENDS_EVENT, open);
  }, []);

  function handleOpenCard() {
    setCardOpen(true);
    void syncProfile();
  }
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useBackLayer(settingsOpen, () => setSettingsOpen(false));
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => {
    if (!settingsOpen) return;
    void getPushSubscriptionState().then((s) => setPushSubscribed(s.subscribed));
  }, [settingsOpen]);
  async function togglePush(next: boolean) {
    setPushBusy(true);
    try {
      if (next) {
        track("push_prompt_shown", { source: "settings" });
        const res = await enablePushNotifications();
        if (res.ok) {
          setPushSubscribed(true);
          track("push_prompt_accepted", { source: "settings" });
          toast.success("Notifications enabled!");
        } else {
          track("push_prompt_dismissed", { source: "settings", reason: res.error ?? "unknown" });
          toast.error(res.error ?? "Couldn't enable notifications.");
        }
      } else {
        await disablePushNotifications();
        setPushSubscribed(false);
        toast.success("Notifications turned off.");
      }
    } finally {
      setPushBusy(false);
    }
  }
  // Feedback/Rename/Repick are separate Radix Dialog roots stacked on top of
  // the Settings Sheet (not nested in the JSX tree). Radix processes a single
  // dismiss gesture (Escape / outside click) by walking the layer stack
  // top-down and — critically — appears to flush the resulting React state
  // update between each layer's onOpenChange call, so by the time Settings'
  // own onOpenChange(false) runs, a state-based "is a child open?" check has
  // already gone stale (the child's setState already landed). A ref written
  // synchronously in the SAME handler as the child's close, and cleared only
  // on the next tick, survives that in-between flush and reliably blocks the
  // spurious Settings close.
  const suppressSettingsCloseRef = React.useRef(false);
  function suppressSettingsClose() {
    suppressSettingsCloseRef.current = true;
    setTimeout(() => {
      suppressSettingsCloseRef.current = false;
    }, 0);
  }
  const [feedbackOpen, setFeedbackOpen] = useState<null | "suggestion" | "bug">(null);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const lastFeedbackAtRef = React.useRef(0);

  async function submitFeedback() {
    if (!feedbackOpen || sendingFeedback) return;
    const msg = feedbackMsg.trim();
    if (msg.length < 10) {
      toast.error("Please write at least 10 characters.");
      return;
    }
    if (Date.now() - lastFeedbackAtRef.current < 60_000) {
      toast.error("Please wait a minute between submissions.");
      return;
    }
    setSendingFeedback(true);
    try {
      const { error } = await (
        supabase as unknown as {
          from: (t: string) => {
            insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
          };
        }
      )
        .from("feedback")
        .insert({
          trainer_name: trainerName || null,
          category: feedbackOpen,
          message: msg.slice(0, 2000),
          contact: feedbackContact.trim() || null,
          app_version: null,
        });
      if (error) {
        toast.error("Couldn't send right now — please try again.");
        return;
      }
      lastFeedbackAtRef.current = Date.now();
      toast.success(
        feedbackOpen === "bug" ? "Bug report sent — thank you!" : "Suggestion sent — thank you!",
      );
      setFeedbackOpen(null);
      setFeedbackMsg("");
      setFeedbackContact("");
    } finally {
      setSendingFeedback(false);
    }
  }
  const [statsOpen, setStatsOpen] = useState(false);

  const [, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(trainerName);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [trainerPickerOpen, setTrainerPickerOpen] = useState(false);
  const [backdropPickerOpen, setBackdropPickerOpen] = useState(false);
  /** Which locked backdrop the confirm sheet is asking about, or null. */
  const [backdropToBuy, setBackdropToBuy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<PokeType | null>(null);
  const [trainerQuery, setTrainerQuery] = useState("");
  const [trainerPick, setTrainerPick] = useState<string | null>(null);
  const [partnerPick, setPartnerPick] = useState<PokeEntry | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameAvail, setRenameAvail] = useState<
    "idle" | "checking" | "available" | "taken" | "invalid"
  >("idle");
  const [renameMsg, setRenameMsg] = useState<string>("");
  const [renaming, setRenaming] = useState(false);
  const [musicOn, setMusicState] = useState(true);
  const [sfxOn, setSfxState] = useState(true);
  const [musicVol, setMusicVolState] = useState(35);
  const [sfxVol, setSfxVolState] = useState(100);
  const reducedMotion = useGameStore((s) => s.reducedMotion);
  const setReducedMotion = useGameStore((s) => s.setReducedMotion);

  const [evolvingFrom, setEvolvingFrom] = useState<PokeEntry | null>(null);
  const [evolvingTo, setEvolvingTo] = useState<PokeEntry | null>(null);

  useEffect(() => {
    setMusicState(isMusicOn());
    setSfxState(isSfxOn());
    setMusicVolState(getMusicVolume());
    setSfxVolState(getSfxVolume());
  }, []);

  useEffect(() => {
    if (hydrated && !hasOnboarded) navigate({ to: "/" });
  }, [hydrated, hasOnboarded, navigate]);

  // Re-picking is limited to Pokémon captured in the Pokédex (the current
  // partner always stays available). Onboarding still uses STARTING_PARTNERS.
  const partnerPool = useMemo(
    () => ALL_POKEMON.filter((p) => pokedex[p.id] || p.id === pokemon?.id),
    [pokedex, pokemon?.id],
  );
  // Chips come from the pool, so they only ever offer types the player owns.
  const typeOptions = useMemo(() => partnerTypeOptions(partnerPool), [partnerPool]);
  const results = useMemo(
    // the carousel only draws the cards near its centre, so the whole pool can be in it
    () => partnerPool.filter((p) => matchesPartnerFilters(p, query, typeFilter)),
    [partnerPool, query, typeFilter],
  );
  const trainerResults = useMemo(() => {
    const q = trainerQuery.trim().toLowerCase();
    return q ? TRAINER_SPRITES.filter((t) => t.name.toLowerCase().includes(q)) : TRAINER_SPRITES;
  }, [trainerQuery]);
  // the centred card is the pick (it starts on your current partner / look)
  const partnerIdx = Math.max(0, results.findIndex((p) => p.id === (partnerPick ?? pokemon)?.id));
  const shownPartner = results[partnerIdx] ?? null;
  const trainerIdx = Math.max(0, trainerResults.findIndex((t) => t.id === (trainerPick ?? trainerSprite)));
  const shownTrainer = trainerResults[trainerIdx]?.id ?? null;


  // Debounced availability check while the rename dialog is open.
  useEffect(() => {
    if (!renameOpen) return;
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) {
      setRenameAvail("idle");
      setRenameMsg("");
      return;
    }
    const v = validateTrainerName(nameDraft);
    if (!v.ok) {
      setRenameAvail("invalid");
      setRenameMsg(claimErrorMessage(v.error));
      return;
    }
    if (v.name.toLowerCase() === trainerName.toLowerCase()) {
      setRenameAvail("available");
      setRenameMsg("Current name");
      return;
    }
    setRenameAvail("checking");
    setRenameMsg("Checking…");
    const t = window.setTimeout(async () => {
      const ok = await isTrainerNameAvailable(v.name);
      if (nameDraft.trim() !== v.name) return;
      if (ok) {
        setRenameAvail("available");
        setRenameMsg("Name available");
      } else {
        setRenameAvail("taken");
        setRenameMsg(claimErrorMessage("taken"));
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [nameDraft, renameOpen, trainerName]);

  if (!hydrated || !hasOnboarded || !pokemon) return null;

  const rank = rankForLevel(level);

  const accuracy = stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
  const avgTime =
    stats.answered > 0 ? Math.round(stats.totalAnswerTime / stats.answered / 100) / 10 : 0;

  async function saveName() {
    const v = validateTrainerName(nameDraft);
    if (!v.ok) {
      setRenameAvail("invalid");
      setRenameMsg(claimErrorMessage(v.error));
      return;
    }
    if (v.name.toLowerCase() === trainerName.toLowerCase()) {
      setRenameOpen(false);
      setEditingName(false);
      return;
    }
    setRenaming(true);
    try {
      await bootstrapSocial();
      const res = await claimTrainerName(v.name);
      if (!res.ok) {
        if (res.error === "taken") setRenameAvail("taken");
        else if (res.error === "length" || res.error === "chars") setRenameAvail("invalid");
        else setRenameAvail("idle");
        setRenameMsg(claimErrorMessage(res.error));
        return;
      }
      setName(v.name);
      useGameStore.getState().setNameReconciled(true);

      setRenameOpen(false);
      setEditingName(false);
      setRenameMsg("");
      setRenameAvail("idle");
      toast.success("Trainer name updated!");
    } finally {
      setRenaming(false);
    }
  }

  // Deliberately NOT the store's `reset()` + navigate. That left the audio
  // settings, the Supabase session and every module-level cache in place, so
  // the "new" trainer inherited the old one's sound preferences and — because
  // the account was unchanged — the old one's server-side cooldowns. See
  // lib/hard-reset.ts. It ends in a document reload, so there is nothing to
  // navigate to afterwards.
  function doReset() {
    void hardReset();
  }

  const winRate = stats.battles > 0 ? Math.round((stats.wins / stats.battles) * 100) : 0;
  // The same day streak Home's flame shows (lib/win-streak.ts).
  const weekStreak = dayStreak(battleLog, Date.now(), false, useGameStore.getState().frozenDays).days;
  const nameGood = renameAvail === "available";
  const nameBad = renameAvail === "taken" || renameAvail === "invalid";

  return (
    <div className="h-full w-full overflow-y-auto pb-nav safe-x">
      <div className="flex flex-col gap-3.5 px-4 pb-6 pt-[calc(env(safe-area-inset-top)+6px)]">
        {/* Top bar (6.3): exactly Home's, the edit pencil (6.3b) beside the name: a 44 pt target of its own. */}
        <div className="mb-1.5">
          <NaTopBar
            onAvatar={handleOpenCard}
            avatarLabel="Your trainer card"
            nameAction={
              <button
                type="button"
                aria-label="Edit profile"
                onClick={() => {
                  setNameDraft(trainerName);
                  setRenameOpen(true);
                }}
                className="press -my-[11px] flex h-11 w-11 shrink-0 items-center justify-center"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-night-card-2 shadow-[0_3px_0_#141A3F]">
                  <NaGlossIcon kind="pencil" size={15} />
                </span>
              </button>
            }
          />
        </div>

        <EvolutionCard
          pokemon={pokemon}
          tp={trainingPoints[pokemon.id] ?? 0}
          lifetime={lifetimeTp(trainingPoints, trainingPointsSpent, pokemon.id)}
          onEvolve={(target) => {
            const ok = evolvePartner(target);
            if (ok) {
              setEvolvingTo(target);
              setEvolvingFrom(pokemon);
            } else {
              toast.error("Evolution failed.");
            }
          }}
        />

        {/* Four clear names (6.3). Trainer battles = against other trainers (no history sheet, Paul 2026-11-30); Total opens Career stats. */}
        <div className="grid grid-cols-2 gap-x-[18px] gap-y-3">
          {[
            { icon: <NaRewardIcon kind="Streak" size={26} />, value: weekStreak, label: "Daily streak" },
            { icon: <NaRewardIcon kind="XP" size={26} />, value: bestDayStreak(battleLog), label: "Best streak" },
            { icon: <NaIcon name="medal" size={26} className="text-reward-gold" />, value: arenaWins, label: "Trainer battles won" },
            { icon: <NaIcon name="arena" size={26} className="text-text-secondary" />, value: stats.wins, label: "Total battles won", onClick: () => setStatsOpen(true) },
          ].map((s) => (
            <button
              key={s.label}
              type="button"
              disabled={!s.onClick}
              onClick={s.onClick}
              className="na-glass flex flex-col gap-1 rounded-2xl p-3.5 text-left disabled:cursor-default"
            >
              <span className="flex items-center gap-1.5">
                {s.icon}
                <span className="na-display-m text-foreground">{s.value.toLocaleString()}</span>
              </span>
              <span className="na-caption text-text-secondary">{s.label}</span>
            </button>
          ))}
        </div>

        {/* From today: friends, trophies, badges and settings. */}
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { icon: <NaGlossIcon kind="profile" size={28} />, title: "Add a friend", sub: friends.length ? `${friends.length} friend${friends.length === 1 ? "" : "s"}` : "No friends yet? Invite one!", onClick: () => openFriends("list") },
            { icon: <NaRewardIcon kind="Trophy" size={28} />, title: "Trophies", sub: `${unlocked.size}/${ACHIEVEMENTS.length} earned`, count: claimableCount, onClick: () => setTrophiesOpen(true) },
            { icon: <NaGlossIcon kind="shield" size={28} />, title: "Badges", sub: `${gymBadges.length}/${GYM_LEADERS.length} earned`, onClick: () => setBadgesOpen(true) },
            { icon: <NaGlossIcon kind="gear" size={28} />, title: "Settings", sub: "Sound & notifications", onClick: () => setSettingsOpen(true) },
          ].map((m) => (
            <button key={m.title} type="button" onClick={m.onClick} className="na-glass press flex items-center gap-2.5 rounded-[18px] p-3 text-left">
              <span className="shrink-0">{m.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="na-body-strong text-foreground">{m.title}</span>
                <span className="na-caption text-text-secondary">{m.sub}</span>
              </span>
              {!!m.count && (
                <span className="na-label flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1 text-foreground">{m.count}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Trainer Card (Paul 2026-12-01: in the current look): the card itself, three stats, the friend code. */}
      <NaSheet
        open={cardOpen}
        onOpenChange={setCardOpen}
        title="Trainer Card"
        primary={{
          label: "Save as image",
          onClick: () => {
            setCardOpen(false);
            setCardShareOpen(true);
          },
        }}
        secondary={{ label: "Close", onClick: () => setCardOpen(false) }}
      >
        <div
          className="relative flex items-end gap-3 overflow-hidden rounded-[22px] border border-white/[0.16] px-4 pt-3"
          style={{ background: "radial-gradient(120% 90% at 20% 0%, #8F82FF 0%, #5546E8 45%, #2C2299 100%)" }}
        >
          <span aria-hidden className="absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/[0.07]" />
          <div className="relative h-[118px] w-[100px] shrink-0">
            <FittedTrainer art={trainerSpriteUrl(trainerSprite)} alt={trainerName} height={108} cx={50} feetY={114} />
          </div>
          {/* Your ace partner beside you (Paul 2026-12-01). */}
          {pokemon && (
            <div className="relative -ml-4 shrink-0 pb-1" aria-label={pokemon.name}>
              <FitSprite id={pokemon.id} size={72} feet />
            </div>
          )}
          <div className="relative flex min-w-0 flex-1 flex-col gap-1 pb-4">
            <span className="na-label uppercase text-white/75">{rank}</span>
            <span className="na-display-m truncate text-white">{trainerName}</span>
            <span className="na-label w-fit rounded-full bg-night-deep/45 px-2.5 py-1 text-reward-gold">LEVEL {level}</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { icon: <NaGlossIcon kind="dex" size={24} />, value: pokedexCount, label: "Pokédex" },
            { icon: <NaRewardIcon kind="Trophy" size={24} />, value: stats.wins, label: "Battles won" },
            { icon: <NaRewardIcon kind="Streak" size={24} />, value: bestDayStreak(battleLog), label: "Best streak" },
          ].map((s) => (
            <div key={s.label} className="na-glass flex flex-col items-center gap-1 rounded-2xl px-2 py-3">
              {s.icon}
              <span className="na-number-m text-foreground">{s.value.toLocaleString()}</span>
              <span className="na-caption text-text-secondary">{s.label}</span>
            </div>
          ))}
        </div>
        <div className="na-glass flex items-center gap-3 rounded-2xl p-3.5">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="na-label uppercase text-text-secondary">Friend code</span>
            {friendCode ? (
              <span className="na-display-m tracking-[0.12em] text-foreground">{friendCode}</span>
            ) : (
              <span className="na-body-strong text-text-secondary" role="status">Connecting…</span>
            )}
          </span>
          <NaButton
            kind="secondary"
            size="M"
            disabled={!friendCode}
            onClick={() => {
              if (!friendCode) return;
              navigator.clipboard?.writeText(friendCode);
              toast.success("Friend code copied!");
            }}
          >
            Copy
          </NaButton>
          <NaButton
            kind="secondary"
            size="M"
            aria-label="Share your friend code"
            disabled={!friendCode}
            onClick={() => {
              const text = `Add me on Pokémon Trivia Battle! Friend code: ${friendCode}\n${inviteUrl(friendCode)}`;
              if (navigator.share) navigator.share({ text }).catch(() => {});
              else {
                navigator.clipboard?.writeText(text);
                toast.success("Invite copied!");
              }
            }}
          >
            <NaIcon name="share" size={18} />
          </NaButton>
        </div>
      </NaSheet>

      <ShareCardDialog
        open={cardShareOpen}
        onClose={() => setCardShareOpen(false)}
        data={{
          type: "trainer-card",
          trainerName,
          trainerSpriteUrl: trainerSpriteUrl(trainerSprite),
          level,
          rank,
          friendCode: friendCode ?? "",
          pokedexCount,
          wins: stats.wins,
          bestStreak: bestDayStreak(battleLog),
          acePokemonId: pokemon?.id ?? 0,
          aceShiny: false,
          dateISO: new Date().toISOString().slice(0, 10),
        }}
      />

      {/* 17.8 Share your feedback: one sheet, switched to Idea or Problem. */}
      <NaSheet
        open={feedbackOpen !== null}
        onOpenChange={(open) => {
          if (!open) {
            suppressSettingsClose();
            setFeedbackOpen(null);
          }
        }}
        title="Share your feedback"
        body={feedbackOpen === "bug" ? "Found a problem? Tell us what happened!" : "Have an idea? We'd love to hear it!"}
        primary={{ label: sendingFeedback ? "Sending…" : "Send", disabled: sendingFeedback || feedbackMsg.trim().length < 10, onClick: () => void submitFeedback() }}
        secondary={{
          label: "Cancel",
          onClick: () => {
            suppressSettingsClose();
            setFeedbackOpen(null);
          },
        }}
        footnote="Your message goes straight to the team. Thank you!"
      >
        <div className="flex gap-1 rounded-[14px] bg-night-deep/60 p-1">
          {(["suggestion", "bug"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFeedbackOpen(k)}
              className={`flex h-[38px] flex-1 items-center justify-center rounded-[10px] ${feedbackOpen === k ? "na-body-strong bg-night-card-2 text-foreground shadow-[0_4px_0_#141A3F]" : "na-body text-text-secondary"}`}
            >
              {k === "bug" ? "Problem" : "Idea"}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="na-label uppercase text-text-secondary">{feedbackOpen === "bug" ? "What happened?" : "Your idea"}</span>
          <textarea
            value={feedbackMsg}
            onChange={(e) => setFeedbackMsg(e.target.value)}
            maxLength={2000}
            rows={1}
            placeholder={feedbackOpen === "bug" ? "What you expected to happen?" : "What would make the game more fun?"}
            className={`na-headline h-[54px] w-full resize-none rounded-[14px] border-2 bg-night-deep/60 px-3.5 py-3.5 text-foreground outline-none placeholder:text-text-muted ${feedbackMsg.trim().length >= 10 ? "border-success" : "border-white/[0.16]"}`}
          />
          <span className="na-caption text-text-secondary">Write at least 10 characters</span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="na-label uppercase text-text-secondary">Want a reply? (optional)</span>
          <input
            value={feedbackContact}
            onChange={(e) => setFeedbackContact(e.target.value)}
            maxLength={200}
            placeholder="Email or trainer name"
            className="na-headline h-[54px] w-full rounded-[14px] border-2 border-white/[0.16] bg-night-deep/60 px-3.5 text-foreground outline-none placeholder:text-text-muted"
          />
        </label>
      </NaSheet>

      {/* 17.6 Trophies: claim what you earned, then what is still to earn. */}
      <NaScreenDialog
        open={trophiesOpen}
        onOpenChange={(o) => {
          playSfx(o ? "panel_open" : "panel_close");
          setTrophiesOpen(o);
        }}
        title="Trophies"
      >
        <span className="na-label uppercase text-reward-gold">
          {unlocked.size}/{ACHIEVEMENTS.length} earned
        </span>
        <div className="h-2 shrink-0 overflow-hidden rounded-full bg-night-deep">
          <div className="h-full rounded-full bg-reward-gold" style={{ width: `${Math.max(4, (unlocked.size / ACHIEVEMENTS.length) * 100)}%` }} />
        </div>
        {(() => {
          const sorted = [...ACHIEVEMENTS].sort((a, b) => trophySortRank(a.id) - trophySortRank(b.id));
          const toClaim = sorted.filter((a) => unlocked.has(a.id) && !claimedAchievements.includes(a.id));
          const done = sorted.filter((a) => claimedAchievements.includes(a.id));
          const locked = sorted.filter((a) => !unlocked.has(a.id));
          // earned ones spin when tapped (Paul 2026-11-30)
          const art = (a: (typeof ACHIEVEMENTS)[number], dim?: boolean) => (
            <Spinnable enabled={!dim}>
              <img src={a.art} alt="" className={`h-12 w-12 object-contain [image-rendering:pixelated] ${dim ? "opacity-60 grayscale" : ""}`} />
            </Spinnable>
          );
          return (
            <>
              {toClaim.map((a) => (
                <NaGlassRow key={a.id} tone="gold" lead={art(a)} title={a.name} sub={a.desc} trailing={<NaButton kind="gold" size="M" onClick={() => claimTrophy(a.id, a.name)}>Claim</NaButton>} />
              ))}
              {done.length > 0 && <span className="na-label uppercase text-text-secondary">Earned</span>}
              {done.map((a) => (
                <NaGlassRow key={a.id} lead={art(a)} title={a.name} sub={a.desc} trailing={<NaIcon name="check" size={20} className="text-success" />} />
              ))}
              {locked.length > 0 && <span className="na-label uppercase text-text-secondary">Still to earn</span>}
              {locked.map((a) => {
                const r = achievementReward(a.id);
                return (
                  <div key={a.id} className="opacity-70">
                    <NaGlassRow
                      lead={art(a, true)}
                      title={a.name}
                      sub={a.desc}
                      trailing={
                        r ? (
                          <span className="flex items-center gap-1">
                            <NaRewardIcon kind="Coin" size={18} />
                            <span className="na-number-m text-reward-gold">{r.coins.toLocaleString()}</span>
                          </span>
                        ) : undefined
                      }
                    />
                  </div>
                );
              })}
            </>
          );
        })()}
      </NaScreenDialog>

      {/* 17.7 Badge case: every region, earned or not. */}
      <NaScreenDialog
        open={badgesOpen}
        onOpenChange={(o) => {
          playSfx(o ? "panel_open" : "panel_close");
          setBadgesOpen(o);
        }}
        title="Badge case"
      >
        <span className="na-label uppercase text-reward-gold">
          {gymBadges.length}/{GYM_LEADERS.length} earned
        </span>
        <BadgesTab />
      </NaScreenDialog>

      {/* Settings sheet. Feedback/Rename/Repick are separate Radix Dialog
          roots stacked on top of it (not nested in the JSX tree), so Radix's
          dismissable-layer stack can misattribute the CHILD's closing
          interaction as an "outside click" on this Sheet too. Guard against
          that: only let an external close request through when no child
          overlay is open — an explicit close (the X / Continue button) always
          still works via setSettingsOpen(false) directly. */}
      {/* 8.1 Settings: a full screen of its own. The pickers and the feedback and reset
          dialogs still open over it. Dark only (Paul), so no Appearance section. */}
      {settingsOpen && (
        <div className="na-bg-night fixed inset-0 z-50 flex flex-col overflow-y-auto pt-[env(safe-area-inset-top)]">
          <div className="flex h-[52px] shrink-0 items-center gap-3 px-4">
            <button type="button" aria-label="Back" onClick={() => setSettingsOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/10 text-foreground">
              <NaIcon name="arrow-left" size={20} />
            </button>
            <h1 className="na-display-s flex-1 text-foreground">Settings</h1>
          </div>
          <div className="flex flex-col gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-2">
            <span className="na-label uppercase text-text-secondary">Sound</span>
            <div className="flex flex-col">
              <NaToggleRow
                label="Music"
                description="Enjoy music on the Home screen and in battles!"
                on={musicOn}
                onChange={(v) => {
                  setMusicOn(v);
                  setMusicState(v);
                }}
              >
                {musicOn && (
                  <Slider aria-label="Music volume" value={[musicVol]} min={0} max={100} step={1} onValueChange={(v) => { setMusicVolState(v[0]); setMusicVolume(v[0]); }} />
                )}
              </NaToggleRow>
              <NaToggleRow
                label="Sound effects"
                description="Hear every hit, cheer, and tap!"
                on={sfxOn}
                onChange={(v) => {
                  setSfxOn(v);
                  setSfxState(v);
                }}
              >
                {sfxOn && (
                  <Slider
                    aria-label="Sound effects volume"
                    value={[sfxVol]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={(v) => { setSfxVolState(v[0]); setSfxVolume(v[0]); }}
                    onValueCommit={() => playSfx("tap")}
                  />
                )}
              </NaToggleRow>
            </div>

            <span className="na-label uppercase text-text-secondary">Battles</span>
            <NaToggleRow
              label="Reduce motion"
              description="Reduce shaking and flashes during battles. Automatically enabled if your device uses reduced motion."
              on={reducedMotion}
              onChange={(v) => setReducedMotion(v)}
            />
            <NaGlassRow
              lead={<img src={battleFieldSrc(activeField ?? battleFieldIdFor())} alt="" className="h-8 w-8 rounded-lg object-cover object-top [image-rendering:pixelated]" />}
              title="Battlefield"
              sub={activeField ? versusBackdrop(activeField).label : "Morning / Evening"}
              trailing={<NaIcon name="chevron-right" size={18} className="text-text-muted" />}
              onClick={() => setBackdropPickerOpen(true)}
            />

            {pushSupported() && (
              <>
                <span className="na-label uppercase text-text-secondary">Reminders</span>
                <NaToggleRow
                  label="Daily reminder"
                  description="Get reminded when your Daily Quest and daily gift are ready!"
                  on={pushSubscribed}
                  disabled={pushBusy}
                  onChange={(v) => void togglePush(v)}
                />
              </>
            )}

            <span className="na-label uppercase text-text-secondary">Feedback</span>
            {/* One row: 17.8 switches between an idea and a problem. */}
            <NaGlassRow lead={<NaGlossIcon kind="idea" size={32} />} title="Share your feedback" sub="Have an idea or found a bug? Let us know!" trailing={<NaIcon name="chevron-right" size={18} className="text-text-muted" />} onClick={() => setFeedbackOpen("suggestion")} />

            <span className="na-label uppercase text-text-secondary">Community</span>
            <NaGlassRow
              lead={<NaGlossIcon kind="facebook" size={32} />}
              title="Join us on Facebook"
              sub="Meet fellow Trainers and get the latest game news!"
              trailing={<NaIcon name="chevron-right" size={18} className="text-text-muted" />}
              onClick={() => window.open(FACEBOOK_PAGE_URL, "_blank", "noopener,noreferrer")}
            />
            <NaGlassRow
              lead={<NaGlossIcon kind="share" size={32} />}
              title="Share the game"
              sub="Invite friends to join the battle!"
              trailing={<NaIcon name="chevron-right" size={18} className="text-text-muted" />}
              onClick={() => openFriends("invite")}
            />

            <span className="na-label uppercase text-danger">Danger zone</span>
            <NaGlassRow
              tone="danger"
              lead={<NaGlossIcon kind="warning" size={32} />}
              title="Reset progress"
              sub="Start fresh from Level 1. All your Pokémon, items, and coins will be lost. This action cannot be undone."
              trailing={<NaIcon name="chevron-right" size={18} className="text-text-muted" />}
              onClick={() => {
                playSfx("warning");
                setResetOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Career stats (from Total battles won), in the Night Arena kit (Paul 2026-11-30). */}
      <NaSheet open={statsOpen} onOpenChange={setStatsOpen} title="CAREER STATS" secondary={{ label: "Close", onClick: () => setStatsOpen(false) }}>
        <CareerStats
          battles={stats.battles}
          wins={stats.wins}
          losses={stats.losses}
          winRate={winRate}
          bestStreak={stats.bestStreak}
          accuracy={accuracy}
          avgTime={avgTime}
          answered={stats.answered}
          correct={stats.correct}
        />
      </NaSheet>

      {/* 6.3b Edit profile, from the pencil (and Settings > Rename): name, avatar, partner. */}
      <NaSheet
        open={renameOpen}
        onOpenChange={(open) => {
          if (!open) suppressSettingsClose();
          setRenameOpen(open);
        }}
        title="Edit profile"
        body="Change your name, avatar, or partner anytime!"
        primary={{
          label: renaming ? "Saving…" : "Save",
          onClick: () => void saveName(),
          disabled: renaming || renameAvail === "checking" || nameBad || !nameDraft.trim(),
        }}
        secondary={{ label: "Cancel", onClick: () => setRenameOpen(false) }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="na-label uppercase text-text-secondary">Trainer name</span>
          <span
            className={`flex h-[54px] items-center gap-2 rounded-[14px] border-2 bg-night-deep/60 px-3.5 ${
              nameGood ? "border-success" : nameBad ? "border-danger" : "border-white/[0.16]"
            }`}
          >
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={TRAINER_NAME_MAX}
              aria-invalid={nameBad}
              className="na-headline w-full min-w-0 bg-transparent text-foreground outline-none"
            />
            {nameGood && renameMsg !== "Current name" && (
              <span className="na-caption flex shrink-0 items-center gap-1 text-success">
                <NaIcon name="check" size={16} /> {renameMsg}
              </span>
            )}
          </span>
          {(nameBad || renameAvail === "checking") && (
            <span className={`na-caption ${nameBad ? "text-danger" : "text-text-muted"}`}>{renameMsg}</span>
          )}
        </label>
        <span className="na-label uppercase text-text-secondary">Avatar</span>
        <NaGlassRow
          lead={
            <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-reward-gold bg-night-card-2">
              <img src={trainerSpriteUrl(trainerSprite)} alt="" className="sprite h-12 w-12 object-contain" />
            </span>
          }
          title={TRAINER_SPRITES.find((t) => t.id === trainerSprite)?.name ?? trainerSprite}
          sub="Your avatar"
          trailing={
            <NaButton kind="secondary" size="M" onClick={() => setTrainerPickerOpen(true)}>
              Change
            </NaButton>
          }
        />
        <span className="na-label uppercase text-text-secondary">Partner</span>
        <NaGlassRow
          lead={<FitSprite id={pokemon.id} size={33} />}
          title={pokemon.name}
          sub="Your partner"
          trailing={
            <NaButton kind="secondary" size="M" onClick={() => setPickerOpen(true)}>
              Change
            </NaButton>
          }
        />
      </NaSheet>

      {/* 16.1 Friends / 16.2 requests / 16.7 invite: over everything, Settings included. */}
      <FriendsScreen
        open={friendsOpen}
        view={friendsView}
        onClose={() => {
          setFriendsOpen(false);
          void refreshFriends();
        }}
      />
      {/* 17.9 Start over? The one sheet with a red edge round the screen. */}
      <NaSheet
        open={resetOpen}
        onOpenChange={setResetOpen}
        edge="danger"
        title="Start over?"
        body="You'll lose all your Pokémon, items, and coins. This can't be undone."
        primary={{ label: "Yes, reset everything", onClick: doReset }}
        secondary={{ label: "KEEP MY PROGRESS", onClick: () => setResetOpen(false) }}
      >
        <div className="flex justify-center">
          <NaGlossIcon kind="warning" size={64} />
        </div>
      </NaSheet>

      {/* 17.4 Choose your partner: a sheet, not a full screen (Paul 2026-11-30); swipe, then Let's go. */}
      <NaSheet
        open={pickerOpen}
        onOpenChange={(open) => {
          if (!open) suppressSettingsClose();
          setPickerOpen(open);
          if (open) setPartnerPick(pokemon ?? null);
        }}
        title="Choose your partner"
        body="Choose a Pokémon to battle by your side!"
        primary={{
          label: shownPartner && shownPartner.id !== pokemon?.id ? `Let's go, ${shownPartner.name}!` : "Swipe to choose a Pokémon",
          disabled: !shownPartner || shownPartner.id === pokemon?.id,
          onClick: () => {
            if (!shownPartner) return;
            setPokemon(shownPartner);
            suppressSettingsClose();
            setPickerOpen(false);
            toast.success(`${shownPartner.name} is your partner!`);
          },
        }}
      >
        <NaSearchField value={query} onChange={setQuery} placeholder="Search your Pokémon…" />
        <PartnerTypeFilter options={typeOptions} value={typeFilter} onChange={setTypeFilter} />
        {/* Side to side like the region picker (Paul 2026-11-30): the centred one is your pick. */}
        {results.length > 0 && (
          <NaCarousel
            items={results}
            index={partnerIdx}
            onIndex={(i) => setPartnerPick(results[i] ?? null)}
            keyOf={(p) => p.id}
            label="Pokémon"
            card={140}
            render={(p) => (
              <>
                <FitSprite id={p.id} size={60} feet />
                <span className="na-headline w-full truncate text-center text-foreground">{p.name}</span>
                <span className={`na-label rounded-[8px] px-2 py-0.5 ${pokemon?.id === p.id ? "bg-reward-gold text-night-deep" : "invisible"}`}>PARTNER</span>
              </>
            )}
          />
        )}
        {results.length === 0 && (
          <NoResults
            text={partnerPool.length === 0 ? "Catch Pokémon in battle to make them your partner!" : `No Pokémon match "${query.trim() || "that search"}".`}
            suggestions={(() => {
              const first = query.trim().charAt(0).toLowerCase();
              const near = partnerPool.filter((p) => p.name.toLowerCase().startsWith(first));
              return (near.length ? near : partnerPool).slice(0, 3).map((p) => p.name);
            })()}
            onSuggest={(s) => { setQuery(s); setTypeFilter(null); }}
            onClear={() => { setQuery(""); setTypeFilter(null); }}
          />
        )}
      </NaSheet>

      {/* Battlefields (Paul 2026-11-29, decision 1): the face-off backdrops redrawn as pixel battle stages.
          Morning / Evening is free; each themed field is unlocked once (coins + Arena battles), then
          replaces it in every regular and live battle. Full screen: a browsable list. */}
      <NaScreenDialog
        open={backdropPickerOpen}
        onOpenChange={(open) => {
          if (!open) suppressSettingsClose();
          setBackdropPickerOpen(open);
        }}
        title="Battlefield"
      >
        <p className="na-body text-text-secondary">Choose where your battles happen. Unlock a battlefield to fight there!</p>
        <div className="grid grid-cols-2 gap-2.5">
          {[{ id: AUTO_FIELD_ID, label: "Morning / Evening" }, ...VERSUS_BACKDROPS].map((b) => {
            const auto = b.id === AUTO_FIELD_ID;
            const active = auto ? activeField === null : activeField === b.id;
            const owned = ownsBackdrop(b.id, ownedBackdropIds);
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (!owned) {
                    setBackdropToBuy(b.id);
                    return;
                  }
                  setVersusBackdropId(b.id);
                  playSfx("tap");
                  toast.success(`Battlefield set to ${b.label}!`);
                }}
                className={`press overflow-hidden rounded-[18px] text-left ${active ? "border-2 border-reward-gold" : "border border-white/[0.12]"}`}
              >
                <div className="relative aspect-[390/464] w-full overflow-hidden bg-night-deep">
                  {auto ? (
                    <div className="absolute inset-0 flex">
                      {(["morning", "evening"] as const).map((m) => (
                        <img key={m} src={battleFieldSrc(m)} alt="" loading="lazy" className="h-[215%] w-1/2 max-w-none object-cover object-top [image-rendering:pixelated]" />
                      ))}
                    </div>
                  ) : (
                    <img src={battleFieldSrc(b.id)} alt="" loading="lazy" className="absolute left-0 top-0 w-full max-w-none [image-rendering:pixelated]" style={{ filter: owned ? "none" : "brightness(0.45) grayscale(0.4)" }} />
                  )}
                  {/* Its unlock price on the tile itself (Paul 2026-12-01); red where you're still short. */}
                  {!owned && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5">
                      <NaGlossIcon kind="lock" size={30} />
                      <span className="flex flex-col items-center gap-0.5 rounded-xl bg-night-deep/80 px-2 py-1">
                        <span className={`na-number-m flex items-center gap-1 ${coins >= BACKDROP_COIN_COST ? "text-foreground" : "text-danger"}`}>
                          <NaRewardIcon kind="Coin" size={16} /> {BACKDROP_COIN_COST.toLocaleString()}
                        </span>
                        <span className={`na-label ${versusBackdropBattles >= BACKDROP_BATTLE_COST ? "text-foreground" : "text-danger"}`}>
                          + {Math.min(versusBackdropBattles, BACKDROP_BATTLE_COST)}/{BACKDROP_BATTLE_COST} battles
                        </span>
                      </span>
                    </span>
                  )}
                  {active && (
                    <span className="na-fill-gold na-label absolute right-1.5 top-1.5 rounded-full px-2 py-0.5 uppercase text-on-gold">In use</span>
                  )}
                </div>
                <span className={`na-body-strong block truncate px-2.5 py-2 ${active ? "text-foreground" : "text-text-secondary"}`}>{b.label}</span>
              </button>
            );
          })}
        </div>
      </NaScreenDialog>

      {/* Unlock: a sheet, not a tap-to-buy tile — 2,000 coins should never go on a mis-tap. */}
      <NaSheet
        open={backdropToBuy !== null}
        onOpenChange={(o) => !o && setBackdropToBuy(null)}
        title={`Unlock ${backdropToBuy ? versusBackdrop(backdropToBuy).label : "this battlefield"}?`}
        body={`${BACKDROP_COIN_COST.toLocaleString()} coins and ${BACKDROP_BATTLE_COST} Arena battles. You have ${coins.toLocaleString()} coins and ${Math.min(versusBackdropBattles, BACKDROP_BATTLE_COST)} of ${BACKDROP_BATTLE_COST} battles. The battle count starts again after each unlock.`}
        primary={{
          label: "Unlock",
          onClick: () => {
            const id = backdropToBuy;
            setBackdropToBuy(null);
            if (!id) return;
            const res = buyVersusBackdrop(id);
            if (res.ok) {
              playSfx("tap");
              toast.success(`${versusBackdrop(id).label} unlocked!`);
              return;
            }
            toast.error(
              res.reason === "coins"
                ? `You need ${BACKDROP_COIN_COST.toLocaleString()} coins.`
                : res.reason === "battles"
                  ? `Play ${BACKDROP_BATTLE_COST - versusBackdropBattles} more Arena battle${BACKDROP_BATTLE_COST - versusBackdropBattles === 1 ? "" : "s"} first!`
                  : "That battlefield isn't available.",
            );
          },
        }}
        secondary={{ label: "Not yet", onClick: () => setBackdropToBuy(null) }}
      >
        {backdropToBuy && <img src={battleFieldSrc(backdropToBuy)} alt="" className="aspect-[390/300] w-full rounded-[14px] object-cover object-top [image-rendering:pixelated]" />}
      </NaSheet>

      {/* 17.5 Choose your avatar: a sheet, not a full screen (Paul 2026-11-30); swipe, then Save. */}
      <NaSheet
        open={trainerPickerOpen}
        onOpenChange={(open) => {
          if (!open) suppressSettingsClose();
          setTrainerPickerOpen(open);
          if (open) setTrainerPick(trainerSprite);
        }}
        title="Choose your avatar"
        body="Choose how other trainers see you!"
        primary={{
          label: "Save",
          disabled: !shownTrainer || shownTrainer === trainerSprite,
          onClick: () => {
            if (shownTrainer) setTrainerSprite(shownTrainer);
            suppressSettingsClose();
            setTrainerPickerOpen(false);
            toast.success("Looking good!");
          },
        }}
      >
        <NaSearchField value={trainerQuery} onChange={setTrainerQuery} placeholder="Search looks…" />
        {trainerResults.length > 0 ? (
          <NaCarousel
            items={trainerResults}
            index={trainerIdx}
            onIndex={(i) => setTrainerPick(trainerResults[i]?.id ?? null)}
            keyOf={(t) => t.id}
            label="Avatars"
            card={140}
            render={(t) => (
              <>
                <span className="relative block h-[70px] w-[70px] overflow-hidden">
                  <FittedTrainer art={trainerSpriteUrl(t.id)} height={66} cx={35} feetY={69} alt={t.name} />
                </span>
                <span className="na-headline w-full truncate text-center capitalize text-foreground">{t.name}</span>
              </>
            )}
          />
        ) : (
          <NoResults
            text={`No looks match "${trainerQuery.trim()}".`}
            suggestions={(() => {
              const first = trainerQuery.trim().charAt(0).toLowerCase();
              const near = TRAINER_SPRITES.filter((t) => t.name.toLowerCase().startsWith(first));
              return (near.length ? near : TRAINER_SPRITES).slice(0, 3).map((t) => t.name);
            })()}
            onSuggest={setTrainerQuery}
            onClear={() => setTrainerQuery("")}
          />
        )}
      </NaSheet>

      {evolvingFrom && evolvingTo && (
        <EvolutionScreen
          from={evolvingFrom}
          to={evolvingTo}
          onComplete={() => {
            setEvolvingFrom(null);
            setEvolvingTo(null);
            toast.success(`Evolved into ${evolvingTo.name}!`);
          }}
        />
      )}
    </div>
  );
}
