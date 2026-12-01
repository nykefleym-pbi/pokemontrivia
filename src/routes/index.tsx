import { pageHead } from "@/lib/seo";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { useGameStore } from "@/lib/store";
import {
  STARTING_PARTNERS,
  getEvolutionTargets,
  type PokeEntry,
} from "@/lib/pokemon-data";
import { matchesPartnerSearch } from "@/lib/partner-filter";
import { getAbilityById, rollAbilityId } from "@/lib/abilities";
import { PokemonSprite } from "@/components/game-ui";
import { AppIcon } from "@/components/app-icon";
import { UI_ICON } from "@/lib/app-icons";
import { NaButton } from "@/components/na/button";
import { NaTypeChip } from "@/components/na/type-chip";
import { setPendingReferral } from "@/lib/pending-referral";
import { NoResults } from "@/components/na/no-results";
import { NaCarousel } from "@/components/na/carousel";
import { FitSprite } from "@/components/na/battle";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/")({
  head: () => pageHead("/"),
  component: SplashPage,
  validateSearch: (s: Record<string, unknown>): { ref?: string } =>
    typeof s.ref === "string" ? { ref: s.ref } : {},
});

/*
 * The first session, as the Figma flow "First session" draws it:
 *   1.1 Landing (Play now) -> 1.2 Pick a partner -> the first battle, as a guest
 *   -> 1.5 first win -> 1.6 save a trainer name (SaveProgressSheet).
 * Play first, name later (decision 5, option 1). An invite link skips the
 * landing and keeps its code until the name is saved (flow "Invite link").
 */
function SplashPage() {
  const hasOnboarded = useGameStore((s) => s.hasOnboarded);
  const navigate = useNavigate();
  const { ref: refCode } = Route.useSearch();
  const [step, setStep] = useState<"landing" | "partner">(refCode ? "partner" : "landing");
  // Set when the partner picker starts the first battle itself. Without it the
  // redirect below — which fires the moment the guest session marks the player
  // onboarded — replaced that navigation with Home (autostart=0), so "Let's go"
  // (and the old "Play as Guest") landed on the hub instead of in a battle.
  const startingBattle = useRef(false);

  useEffect(() => {
    if (refCode) setPendingReferral(refCode);
  }, [refCode]);

  useEffect(() => {
    if (hasOnboarded && !startingBattle.current) {
      navigate({ to: "/battle", search: { autostart: 0 } as never });
    }
  }, [hasOnboarded, navigate]);

  if (hasOnboarded) return null;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      <AnimatePresence mode="wait">
        {step === "landing" ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="h-full w-full"
          >
            <Landing onPlay={() => setStep("partner")} />
          </motion.div>
        ) : (
          <motion.div
            key="partner"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="h-full w-full"
          >
            <PartnerPicker
              referred={Boolean(refCode)}
              onStart={() => {
                startingBattle.current = true;
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** 1.1 Landing: see it, then play. */
function Landing({ onPlay }: { onPlay: () => void }) {
  return (
    // Figma 1.1: padding 16 / 20 / 24, 14 between; logo 230×130, clip 350×300, button 56 at the foot.
    <div className="flex h-full w-full flex-col items-center gap-3.5 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+16px)]">
      <h1 className="flex h-[130px] w-[230px] shrink-0 items-center justify-center">
        <AppIcon src={UI_ICON.appLogo} alt="Pokémon Trivia Battle" className="h-[130px] w-[230px] object-contain" eager />
      </h1>
      {/* The battle clip: a question, a right answer, a hit, the combo, a miss
          and a knockout, then the logo. Muted and looping; the poster is its
          first frame, so a phone that blocks autoplay still shows a battle. */}
      <div className="na-glow-gold relative aspect-[7/6] w-full max-w-[350px] shrink-0 overflow-hidden rounded-3xl border-[1.5px] border-reward-gold/60">
        <video
          className="h-full w-full object-cover"
          src="/onboarding/battle-preview.mp4"
          poster="/onboarding/battle-preview-poster.jpg"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="A battle: answer right to attack, combos hit harder, and a knockout wins"
        />
      </div>
      <p className="na-title w-[250px] text-center text-foreground">
        Prove your Pokémon knowledge in battle!
      </p>
      <p className="na-body text-center text-text-secondary">
        Answer trivia, defeat trainers, catch Pokémon, and build your team!
      </p>
      <div className="min-h-0 flex-1" />
      <NaButton block className="shrink-0" onClick={onPlay}>
        Play now
      </NaButton>
      <p className="na-caption shrink-0 text-center text-text-muted">No sign-up required!</p>
    </div>
  );
}

/** The three great first picks (1.2): the Kanto starters, in dex order. */
const FIRST_PICK_IDS = [1, 4, 7];

/** "Grows into Ivysaur, then Venusaur" (Figma 1.2); branches read "A or B". */
function evolutionLine(p: PokeEntry): string {
  const stages: string[] = [];
  let cur: PokeEntry | undefined = p;
  for (let i = 0; i < 3 && cur; i++) {
    const next = getEvolutionTargets(cur);
    if (next.length === 0) break;
    stages.push(next.map((n) => n.name).join(" or "));
    cur = next.length === 1 ? next[0] : undefined;
  }
  if (stages.length === 0) return "Fully grown: ready to battle!";
  return `Grows into ${stages.join(", then ")}`;
}

/** "gets back 2 HP…": the ability's own line, read on from its name. */
const afterColon = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** 1.2 Pick a partner. */
function PartnerPicker({ referred, onStart }: { referred: boolean; onStart: () => void }) {
  const navigate = useNavigate();
  const firstPicks = useMemo(
    () =>
      FIRST_PICK_IDS.map((id) => STARTING_PARTNERS.find((p) => p.id === id)).filter(
        (p): p is PokeEntry => Boolean(p),
      ),
    [],
  );
  const [query, setQueryRaw] = useState("");
  const [idx, setIdx] = useState(0);
  const setQuery = (q: string) => {
    setQueryRaw(q);
    setIdx(0);
  };

  const list = useMemo(
    () =>
      query.trim()
        ? STARTING_PARTNERS.filter((p) => matchesPartnerSearch(p, query)).slice(0, 9)
        : firstPicks,
    [query, firstPicks],
  );
  // The centred card is the pick (the same carousel as Profile's partner picker, Paul 2026-12-01).
  const pick: PokeEntry | null = list[Math.min(idx, list.length - 1)] ?? null;
  // Rolled once per selection, so the ability shown is the one the partner gets.
  const abilityId = useMemo(() => (pick ? rollAbilityId(pick.types) : null), [pick]);
  const ability = getAbilityById(abilityId);

  function choose() {
    if (!pick) return;
    onStart();
    useGameStore.getState().startGuestSession(pick, abilityId ?? undefined);
    track("onboard_play_first", { starter: pick.name, referred });
    navigate({ to: "/battle", search: { autostart: 1 } as never });
  }

  return (
    <div className="flex h-full w-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-[calc(env(safe-area-inset-top)+12px)]">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <h1 className="na-display-m text-foreground">Choose your partner</h1>
        <p className="na-body text-text-secondary">
          Your adventure starts here! Battle trainers and help your Pokémon evolve.
        </p>
        {!query.trim() && <p className="na-label uppercase text-text-secondary">Great first picks</p>}

        {list.length > 0 && (
          // px-1: the carousel bleeds 20 px each side, this column pads 16.
          <div className="px-1">
            <NaCarousel
              items={list}
              index={Math.min(idx, list.length - 1)}
              onIndex={setIdx}
              keyOf={(p) => p.id}
              label="Pokémon"
              card={140}
              render={(p) => (
                <>
                  <FitSprite id={p.id} size={60} feet />
                  <span className="na-headline w-full truncate text-center text-foreground">{p.name}</span>
                  <span className="flex flex-wrap justify-center gap-1">
                    {p.types.map((t) => (
                      <NaTypeChip key={t} type={t} />
                    ))}
                  </span>
                </>
              )}
            />
          </div>
        )}
        {pick && (
          <div className="na-glass flex flex-col gap-1.5 rounded-[18px] p-3.5">
            <span className="na-caption text-text-secondary">{evolutionLine(pick)}</span>
            {ability && (
              <span className="flex items-start gap-1.5">
                <NaIcon name="sparkle" size={16} className="mt-0.5 shrink-0 text-foreground" />
                <span className="na-caption text-foreground">
                  {ability.name}: {afterColon(ability.description)}
                </span>
              </span>
            )}
          </div>
        )}
        {list.length === 0 && (
          <NoResults
            text={`No partners match "${query.trim()}".`}
            suggestions={(() => {
              const first = query.trim().charAt(0).toLowerCase();
              const near = STARTING_PARTNERS.filter((p) => p.name.toLowerCase().startsWith(first)).slice(0, 3);
              return (near.length ? near : firstPicks.slice(0, 3)).map((p) => p.name);
            })()}
            onSuggest={setQuery}
            onClear={() => setQuery("")}
          />
        )}

        <label className="flex h-12 w-full shrink-0 items-center gap-2.5 rounded-[14px] border border-white/[0.12] bg-white/[0.08] px-3.5">
          <NaIcon name="search" size={20} className="shrink-0 text-text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find your Pokémon…"
            aria-label="Find your Pokémon"
            className="na-body w-full bg-transparent text-foreground outline-none placeholder:text-text-muted"
          />
        </label>
      </div>

      <NaButton block className="mt-4 shrink-0" disabled={!pick} onClick={choose}>
        {pick ? `Let's go, ${pick.name}!` : "Choose a partner"}
      </NaButton>
    </div>
  );
}
