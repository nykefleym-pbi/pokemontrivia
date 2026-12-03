import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { NaButton } from "@/components/na/button";
import { NaRewardTile } from "@/components/na/celebration";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { FitSprite } from "@/components/na/battle";
import { MEMORY_LEVELS, dealBoard, memoryReward, type MemoryCard, type MemoryLevel } from "@/lib/memory-match";
import { ROUTE_REGIONS } from "@/lib/route";
import { useGameStore } from "@/lib/store";
import { useBackLayer } from "@/lib/back-stack";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { answerHaptic, haptic } from "@/lib/haptics";
import { grantXp } from "@/lib/grant-xp";
import { playBattleResult, playBgm, playSfx } from "@/lib/audio";

/** How long a wrong pair stays face up before it turns back. */
const MISS_MS = 800;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Memory Match (Paul 2026-12-03): the optional bonus coin on the Home route. Choose a level,
 * flip two cards at a time and match every pair before the clock runs out (it starts on the
 * first flip). The first game of the day pays; later games are practice.
 */
export function MemoryMatchScreen({ onClose }: { onClose: () => void }) {
  useBackLayer(true, onClose);
  const reduce = useReducedMotion();
  const region = useGameStore((s) => ROUTE_REGIONS[s.route.region]);
  const paidToday = useGameStore((s) => s.memoryMatchDay === today());
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    playBgm("battle_regular");
    return () => {
      setBattleScreenActive(false);
      playBgm("home", { level: useGameStore.getState().level });
    };
  }, [setBattleScreenActive]);

  const [level, setLevel] = useState<MemoryLevel | null>(null);
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [open, setOpen] = useState<string[]>([]); // the 1-2 cards turned up this try
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [started, setStarted] = useState(false);
  const [inARow, setInARow] = useState(0);
  const [result, setResult] = useState<{ cleared: boolean; xp: number; coins: number; practice: boolean } | null>(null);
  const missTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function start(l: MemoryLevel) {
    setLevel(l);
    setCards(dealBoard(l, region).cards);
    setOpen([]);
    setMatched(new Set());
    setSecondsLeft(MEMORY_LEVELS[l].seconds);
    setStarted(false);
    setInARow(0);
    setResult(null);
  }

  function finish(cleared: boolean, left: number) {
    if (!level || result) return;
    const practice = paidToday;
    const st = useGameStore.getState();
    const r = memoryReward(level, cleared, left, st.level);
    if (!practice) {
      grantXp(r.xp);
      if (r.coins) st.addCoins(r.coins);
      st.markMemoryMatchPaid(today());
    }
    answerHaptic(cleared);
    playSfx(cleared ? "victory" : "defeat");
    playBattleResult("regular", cleared);
    setResult({ cleared, ...r, practice });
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
    if (!started) setStarted(true);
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

  const cfg = level ? MEMORY_LEVELS[level] : null;
  return (
    <div role="dialog" aria-label="Memory Match" className="na-bg-night fixed inset-0 z-50 flex flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex h-[52px] shrink-0 items-center gap-3 px-4">
        <button type="button" aria-label="Back" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/10 text-foreground">
          <NaIcon name="arrow-left" size={20} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="na-display-s uppercase text-foreground">Memory Match</h1>
          <span className="na-caption text-text-secondary">{paidToday ? "Practice: today's rewards are collected" : "Bonus round!"}</span>
        </div>
        {cfg && !result && (
          <span className={`flex items-center gap-1.5 rounded-full py-[5px] pl-2 pr-3 ${secondsLeft <= 10 && started ? "bg-danger/25" : "bg-white/[0.12]"}`}>
            <span className={secondsLeft <= 10 && started ? "text-danger" : "text-reward-gold"}>
              <NaIcon name="clock" size={16} />
            </span>
            <span className="na-label tabular-nums text-foreground">{`${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}</span>
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
        {!level ? (
          <LevelPicker paidToday={paidToday} onPick={start} />
        ) : result ? (
          <Result result={result} onAgain={() => start(level)} onClose={onClose} onLevels={() => setLevel(null)} />
        ) : (
          <>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
              <span
                className={`block h-full rounded-full transition-[width] duration-1000 ease-linear ${secondsLeft <= 10 && started ? "bg-danger" : "na-fill-gold"}`}
                style={{ width: `${(secondsLeft / cfg!.seconds) * 100}%` }}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="na-label uppercase text-text-secondary">
                {matched.size} of {cards.length / 2} pairs
              </span>
              {inARow >= 2 && <span className="na-label uppercase text-reward-gold">{inARow} in a row!</span>}
              {!started && <span className="na-caption text-text-secondary">The clock starts on your first flip</span>}
            </div>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cfg!.cols}, minmax(0, 1fr))` }}>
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

function LevelPicker({ paidToday, onPick }: { paidToday: boolean; onPick: (l: MemoryLevel) => void }) {
  return (
    <div className="flex flex-col gap-3 pt-2">
      <p className="na-body text-center text-text-secondary">
        Flip two cards at a time and match every pair before time runs out!
        {paidToday ? " Today's rewards are collected, so this one is for practice." : " Today's first game pays XP and coins."}
      </p>
      {(Object.keys(MEMORY_LEVELS) as MemoryLevel[]).map((l) => {
        const c = MEMORY_LEVELS[l];
        return (
          <button key={l} type="button" onClick={() => onPick(l)} className="na-glass flex items-center gap-3 rounded-[18px] px-4 py-3 text-left press">
            <span className="flex flex-1 flex-col">
              <span className="na-headline text-foreground">{c.label}</span>
              <span className="na-caption text-text-secondary">
                {c.pairs} pairs · {c.seconds} seconds
              </span>
            </span>
            <span className="na-label text-reward-gold">+{c.xp} XP</span>
            <NaIcon name="chevron-right" size={18} className="text-text-secondary" />
          </button>
        );
      })}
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

function Result({
  result,
  onAgain,
  onClose,
  onLevels,
}: {
  result: { cleared: boolean; xp: number; coins: number; practice: boolean };
  onAgain: () => void;
  onClose: () => void;
  onLevels: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center gap-3 pt-6 text-center">
      <span className="na-display-l text-foreground">{result.cleared ? "All matched!" : "Time's up!"}</span>
      <p className="na-body text-text-secondary">
        {result.practice ? "Nice practice! Come back tomorrow for more rewards." : result.cleared ? "Great memory!" : "So close! Try an easier level, or go again."}
      </p>
      {!result.practice && (
        <div className="flex w-full justify-center gap-2">
          <NaRewardTile label="XP" value={`+${result.xp}`} icon={<NaRewardIcon kind="XP" size={26} />} tone="xp" />
          {result.coins > 0 && <NaRewardTile label="Coins" value={`+${result.coins}`} icon={<NaRewardIcon kind="Coin" size={26} />} tone="gold" />}
        </div>
      )}
      <div className="mt-auto flex w-full flex-col gap-2 pt-4">
        <NaButton block onClick={onClose}>
          Continue
        </NaButton>
        <NaButton kind="secondary" size="M" block onClick={onAgain}>
          Play again
        </NaButton>
        <NaButton kind="secondary" size="M" block onClick={onLevels}>
          Change level
        </NaButton>
      </div>
    </div>
  );
}
