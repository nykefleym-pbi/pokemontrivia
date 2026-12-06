import { useEffect, useMemo, useRef, useState } from "react";
import type { Trivia } from "@/lib/trivia-core";
import { shuffleAllTriviaOptions } from "@/lib/trivia-core";
import { playSfx } from "@/lib/audio";
import { answerHaptic } from "@/lib/haptics";
import { useGameStore } from "@/lib/store";
import { findPokemon } from "@/lib/pokemon-data";
import { getAbility } from "@/lib/abilities";
import { streakMultiplier, trainerSpriteUrl } from "@/lib/game-data";
import type { BattleFx } from "@/lib/battle-fx/engine";
import {
  FieldSprite,
  FittedTrainer,
  FxCanvas,
  NaBattleField,
  NaCombo,
  NaDamage,
  NaFeedbackBanner,
  NaHpCard,
  NaQuestionPanel,
  type AnswerState,
  type Trim,
} from "@/components/na/battle";
import { NaDailyMarks, type DailyMarkState } from "@/components/na/celebration";

const QUESTION_SECONDS = 20;

export interface PvpBattleResult {
  correct: number;
  total: number;
  timeMs: number;
  maxStreak: number;
}

interface Props {
  questions: Trivia[];
  onFinish: (result: PvpBattleResult) => void;
  /** The friend: name, trainer art and partner Pokémon (null until known, or if they have none). */
  opponent?: { name: string; sprite: string; partnerId: number | null } | null;
}

/**
 * Friend battle (async PvP) in the regular battle's look (Paul 2026-12-06): the field, your
 * partner against your friend's, the question panel. Scoring is unchanged: the frozen question
 * set, a 20 s clock per question, and the correct/streak/time tally handed back at the end.
 * Their HP only shows your progress; nothing hits you back.
 */
export function PvpBattleScreen({ questions: rawQuestions, onFinish, opponent }: Props) {
  // Both players get the same frozen question set; only the option order is
  // randomized per client (correctness is computed locally, so this is safe).
  const questions = useMemo(() => shuffleAllTriviaOptions(rawQuestions), [rawQuestions]);
  const total = questions.length;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [marks, setMarks] = useState<DailyMarkState[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [seconds, setSeconds] = useState(QUESTION_SECONDS);
  const startedAtRef = useRef(Date.now());
  const questionStartRef = useRef(Date.now());
  const advancingRef = useRef(false);

  const player = useGameStore((s) => s.pokemon);
  const abilityId = useGameStore((s) => s.abilityId);
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [setBattleScreenActive]);

  const q = questions[index];

  useEffect(() => {
    questionStartRef.current = Date.now();
    setSeconds(QUESTION_SECONDS);
    advancingRef.current = false;
    const iv = setInterval(() => {
      const left = QUESTION_SECONDS * 1000 - (Date.now() - questionStartRef.current);
      setSeconds(Math.max(0, left / 1000));
      if (left <= 0) {
        clearInterval(iv);
        handleAnswer(-1);
      }
    }, 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Pixel effects: your partner's move lands on your friend's partner on each right answer.
  const fxRef = useRef<BattleFx | null>(null);
  const fxBack = useRef<HTMLCanvasElement>(null);
  const fxFront = useRef<HTMLCanvasElement>(null);
  const fxEls = useRef<{ enemy?: HTMLElement | null; player?: HTMLElement | null; stage?: HTMLElement | null }>({}).current;
  const fxSprites = useRef<Partial<Record<"enemy" | "player", { img: HTMLImageElement; trim: Trim }>>>({}).current;
  const place = { enemy: { k: 1, cx: 143, feet: 107.5 }, player: { k: 1.5, cx: 52, feet: 210 } } as const;
  const onSprite = (side: "enemy" | "player", img: HTMLImageElement, trim: Trim) => {
    fxSprites[side] = { img, trim };
    fxRef.current?.setSprite(side, { img, trim, ...place[side] });
  };
  useEffect(() => {
    if (typeof navigator === "undefined" || /jsdom/i.test(navigator.userAgent)) return; // tests: no canvas
    let live = true;
    import("@/lib/battle-fx/engine")
      .then(({ createBattleFx }) => {
        if (!live || !fxBack.current || !fxFront.current) return;
        const reduced = useGameStore.getState().reducedMotion || matchMedia("(prefers-reduced-motion: reduce)").matches;
        const fx = createBattleFx(fxBack.current, fxFront.current, fxEls, { reduced });
        for (const side of ["enemy", "player"] as const) {
          const s = fxSprites[side];
          if (s) fx.setSprite(side, { ...s, ...place[side] });
        }
        fxRef.current = fx;
      })
      .catch(() => {});
    return () => {
      live = false;
      fxRef.current?.destroy();
      fxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleAnswer(choiceIndex: number) {
    if (advancingRef.current || selected !== null) return;
    advancingRef.current = true;
    setSelected(choiceIndex);
    const isCorrect = choiceIndex === q.correct;
    answerHaptic(isCorrect);
    setMarks((m) => [...m, isCorrect ? "right" : choiceIndex === -1 ? "timeout" : "wrong"]);
    if (isCorrect) {
      playSfx("correct");
      setCorrectCount((c) => c + 1);
      setStreak((s) => {
        const next = s + 1;
        setMaxStreak((m) => Math.max(m, next));
        return next;
      });
      if (player) void fxRef.current?.attack(player.types[0], "player", 0);
    } else {
      playSfx("wrong");
      setStreak(0);
    }
    setTimeout(() => {
      if (index + 1 >= questions.length) {
        onFinish({
          correct: correctCount + (isCorrect ? 1 : 0),
          total: questions.length,
          timeMs: Date.now() - startedAtRef.current,
          maxStreak: Math.max(maxStreak, isCorrect ? streak + 1 : maxStreak),
        });
      } else {
        setIndex((i) => i + 1);
        setSelected(null);
      }
    }, 900);
  }

  if (!q || !player) return null;

  const ability = getAbility(player.types, abilityId);
  const theirs = opponent?.partnerId ? findPokemon(opponent.partnerId) : undefined;
  const hitPts = Math.round(100 / Math.max(1, total));
  const enemyHp = Math.max(0, 100 - correctCount * hitPts);
  const feedback = selected !== null;
  const ok = feedback && selected === q.correct;
  const states: AnswerState[] = q.options.map((_, i) =>
    !feedback ? "default" : i === q.correct ? (selected === i ? "correct" : "reveal") : i === selected ? "wrong" : "dimmed",
  );
  const dailyMarks: DailyMarkState[] = Array.from({ length: total }, (_, i) =>
    i < marks.length ? marks[i] : i === index && !feedback ? "now" : "empty",
  );

  return (
    <div className="relative h-full min-h-0 w-full overflow-hidden bg-night-deep">
      <NaBattleField
        stageRef={(el) => {
          fxEls.stage = el;
        }}
      >
        <FxCanvas ref={fxBack} />
        {theirs ? (
          <FieldSprite
            id={theirs.id}
            k={2}
            cx={286}
            feetY={215}
            spriteRef={(el) => {
              fxEls.enemy = el;
            }}
            onReady={(img, trim) => onSprite("enemy", img, trim)}
          />
        ) : (
          // No partner to show (still loading, or they never picked one): the friend stands there.
          opponent && <FittedTrainer art={trainerSpriteUrl(opponent.sprite)} height={120} cx={286} feetY={215} />
        )}
        <FieldSprite
          id={player.id}
          back
          k={3}
          cx={104}
          feetY={420}
          spriteRef={(el) => {
            fxEls.player = el;
          }}
          onReady={(img, trim) => onSprite("player", img, trim)}
        />
        <FxCanvas ref={fxFront} />
        {/* One Poké Ball per question, filled as you answer (the Daily Quest's marks). */}
        <div className="absolute left-3 top-[18px] w-[366px]">
          <NaDailyMarks marks={dailyMarks} />
        </div>
        <NaHpCard
          side="enemy"
          trainer={opponent?.name ? `${opponent.name}'s` : null}
          name={theirs?.name ?? opponent?.name ?? "Your friend"}
          hp={enemyHp}
          maxHp={100}
          types={theirs?.types ?? []}
          style={{ left: 12, top: 56 }}
        />
        {streak >= 2 && <NaCombo count={streak} multiplier={streakMultiplier(streak)} style={{ left: 12, top: 206 }} />}
        <NaHpCard
          side="player"
          name={player.name}
          hp={100}
          maxHp={100}
          types={player.types}
          abilityName={ability.name}
          abilityDescription={ability.description}
          style={{ left: 178, top: 262 }}
        />
        {ok && <NaDamage key={`hit-${index}`} value={`-${hitPts}`} style={{ left: 120, top: 34 }} />}
      </NaBattleField>
      <NaQuestionPanel
        seconds={seconds}
        maxSeconds={QUESTION_SECONDS}
        category={q.category}
        progress={`${index + 1}/${total}`}
        question={q.question}
        options={q.options}
        states={states}
        disabled={() => feedback}
        onAnswer={handleAnswer}
        banner={
          feedback ? (
            <NaFeedbackBanner
              ok={ok}
              title={ok ? "Correct!" : selected === -1 ? "Time's up" : "Not quite"}
              sub={ok ? `${correctCount} of ${total} right so far` : `The answer: ${q.options[q.correct]}`}
            />
          ) : null
        }
      />
    </div>
  );
}
