import { useEffect, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { NaGlossIcon } from "@/components/na/gloss-icon";
import { NaButton } from "@/components/na/button";
import { FitSprite, FittedTrainer } from "@/components/na/battle";
import { useGameStore } from "@/lib/store";
import { useBackLayer } from "@/lib/back-stack";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { GENERATIONS } from "@/lib/dex-rewards";
import { isCaught } from "@/lib/pokedex";
import { trainerSpriteUrl } from "@/lib/game-data";
import { ROUTE_REGIONS, gymTown, regionGyms } from "@/lib/route";

/** How long the roll takes to scroll through once (reduced motion: a plain scrolling list). */
const ROLL_SECONDS = 48;

/**
 * End Credits (Paul 2026-12-02): every gym of a region beaten at ★★★ ends its route. The credits
 * roll the region's Gym Leaders with their aces and gold badges, the Pokémon you caught there and
 * your journey, then send you on to the next region.
 */
export function EndCredits({ region, onClose, onNextRegion }: { region: number; onClose: () => void; onNextRegion: () => void }) {
  useBackLayer(true, onClose);
  const reduce = useReducedMotion();
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [setBattleScreenActive]);
  const trainerName = useGameStore((s) => s.trainerName);
  const partner = useGameStore((s) => s.pokemon);
  const pokedex = useGameStore((s) => s.pokedex);
  const stats = useGameStore((s) => s.stats);
  const badges = useGameStore((s) => s.gymBadges.length);

  // The roll scrolls itself up and stops at the end; touching or wheeling hands it to the player.
  const scrollRef = useRef<HTMLDivElement>(null);
  const heldRef = useRef(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || reduce) return;
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      const max = el.scrollHeight - el.clientHeight;
      if (!heldRef.current && el.scrollTop < max) {
        el.scrollTop += (max / ROLL_SECONDS) * ((t - last) / 1000);
        raf = requestAnimationFrame(step);
      }
      last = t;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const name = ROUTE_REGIONS[region];
  const gyms = regionGyms(region);
  const gen = GENERATIONS.find((g) => g.region === name) ?? GENERATIONS[0];
  const caught = useMemo(() => {
    const ids: number[] = [];
    for (let id = gen.from; id <= gen.to; id++) if (isCaught(pokedex[id])) ids.push(id);
    return ids;
  }, [gen, pokedex]);

  const roll = (
    <div className="flex flex-col items-center gap-12 px-6 pb-16 pt-24 text-center">
      <div className="flex flex-col items-center gap-2">
        <NaGlossIcon kind="crown" size={56} />
        <span className="na-label uppercase tracking-[0.2em] text-reward-gold">{name}</span>
        <h1 className="na-display-xl text-foreground">Mastered!</h1>
        <p className="na-body text-text-secondary">Every Gym Leader beaten at ★★★.</p>
      </div>

      <section className="flex flex-col items-center gap-3">
        <span className="na-label uppercase tracking-[0.2em] text-text-secondary">Starring</span>
        <span className="na-display-m text-foreground">{trainerName || "You"}</span>
        {partner && (
          <span className="flex flex-col items-center gap-1">
            <FitSprite id={partner.id} size={96} feet />
            <span className="na-headline text-foreground">and {partner.name}</span>
          </span>
        )}
      </section>

      <section className="flex w-full max-w-[340px] flex-col items-center gap-5">
        <span className="na-label uppercase tracking-[0.2em] text-text-secondary">The Gym Leaders</span>
        {gyms.map((g) => (
          <div key={g.id} className="flex w-full items-center gap-3 text-left">
            <span className="relative h-[72px] w-[60px] shrink-0">
              <FittedTrainer art={trainerSpriteUrl(g.trainerSpriteId)} height={70} cx={30} feetY={72} alt="" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="na-headline text-foreground">{g.name}</span>
              <span className="na-caption text-text-secondary">{gymTown(g)}</span>
              <span className="na-caption text-reward-gold">{g.badge} ★★★</span>
            </span>
            <FitSprite id={g.signaturePokemonId} size={48} />
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-reward-gold bg-night-card shadow-[0_0_12px_rgb(255_200_61/0.45)]">
              <img src={g.badgeIconUrl} alt="" className="h-7 w-7 object-contain" />
            </span>
          </div>
        ))}
      </section>

      <section className="flex w-full max-w-[340px] flex-col items-center gap-3">
        <span className="na-label uppercase tracking-[0.2em] text-text-secondary">Pokémon caught in {name}</span>
        <span className="na-display-m text-foreground">
          {caught.length} of {gen.to - gen.from + 1}
        </span>
        <div className="grid grid-cols-6 gap-1.5">
          {caught.slice(0, 48).map((id) => (
            <FitSprite key={id} id={id} size={44} />
          ))}
        </div>
        {caught.length > 48 && <span className="na-caption text-text-secondary">and {caught.length - 48} more!</span>}
      </section>

      <section className="flex flex-col items-center gap-2">
        <span className="na-label uppercase tracking-[0.2em] text-text-secondary">Your journey</span>
        <span className="na-body text-foreground">{stats.wins} battles won</span>
        <span className="na-body text-foreground">Best streak: {stats.bestStreak} in a row</span>
        <span className="na-body text-foreground">{badges} gym badges</span>
      </section>

      <div className="flex flex-col items-center gap-2">
        <span className="na-display-l text-foreground">Thanks for playing!</span>
        <span className="na-body text-text-secondary">A new adventure waits in the next region.</span>
      </div>
    </div>
  );

  return (
    <div role="dialog" aria-label={`${name} End Credits`} className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-night-deep pt-[env(safe-area-inset-top)]">
      {/* A field of gold stars behind the roll. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 18%, #ffc83d 1.5px, transparent 2.5px), radial-gradient(circle at 78% 9%, #fff 1px, transparent 2px), radial-gradient(circle at 40% 62%, #ffc83d 1px, transparent 2px), radial-gradient(circle at 88% 74%, #fff 1.5px, transparent 2.5px), radial-gradient(circle at 25% 88%, #ffc83d 1px, transparent 2px), radial-gradient(ellipse 80% 50% at 50% 0%, rgb(255 200 61 / 0.18), transparent 70%)",
          backgroundSize: "180px 220px, 240px 260px, 200px 180px, 260px 240px, 220px 200px, 100% 100%",
        }}
      />
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+12px)] z-10 flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-foreground"
      >
        <span className="na-label uppercase">Skip</span>
        <NaIcon name="chevron-right" size={14} />
      </button>
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-y-auto"
        onPointerDown={() => (heldRef.current = true)}
        onWheel={() => (heldRef.current = true)}
      >
        {!reduce && <div aria-hidden className="h-[55vh]" />}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.8 } }}>
          {roll}
        </motion.div>
      </div>
      <div className="relative flex flex-col gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
        <NaButton kind="gold" block onClick={onNextRegion}>
          Choose your next region
        </NaButton>
        <NaButton kind="secondary" size="M" block onClick={onClose}>
          Close
        </NaButton>
      </div>
    </div>
  );
}
