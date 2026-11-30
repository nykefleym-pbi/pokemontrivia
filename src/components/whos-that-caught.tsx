import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { playSfx } from "@/lib/audio";
import { haptic } from "@/lib/haptics";
import { useGameStore } from "@/lib/store";
import { FieldSprite } from "@/components/na/battle";
import { NaButton } from "@/components/na/button";
import { NaWordmark } from "@/components/na/celebration";
import { NaGlossIcon } from "@/components/na/gloss-icon";
import { NaIcon } from "@/components/na/icon";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { NaTypeChip } from "@/components/na/type-chip";
import { findPokemon } from "@/lib/pokemon-data";

export interface CaughtScreenProps {
  /** The species actually registered — the guess in modes that name one. */
  id: number;
  name: string;
  isShiny: boolean;
  /** XP as the SERVER granted it, not a client constant. */
  awardedXp: number;
  rewardName: string;
  rewardIcon: string;
  /** Minutes until the next round opens. */
  nextMin: number;
  onCollect: () => void;
}

/** One reward: its art, what you got, and what kind of reward it is. */
function Tile({ art, title, kind }: { art: ReactNode; title: string; kind: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[14px] bg-night-deep/50 p-2.5 text-center">
      <span className="flex h-10 items-center">{art}</span>
      <span className="na-body-strong line-clamp-1 text-foreground">{title}</span>
      <span className="na-label uppercase text-text-secondary">{kind}</span>
    </div>
  );
}

/**
 * Figma 12.2 "Caught: the Pokémon and the prize". GOTCHA! as on 3.7, the
 * Pokémon with no burst behind it, then the three rewards (shown only now,
 * after a right answer) and when the next round opens.
 */
/** The catch (Paul 2026-11-30: a right answer catches it, as in a battle): the Pokémon turns red and
 *  is pulled into a Poké Ball, the ball wobbles three times and clicks shut, then GOTCHA! */
const CATCH_MS = 2600;

export function WhosThatCaught({
  id,
  name,
  isShiny,
  awardedXp,
  rewardName,
  rewardIcon,
  nextMin,
  onCollect,
}: CaughtScreenProps) {
  const species = findPokemon(id);
  const calm =
    useGameStore((s) => s.reducedMotion) ||
    (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [caught, setCaught] = useState(calm);
  useEffect(() => {
    if (caught) return;
    const t = setTimeout(() => {
      setCaught(true);
      playSfx("reward");
      haptic(40);
    }, CATCH_MS);
    return () => clearTimeout(t);
  }, [caught]);
  return (
    <div className="na-bg-night flex h-full w-full flex-col items-center gap-3 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[calc(env(safe-area-inset-top)+16px)]">
      <motion.div
        initial={{ scale: 1.5, opacity: 0 }}
        animate={caught ? { scale: 1, opacity: 1 } : { scale: 1.5, opacity: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 16 }}
      >
        <NaWordmark kind="caught">GOTCHA!</NaWordmark>
      </motion.div>
      <div className="relative h-[200px] w-[300px] shrink-0">
        {caught ? (
          <motion.div
            className="absolute inset-0"
            initial={calm ? false : { scale: 0.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
          >
            <FieldSprite id={id} shiny={isShiny} k={3.4} cx={150} feetY={0} centerY={100} />
          </motion.div>
        ) : (
          <>
            {/* revealed in colour, then flashed red and drawn into the ball */}
            <motion.div
              className="absolute inset-0"
              style={{ transformOrigin: "150px 150px" }}
              initial={{ scale: 1, opacity: 1, filter: "none" }}
              animate={{
                scale: [1, 1, 0],
                opacity: [1, 1, 0],
                filter: [
                  "none",
                  "sepia(1) saturate(8) hue-rotate(-50deg)",
                  "sepia(1) saturate(8) hue-rotate(-50deg)",
                ],
              }}
              transition={{ duration: 0.9, times: [0, 0.45, 1], delay: 0.35 }}
            >
              <FieldSprite id={id} shiny={isShiny} k={3.4} cx={150} feetY={0} centerY={100} />
            </motion.div>
            <motion.img
              src="/ui/pixel/ball.png"
              alt=""
              className="absolute left-[126px] top-[118px] h-[66px] w-[48px] [image-rendering:pixelated]"
              style={{ transformOrigin: "50% 90%" }}
              initial={{ y: -150, opacity: 0, rotate: -200 }}
              animate={{
                y: [-150, 0, 0, 0, 0, 0, 0],
                opacity: 1,
                rotate: [-200, 0, -22, 18, -14, 10, 0],
              }}
              transition={{
                duration: CATCH_MS / 1000 - 0.2,
                times: [0, 0.18, 0.4, 0.55, 0.7, 0.85, 1],
                ease: "easeOut",
              }}
            />
          </>
        )}
        {caught &&
          [
            [40, 30, 20],
            [250, 20, 24],
            [262, 140, 16],
            [30, 150, 14],
          ].map(([x, y, s], i) => (
            <motion.span
              key={i}
              className="absolute text-success"
              style={{ left: x, top: y }}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.05 * i }}
            >
              <NaIcon name="sparkle" size={s} />
            </motion.span>
          ))}
      </div>
      <motion.div
        className="flex w-full flex-1 flex-col items-center gap-3"
        initial={false}
        animate={{ opacity: caught ? 1 : 0, y: caught ? 0 : 12 }}
      >
        <h1 className="na-display-m text-center text-foreground">
          You caught {isShiny ? "a shiny " : ""}
          {name}!
        </h1>
        {species && (
          <div className="flex gap-1.5">
            {species.types.map((t) => (
              <NaTypeChip key={t} type={t} />
            ))}
          </div>
        )}
        <div className="na-glass flex w-full flex-col gap-2.5 rounded-[18px] p-3.5">
          <span className="na-label text-center uppercase text-text-secondary">Rewards</span>
          <div className="flex gap-2.5">
            <Tile art={<NaRewardIcon kind="XP" size={40} />} title={`+${awardedXp}`} kind="XP" />
            <Tile
              art={
                <img
                  src={rewardIcon}
                  alt={rewardName}
                  className="h-10 w-10 object-contain [image-rendering:pixelated]"
                />
              }
              title={rewardName}
              kind="Item"
            />
            <Tile art={<NaGlossIcon kind="dex" size={36} />} title="Added to" kind="Pokédex" />
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-white/[0.12] py-[5px] pl-2 pr-3">
          <span className="text-info">
            <NaIcon name="clock" size={14} />
          </span>
          <span className="na-label uppercase text-foreground">Next round in {nextMin} min</span>
        </span>
        <div className="min-h-2 flex-1" />
        <NaButton block onClick={onCollect}>
          Home
        </NaButton>
      </motion.div>
    </div>
  );
}
