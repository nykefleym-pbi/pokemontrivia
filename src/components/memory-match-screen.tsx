import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { NaButton } from "@/components/na/button";
import { NaRewardTile } from "@/components/na/celebration";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { FitSprite } from "@/components/na/battle";
import { MEMORY_LEVELS, dealBoard, memoryLevelFor, memoryReward, memoryRouteKey, type MemoryCard } from "@/lib/memory-match";
import { ROUTE_REGIONS } from "@/lib/route";
import { useGameStore } from "@/lib/store";
import { useBackLayer } from "@/lib/back-stack";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { answerHaptic, haptic } from "@/lib/haptics";
import { grantXp } from "@/lib/grant-xp";
import { playBattleResult, playBgm, playSfx } from "@/lib/audio";

/** How long a wrong pair stays face up before it turns back. */
const MISS_MS = 800;

/**
 * Memory Match (Paul 2026-12-03): the optional bonus coin on the Home route. One try per route,
 * at the level the route picks: flip two cards at a time and match every pair before the clock
 * runs out (it starts on the first flip, which is also what spends the try).
 */
export function MemoryMatchScreen({ onClose }: { onClose: () => void }) {
  useBackLayer(true, onClose);
  const reduce = useReducedMotion();
  // Read once: the route can't change while this overlay is open.
  const [route] = useState(() => useGameStore.getState().route);
  const routeKey = memoryRouteKey(route);
  const level = memoryLevelFor(route);
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    playBgm("battle_regular");
    return () => {
      setBattleScreenActive(false);
      playBgm("home", { level: useGameStore.getState().level });
    };
  }, [setBattleScreenActive]);

  const cfg = MEMORY_LEVELS[level];
  const [cards] = useState<MemoryCard[]>(() => dealBoard(level, ROUTE_REGIONS[route.region]).cards);
  const [open, setOpen] = useState<string[]>([]); // the 1-2 cards turned up this try
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(cfg.seconds);
  const [started, setStarted] = useState(false);
  const [inARow, setInARow] = useState(0);
  const [result, setResult] = useState<{ cleared: boolean; xp: number; coins: number } | null>(null);
  const missTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function finish(cleared: boolean, left: number) {
    if (result) return;
    const st = useGameStore.getState();
    const r = memoryReward(level, cleared, left, st.level);
    grantXp(r.xp);
    if (r.coins) st.addCoins(r.coins);
    answerHaptic(cleared);
    playSfx(cleared ? "victory" : "defeat");
    playBattleResult("regular", cleared);
    setResult({ cleared, ...r });
  }

  // The clock: runs from the first flip until the board is cleared or time is up.
  useEffect(() => {
    if (!started || result) return;
    if (secondsLeft <= 0) return finish(false, 0);
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [started, secondsLeft, result]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    if (missTimer.current) clearTimeout(missTimer.current);
  }, []);

  function flip(c: MemoryCard) {
    if (result || matched.has(c.face) || open.includes(c.key) || open.length >= 2) return;
    if (!started) {
      setStarted(true);
      // The try is spent on the first flip, so leaving mid-board can't buy a second one.
      useGameStore.getState().markMemoryMatchPlayed(routeKey);
    }
    haptic(10);
    playSfx("tap");
    const next = [...open, c.key];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next.map((k) => cards.find((x) => x.key === k)!);
    if (a.face === b.face) {
      const m = new Set(matched).add(a.face);
      setMatched(m);
      setOpen([]);
      setInARow((n) => n + 1);
      playSfx("correct");
      if (m.size === cards.length / 2) finish(true, secondsLeft);
    } else {
      setInARow(0);
      playSfx("wrong");
      missTimer.current = setTimeout(() => setOpen([]), MISS_MS);
    }
  }

  return (
    <div role="dialog" aria-label="Memory Match" className="na-bg-night fixed inset-0 z-50 flex flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex h-[52px] shrink-0 items-center gap-3 px-4">
        <button type="button" aria-label="Back" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/10 text-foreground">
          <NaIcon name="arrow-left" size={20} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="na-display-s uppercase text-foreground">Memory Match</h1>
          <span className="na-caption text-text-secondary">
            {cfg.label}: {cfg.pairs} pairs in {cfg.seconds} seconds
          </span>
        </div>
        {!result && (
          <span className={`flex items-center gap-1.5 rounded-full py-[5px] pl-2 pr-3 ${secondsLeft <= 10 && started ? "bg-danger/25" : "bg-white/[0.12]"}`}>
            <span className={secondsLeft <= 10 && started ? "text-danger" : "text-reward-gold"}>
              <NaIcon name="clock" size={16} />
            </span>
            <span className="na-label tabular-nums text-foreground">{`${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}</span>
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
        {result ? (
          <Result result={result} onClose={onClose} />
        ) : (
          <>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
              <span
                className={`block h-full rounded-full transition-[width] duration-1000 ease-linear ${secondsLeft <= 10 && started ? "bg-danger" : "na-fill-gold"}`}
                style={{ width: `${(secondsLeft / cfg.seconds) * 100}%` }}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="na-label uppercase text-text-secondary">
                {matched.size} of {cards.length / 2} pairs
              </span>
              {inARow >= 2 && <span className="na-label uppercase text-reward-gold">{inARow} in a row!</span>}
              {!started && <span className="na-caption text-text-secondary">One try! The clock starts on your first flip.</span>}
            </div>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}>
              {cards.map((c) => (
                <Card key={c.key} card={c} up={open.includes(c.key) || matched.has(c.face)} done={matched.has(c.face)} reduce={reduce} onFlip={() => flip(c)} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Card({ card, up, done, reduce, onFlip }: { card: MemoryCard; up: boolean; done: boolean; reduce: boolean; onFlip: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onFlip}
      aria-label={up ? card.label : "Face-down card"}
      aria-pressed={up}
      className={`relative aspect-square w-full rounded-[14px] ${done ? "ring-2 ring-success" : ""}`}
      animate={reduce ? { opacity: done ? 0.85 : 1 } : { rotateY: up ? 0 : 180, opacity: done ? 0.85 : 1 }}
      transition={{ duration: reduce ? 0.15 : 0.3 }}
      style={{ transformStyle: "preserve-3d" }}
    >
      {up ? (
        <span className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-[14px] bg-night-card">
          {card.pokemonId ? (
            <FitSprite id={card.pokemonId} size={64} />
          ) : (
            <img src={card.trainerUrl} alt="" className="h-[86%] w-auto object-contain [image-rendering:pixelated]" draggable={false} />
          )}
        </span>
      ) : (
        // The back: a Poké Ball on red, the same both ways round so the flip never shows a mirrored face.
        <span className="absolute inset-0 flex items-center justify-center rounded-[14px] bg-brand-red shadow-[inset_0_-5px_0_rgb(0_0_0/0.2)]">
          <span className="relative h-9 w-9 rounded-full border-[3px] border-[#111]" style={{ background: "linear-gradient(#f4f6ff 0 46%, #111 46% 54%, #f4f6ff 54%)" }}>
            <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#111] bg-[#f4f6ff]" />
          </span>
        </span>
      )}
    </motion.button>
  );
}

function Result({ result, onClose }: { result: { cleared: boolean; xp: number; coins: number }; onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-3 pt-6 text-center">
      <span className="na-display-l text-foreground">{result.cleared ? "All matched!" : "Time's up!"}</span>
      <p className="na-body text-text-secondary">{result.cleared ? "Great memory!" : "So close! A new board opens on the next route."}</p>
      <div className="flex w-full justify-center gap-2">
        <NaRewardTile label="XP" value={`+${result.xp}`} icon={<NaRewardIcon kind="XP" size={26} />} tone="xp" />
        {result.coins > 0 && <NaRewardTile label="Coins" value={`+${result.coins}`} icon={<NaRewardIcon kind="Coin" size={26} />} tone="gold" />}
      </div>
      <div className="mt-auto flex w-full flex-col gap-2 pt-4">
        <NaButton block onClick={onClose}>
          Continue
        </NaButton>
      </div>
    </div>
  );
}
