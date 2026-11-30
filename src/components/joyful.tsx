import { useEffect, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/**
 * Pet a Pokémon (Paul 2026-11-30): tap it outside battle and it hops, wiggles and
 * pops a heart or two. `cheer` changing (e.g. Play cry) does the same without a tap.
 */
export function Joyful({
  cheer = 0,
  className,
  style,
  children,
  label = "Pet your Pokémon",
}: {
  cheer?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  label?: string;
}) {
  const controls = useAnimationControls();
  const [hearts, setHearts] = useState<number[]>([]);
  const play = () => {
    void controls.start({
      y: [0, -18, 0, -9, 0],
      rotate: [0, -7, 7, -3, 0],
      scaleY: [1, 0.9, 1.06, 0.96, 1],
      transition: { duration: 0.7, ease: "easeOut" },
    });
    const id = Date.now();
    setHearts((h) => [...h.slice(-3), id]);
    setTimeout(() => setHearts((h) => h.filter((x) => x !== id)), 900);
  };
  useEffect(() => {
    if (cheer > 0) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheer]);
  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        haptic(10);
        play();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") play();
      }}
      animate={controls}
      className={cn("cursor-pointer", className)}
      style={{ transformOrigin: "50% 100%", ...style }}
    >
      {children}
      <AnimatePresence>
        {hearts.map((id, i) => (
          <motion.span
            key={id}
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[18%] text-primary"
            initial={{ opacity: 0, y: 0, x: i % 2 ? 6 : -14, scale: 0.5 }}
            animate={{ opacity: [0, 1, 0], y: -38, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85 }}
          >
            <NaIcon name="heart-filled" size={18} />
          </motion.span>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}

/**
 * An earned trophy or badge you can play with (Paul 2026-11-30): tap it and it spins like a
 * coin and bounces. Locked ones stay still.
 */
export function Spinnable({ enabled, children, className }: { enabled: boolean; children: React.ReactNode; className?: string }) {
  const controls = useAnimationControls();
  return (
    <motion.span
      animate={controls}
      onClick={
        enabled
          ? (e) => {
              e.stopPropagation();
              haptic(10);
              void controls.start({
                rotateY: [0, 360, 720],
                scale: [1, 1.25, 1],
                y: [0, -8, 0],
                transition: { duration: 0.8, ease: "easeOut" },
              });
            }
          : undefined
      }
      className={cn("inline-flex", enabled && "cursor-pointer", className)}
      style={{ transformPerspective: 400 }}
    >
      {children}
    </motion.span>
  );
}
