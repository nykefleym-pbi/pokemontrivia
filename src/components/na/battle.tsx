import * as React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { NaIcon } from "@/components/na/icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { NaTypeChip } from "@/components/na/type-chip";
import { NaGlossIcon } from "@/components/na/gloss-icon";
import { cn } from "@/lib/utils";
import type { PokeType } from "@/lib/pokemon-data";

/**
 * The battle screen from Figma 3.2 / 3.3 / 3.5, on its own coordinates: a
 * 390 x 504 pixel battlefield (dev/assets/out/bg-*-ext), the opponent at 2 pt
 * per pixel standing on its pad (feet at 286, 215), your partner from behind
 * at 3 pt (feet at 104, 420), the glass HP cards at (12, 56) and (178, 262),
 * the combo meter under the opponent's card. The question panel overlaps the
 * field from 436 down.
 */

/** The built-in stages, or an unlocked battlefield's id (public/battle/field/bg-<id>-tall.png). */
export type FieldMode = "morning" | "evening" | "gym" | "elite" | "raid" | (string & {});

/** Each type's move, as named in the design (dev/assets/out/manifest.json "moves"). */
export const MOVE_BY_TYPE: Record<string, string> = {
  normal: "Tackle", fire: "Flamethrower", water: "Water Gun", electric: "Thunderbolt", grass: "Razor Leaf",
  ice: "Icy Wind", fighting: "Karate Chop", poison: "Sludge Bomb", ground: "Earth Power", flying: "Gust",
  psychic: "Psybeam", bug: "X-Scissor", rock: "Rock Slide", ghost: "Shadow Ball", dragon: "Dragon Breath",
  dark: "Crunch", steel: "Flash Cannon", fairy: "Dazzling Gleam",
};

// ------------------------------------------------------------------ sprites
export type Trim = { x: number; y: number; w: number; h: number };
type Trimmed = { trim: Trim; img: HTMLImageElement };
const TRIM_CACHE = new Map<string, Trimmed>();

/** The visible box of a sprite (its pixels with any alpha), so it stands on its pad like the design's trimmed art. */
function useTrim(src: string): Trimmed | null {
  const [trim, setTrim] = useState<Trimmed | null>(() => TRIM_CACHE.get(src) ?? null);
  useEffect(() => {
    if (TRIM_CACHE.has(src)) return setTrim(TRIM_CACHE.get(src)!);
    let live = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      let t: Trim = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext("2d")!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++)
            if (d[(y * c.width + x) * 4 + 3] > 8) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
        if (x1 >= 0) t = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      } catch {
        /* a tainted canvas: fall back to the whole image */
      }
      TRIM_CACHE.set(src, { trim: t, img });
      if (live) setTrim({ trim: t, img });
    };
    img.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  return trim;
}

function spriteUrl(id: number, shiny: boolean, back: boolean) {
  return `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${back ? "back/" : ""}${shiny ? "shiny/" : ""}${id}.png`;
}

/** A Pokémon on the field: k pt per sprite pixel, centred on cx with its feet at feetY. */
export function FieldSprite({
  id,
  shiny = false,
  back = false,
  k,
  cx,
  feetY,
  centerY,
  className,
  style,
  spriteRef,
  onReady,
  children,
  fit,
}: {
  id: number;
  shiny?: boolean;
  back?: boolean;
  /** pt per sprite pixel; with `fit`, the most it may be. */
  k: number;
  /** Shrink a big Pokémon so its visible pixels fit this box (the Pokédex dome). */
  fit?: { w: number; h: number };
  cx: number;
  feetY: number;
  /** Centre the visible sprite on this y instead of standing it on feetY (a hovering boss). */
  centerY?: number;
  className?: string;
  style?: React.CSSProperties;
  /** The box the effects move (lunge, knock-back, white flash). */
  spriteRef?: (el: HTMLDivElement | null) => void;
  /** The loaded image and its visible box, for the effects' body mask. */
  onReady?: (img: HTMLImageElement, trim: Trim) => void;
  children?: React.ReactNode;
}) {
  const [src, setSrc] = useState(() => spriteUrl(id, shiny, back));
  useEffect(() => setSrc(spriteUrl(id, shiny, back)), [id, shiny, back]);
  const tr = useTrim(src);
  useEffect(() => {
    if (tr) onReady?.(tr.img, tr.trim);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tr]);
  if (!tr) return null;
  const t = tr.trim;
  if (fit) k = Math.min(k, fit.w / t.w, fit.h / t.h);
  return (
    <div
      ref={spriteRef}
      className={cn("absolute", className)}
      style={{ left: cx - (t.w * k) / 2, top: centerY != null ? centerY - (t.h * k) / 2 : feetY - t.h * k, width: t.w * k, height: t.h * k, ...style }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        crossOrigin="anonymous"
        onError={() => setSrc(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? "shiny/" : ""}${id}.png`)}
        className="pointer-events-none absolute max-w-none select-none [image-rendering:pixelated]"
        style={{ left: -t.x * k, top: -t.y * k, width: 96 * k, height: 96 * k }}
      />
      {children}
    </div>
  );
}

/** A sprite trimmed to its pixels and fitted into a size x size box, centred (the design's Pokémon art in cells and rows). */
/** The sprite trimmed to the Pokémon and fitted in a size box: centred, or standing on the box's bottom edge. */
export function FitSprite({ id, shiny = false, size, className, feet = false }: { id: number; shiny?: boolean; size: number; className?: string; feet?: boolean }) {
  const src = spriteUrl(id, shiny, false);
  const tr = useTrim(src);
  if (!tr) return <span className="block shrink-0" style={{ width: size, height: size }} />;
  const t = tr.trim;
  const k = size / Math.max(t.w, t.h);
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      <img
        src={src}
        alt=""
        draggable={false}
        crossOrigin="anonymous"
        className={cn("pointer-events-none absolute max-w-none select-none [image-rendering:pixelated]", className)}
        style={{ left: (size - t.w * k) / 2 - t.x * k, top: (feet ? size - t.h * k : (size - t.h * k) / 2) - t.y * k, width: 96 * k, height: 96 * k }}
      />
    </span>
  );
}

// ------------------------------------------------------------------ the field
/**
 * The stage: the 390-wide field scaled to the phone's width only, so it never moves or
 * resizes with the question (Paul, 2026-11-28). The art is one picture 1000 pt tall (the
 * plugin's field carried on below the 464 pt battle area, never mirrored), so it reaches the
 * bottom of any phone; the question panel sits over the lower part.
 */
export function NaBattleField({
  mode = "morning",
  padsIn = true,
  stageRef,
  night = false,
  children,
}: {
  /** 3.1 / 3.7: plain night under the field instead of the extended art (no question panel covers it). */
  night?: boolean;
  mode?: FieldMode;
  /** 3.1: the platforms rise in after the trainer intro. */
  padsIn?: boolean;
  /** The 390 x 504 stage, which the effects shake. */
  stageRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth || 390, h: el.clientHeight || 844 }));
    ro.observe(el);
    setBox({ w: el.clientWidth || 390, h: el.clientHeight || 844 });
    return () => ro.disconnect();
  }, []);
  const s = box.w / 390;
  const tall = Math.max(504, Math.ceil(box.h / s)); // the stage reaches the bottom of the screen
  // the plugin's stage art carried on to 1000 pt as one picture (render-assets.mjs, bg-<mode>-tall)
  const bg = `/battle/field/bg-${mode}-tall.png`;
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden bg-night-deep">
      <div
        ref={stageRef}
        className="absolute left-0 top-0"
        style={{ width: 390, height: 504, transform: `scale(${s})`, transformOrigin: "top left" }}
      >
        {night ? (
          <img src={bg} alt="" className="absolute left-0 top-0 h-[1000px] w-[390px] max-w-none [image-rendering:pixelated] [clip-path:inset(0_0_536px_0)]" draggable={false} />
        ) : (
          <img src={bg} alt="" className="absolute left-0 top-0 h-[1000px] w-[390px] max-w-none [image-rendering:pixelated]" draggable={false} />
        )}
        {/* BG/Arena vignette (Figma: dark at the top, clear over the field, darker toward the panel) */}
        <div
          className="absolute inset-x-0 top-0"
          style={{ height: night ? 504 : tall, background: "linear-gradient(180deg, rgb(7 10 26 / 0.8) 0px, rgb(7 10 26 / 0) 151px, rgb(7 10 26 / 0) 312px, rgb(7 10 26 / 0.7) 504px, rgb(7 10 26 / 0.7) 100%)" }}
        />
        {[
          { src: `/battle/field/pad-enemy-${mode}.png`, box: { left: 210, top: 190, width: 152, height: 58 } },
          { src: `/battle/field/pad-player-${mode}.png`, box: { left: 0, top: 388, width: 208, height: 72 } },
        ].map((p) => (
          <img
            key={p.src}
            src={p.src}
            alt=""
            draggable={false}
            className="absolute max-w-none transition-[translate,opacity] duration-[450ms] ease-out [image-rendering:pixelated]"
            style={{ ...p.box, translate: padsIn ? "0 0" : "0 36px", opacity: padsIn ? 1 : 0 }}
          />
        ))}
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ HP card
/** Figma "HP card": glass, 200 wide; trainer, name + HP, types, bar with a lagging ghost, ability. */
export function NaHpCard({
  side,
  trainer,
  name,
  hp,
  maxHp,
  types,
  abilityName,
  abilityDescription,
  pulse,
  danger,
  testId,
  style,
  shiny,
  lead,
  children,
}: {
  shiny?: boolean;
  /** Before the name (15.2: the live dot). */
  lead?: React.ReactNode;
  /** Under the ability (live battles: stat changes). */
  children?: React.ReactNode;
  side: "enemy" | "player";
  trainer?: string | null;
  name: string;
  hp: number;
  maxHp: number;
  types: PokeType[];
  abilityName?: string | null;
  abilityDescription?: string | null;
  /** The ability just worked: green rim and its effect ("+2 HP"). */
  pulse?: string | null;
  /** Type disadvantage: a red rim (it was the old card's border too). */
  danger?: boolean;
  testId?: string;
  style?: React.CSSProperties;
}) {
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  // The ghost segment trails the live bar and drains over 400 ms.
  const [ghost, setGhost] = useState(pct);
  useEffect(() => {
    if (pct >= ghost) return setGhost(pct);
    const t = setTimeout(() => setGhost(pct), 400);
    return () => clearTimeout(t);
  }, [pct, ghost]);
  return (
    <div
      className={cn(
        "absolute flex w-[200px] flex-col gap-1.5 rounded-2xl border bg-night-deep/60 px-3 pb-3 pt-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_12px_32px_rgb(0_0_0/0.35)] backdrop-blur-xl",
        danger ? "border-danger" : "border-white/[0.16]",
      )}
      style={style}
    >
      {side === "enemy" && trainer && <span className="na-caption truncate text-text-secondary">{trainer}</span>}
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
        {lead}
        {shiny ? (
          // 14.2: a shiny's name turns gold, with stars after it (no SHINY tag)
          <span className="flex min-w-0 items-center gap-0.5">
            <span className="na-headline truncate text-reward-gold">{name}</span>
            <NaIcon name="sparkle" size={16} className="shrink-0 text-reward-gold" />
            <NaIcon name="sparkle" size={11} className="-mt-2.5 shrink-0 text-reward-gold" />
          </span>
        ) : (
          <span className="na-headline truncate text-foreground">{name}</span>
        )}
        </span>
        <span className="na-number-m shrink-0 text-foreground" data-testid={testId && `${testId}-hp`}>
          {Math.round(hp)}
        </span>
      </div>
      <div className="flex gap-1.5">
        {types.map((t) => (
          <NaTypeChip key={t} type={t} />
        ))}
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-[5px] bg-night-base">
        <div className="absolute inset-y-0 left-0 rounded-[5px] bg-[rgb(244_246_255/0.55)] transition-[width] duration-300" style={{ width: `${ghost}%` }} />
        <div
          className={`absolute inset-y-0 left-0 rounded-[5px] transition-[width] duration-200 ${pct > 50 ? "na-hp-healthy" : pct > 20 ? "na-hp-warn" : "na-hp-low"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {abilityName && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex max-w-full items-center gap-[5px] self-start rounded-full border bg-white/[0.12] py-1 pl-1.5 pr-2 press",
                pulse != null ? "border-success na-glow-success" : "border-white/[0.22]",
              )}
            >
              <NaIcon name="sparkle" size={16} className="shrink-0 text-reward-gold" />
              <span className="na-label truncate uppercase text-foreground">{abilityName}</span>
              {pulse ? <span className="na-label shrink-0 text-success">{pulse}</span> : <NaIcon name="info" size={14} className="shrink-0 text-text-secondary" />}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align={side === "player" ? "end" : "start"}
            className="w-56 rounded-2xl border border-reward-gold/60 bg-night-raised p-3 text-foreground"
          >
            <div className="flex items-center gap-1.5">
              <NaIcon name="sparkle" size={16} className="text-reward-gold" />
              <span className="na-headline">{abilityName}</span>
            </div>
            {abilityDescription && <p className="na-body mt-1 text-text-secondary">{abilityDescription}</p>}
          </PopoverContent>
        </Popover>
      )}
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ combo + damage
/** Figma "Combo meter": ×1.2 / 2 IN A ROW / five pips, under the opponent's card. */
export function NaCombo({ count, multiplier, style }: { count: number; multiplier: number; style?: React.CSSProperties }) {
  return (
    <div
      className="na-glow-gold absolute flex flex-col items-center gap-0.5 rounded-[18px] border-[1.5px] border-reward-gold/70 bg-night-deep/65 px-3.5 py-2"
      style={style}
    >
      <span className="na-display-m text-reward-gold">×{multiplier.toFixed(1)}</span>
      <span className="na-label uppercase text-text-secondary">{count} in a row</span>
      <span className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-[7px] w-[7px] rounded-full ${i < Math.min(5, count) ? "bg-reward-gold" : "bg-white/20"}`} />
        ))}
      </span>
    </div>
  );
}

/** Figma "Damage number": white numerals, a dark outline, and a callout pill when it is special. */
export function NaDamage({ value, caption, tone, style }: { value: string; caption?: string | null; tone?: "gold" | "brand" | "glass"; style?: React.CSSProperties }) {
  return (
    <div className="pointer-events-none absolute z-30 flex animate-float-up flex-col items-center gap-1" style={style}>
      <span
        className="na-display-l text-foreground"
        style={{ WebkitTextStroke: "4px #070a1a", paintOrder: "stroke fill", textShadow: "0 2px 0 rgb(0 0 0 / 0.45)" }}
      >
        {value}
      </span>
      {caption && (
        <span
          className={`na-label rounded-full px-2.5 py-1 uppercase ${
            tone === "brand" ? "na-fill-brand text-foreground" : tone === "glass" ? "bg-night-deep/80 text-foreground" : "na-fill-gold text-on-gold"
          }`}
        >
          {caption}
        </span>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ question panel
export type AnswerState = "default" | "correct" | "wrong" | "reveal" | "dimmed" | "struck";

const KEY_CLS: Record<AnswerState, string> = {
  default: "bg-white/10 text-text-secondary",
  struck: "bg-white/10 text-text-muted",
  dimmed: "bg-white/10 text-text-muted",
  correct: "bg-[rgb(5_38_26/0.14)] text-[#05261a]",
  wrong: "bg-danger text-night-base",
  reveal: "bg-success text-[#05261a]",
};
const TILE_CLS: Record<AnswerState, string> = {
  default: "bg-night-card border border-white/10 shadow-[0_4px_0_#04060f,inset_0_1px_0_rgb(255_255_255/0.1)]",
  struck: "bg-night-card border border-white/10 opacity-50 line-through",
  dimmed: "bg-night-card border border-white/10 opacity-50 shadow-[0_4px_0_#04060f]",
  correct: "na-answer-correct",
  wrong: "na-answer-wrong",
  reveal: "na-answer-reveal shadow-[0_4px_0_#04060f]",
};

/** Figma "Timer chip": a ring and the seconds. */
export function NaTimerChip({ seconds, max }: { seconds: number; max: number }) {
  const f = Math.max(0, Math.min(1, seconds / Math.max(1, max)));
  const C = 2 * Math.PI * 8.5;
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-white/10 py-1 pl-1.5 pr-3">
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
        <circle cx="11" cy="11" r="8.5" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="3" />
        <circle
          cx="11"
          cy="11"
          r="8.5"
          stroke={f > 0.25 ? "#FFC83D" : "#FF5C8A"}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${C * f} ${C}`}
          transform="rotate(-90 11 11)"
        />
      </svg>
      <span className="na-number-m text-foreground">{Math.ceil(seconds)}</span>
      <span className="na-label text-text-secondary">s</span>
    </span>
  );
}

/** Figma "Question panel": header (timer, category, bag, Q#), the question, four answer tiles. */
export function NaQuestionPanel({
  seconds,
  maxSeconds,
  category,
  progress,
  bag,
  question,
  options,
  states,
  disabled,
  onAnswer,
  banner,
  panelRef,
}: {
  seconds: number;
  maxSeconds: number;
  category: string;
  progress: string;
  bag?: React.ReactNode;
  question: string;
  options: string[];
  states: AnswerState[];
  disabled: (i: number) => boolean;
  onAnswer: (i: number) => void;
  banner?: React.ReactNode;
  panelRef?: React.Ref<HTMLDivElement>;
}) {
  // Desktop keys (Figma 8.2): Up / Down select, Space submits, 1–4 or A–D answer at once, Ctrl opens the bag.
  const [sel, setSel] = useState<number | null>(null);
  const bagRef = useRef<HTMLSpanElement>(null);
  useEffect(() => setSel(null), [question]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Control") return void bagRef.current?.querySelector("button")?.click();
      const k = e.key.length === 1 ? e.key.toLowerCase() : "";
      const direct = k ? Math.max("1234".indexOf(k), "abcd".indexOf(k)) : -1;
      if (direct >= 0 && direct < options.length) {
        if (!disabled(direct)) {
          e.preventDefault();
          onAnswer(direct);
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        let i = sel ?? (step > 0 ? -1 : options.length);
        for (let n = 0; n < options.length; n++) {
          i = (i + step + options.length) % options.length;
          if (!disabled(i)) return setSel(i);
        }
        return;
      }
      if (e.key === " " && sel != null && !disabled(sel)) {
        e.preventDefault();
        onAnswer(sel);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [options.length, disabled, onAnswer, sel]);
  // Paul 2026-12-01 (11B): a compact panel keeps the field's HP cards in view on small phones;
  // four short answers sit 2×2, long ones keep the list. Long questions drop to 17px.
  const grid = options.length === 4 && options.every((o) => o.length <= 14);
  return (
    <div
      ref={panelRef}
      className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 rounded-t-[28px] bg-night-raised px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[18px] shadow-[0_-10px_28px_rgb(0_0_0/0.4),inset_0_1px_0_rgb(255_255_255/0.08)]"
    >
      <div className="flex items-center gap-2 pb-2">
        <NaTimerChip seconds={seconds} max={maxSeconds} />
        <span className="na-label rounded-full bg-white/10 px-3 py-1.5 uppercase text-text-secondary">{category}</span>
        <span className="flex-1" />
        <span ref={bagRef} className="contents">
          {bag}
        </span>
        <span className="na-number-m text-text-secondary">{progress}</span>
      </div>
      <p className={cn("text-foreground", question.length > 80 ? "na-headline" : "na-title")}>{question}</p>
      <div className={grid ? "grid grid-cols-2 gap-2" : "flex flex-col gap-2"}>
        {options.map((opt, i) => {
          const st = states[i];
          return (
            <button
              key={i}
              type="button"
              data-testid={`option-${i}`}
              disabled={disabled(i)}
              onClick={() => onAnswer(i)}
              className={cn(answerTileClass(st), "min-h-[52px] py-1.5", sel === i && st === "default" && "na-answer-selected", "transition-transform active:translate-y-[3px] disabled:cursor-default")}
            >
              <NaAnswerFace index={i} text={opt} state={st} compact={grid} />
            </button>
          );
        })}
      </div>
      {banner}
    </div>
  );
}

/** Figma "Answer" tile box, for a button (above) or a read-only row (4.3 review). */
export const answerTileClass = (st: AnswerState) =>
  cn("flex min-h-14 w-full items-center gap-3 rounded-2xl py-2 pl-2.5 pr-3.5 text-left", TILE_CLS[st]);

/** The inside of a Figma "Answer": key letter, text and the state's label. */
export function NaAnswerFace({ index, text, state: st, compact }: { index: number; text: string; state: AnswerState; compact?: boolean }) {
  // In the 2×2 grid the result word is read out but not drawn: the icon carries it in the narrow tile.
  const word = compact ? "sr-only" : undefined;
  return (
    <>
      <span className={cn("na-answer-key", KEY_CLS[st])}>{String.fromCharCode(65 + index)}</span>
      <span
        className={cn(
          "na-headline min-w-0 flex-1 break-words",
          st === "correct" ? "text-[#05261a]" : st === "dimmed" || st === "struck" ? "text-text-muted" : "text-foreground",
        )}
      >
        {text}
      </span>
      {st === "correct" && (
        <span className="na-label flex shrink-0 items-center gap-1 uppercase text-[#05261a]">
          <NaIcon name="check" size={18} /> <span className={word}>Correct</span>
        </span>
      )}
      {st === "wrong" && (
        <span className="na-label flex shrink-0 items-center gap-1 uppercase text-danger">
          <NaIcon name="x" size={18} /> <span className={word}>Not quite</span>
        </span>
      )}
      {st === "reveal" && (
        <span className="na-label flex shrink-0 items-center gap-1 uppercase text-success">
          <NaIcon name="check" size={18} /> <span className={word}>Answer</span>
        </span>
      )}
    </>
  );
}

/** Figma "Feedback banner": the result and the right answer; nothing to tap. Paul 2026-12-01 (7A): it sits
 *  over the panel's header (timer, question number), never over answer D. */
export function NaFeedbackBanner({ ok, title, sub }: { ok: boolean; title: string; sub: string }) {
  return (
    <div
      role="status"
      className={cn(
        "absolute inset-x-0 top-0 z-30 flex items-center gap-3 rounded-t-[28px] border-t-2 px-[18px] py-3.5 shadow-[0_10px_28px_rgb(0_0_0/0.4)]",
        ok ? "border-success" : "border-danger",
      )}
      // night/raised with the result colour at 16% on top (Figma: two fills)
      style={{ background: `linear-gradient(${ok ? "rgb(46 229 157 / 0.16)" : "rgb(255 92 138 / 0.16)"}, ${ok ? "rgb(46 229 157 / 0.16)" : "rgb(255 92 138 / 0.16)"}), #141a3f` }}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${ok ? "bg-success" : "bg-danger"}`}>
        {ok ? <NaIcon name="check" size={22} className="text-night-base" /> : <NaIcon name="x" size={22} className="text-night-base" />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={`na-display-s ${ok ? "text-success" : "text-danger"}`}>{title}</span>
        <span className="na-body-strong text-foreground">{sub}</span>
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ effects
/** One of the two effect layers (behind and in front of the sprites): 195 x 232 art px over the 390 x 464 stage. */
export const FxCanvas = React.forwardRef<HTMLCanvasElement>(function FxCanvas(_, ref) {
  return (
    <canvas
      ref={ref}
      width={195}
      height={232}
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 h-[464px] w-[390px] [image-rendering:pixelated]"
    />
  );
});


// ------------------------------------------------------------------ 3.1 trainer intro
/** The opponent alone in the middle of the field (inside the stage, 3 pt per pixel), on its shadow. */
export function NaIntroTrainer({ art, leaving, gym }: { art: string; leaving: boolean; gym?: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 transition-[translate,opacity] duration-500 ease-in"
      style={{ translate: leaving ? "130px 0" : "0 0", opacity: leaving ? 0 : 1 }}
    >
      {/* 10.1: a gym leader kneels, so the shadow sits under his knee and boot */}
      <div
        className="absolute rounded-[50%] bg-night-deep/35"
        style={gym ? { left: 131, top: 368, width: 134, height: 18 } : { left: 140, top: 404, width: 110, height: 18 }}
      />
      {art && gym ? (
        // 10.1: the figure Figma draws is 152 tall, centred on x 198, feet at y 381
        <FittedTrainer art={art} height={152} cx={198} feetY={381} />
      ) : art ? (
        <img
          src={art}
          alt=""
          draggable={false}
          className="absolute max-w-none [image-rendering:pixelated]"
          style={{ left: 75, top: 186, width: 240, height: 240 }}
        />
      ) : null}
    </div>
  );
}

/**
 * The app's own trainer art (owner rule: never the design's copy), its visible
 * figure fitted to the one Figma draws: `height` tall, centred on cx, feet at feetY.
 */
export function FittedTrainer({
  art,
  height,
  cx,
  feetY,
  alt = "",
  className,
}: {
  art: string;
  height: number;
  cx: number;
  feetY: number;
  alt?: string;
  className?: string;
}) {
  const tr = useTrim(art);
  if (!tr)
    // Until the picture is measured: the whole image in the figure's box, feet on the line.
    return (
      <img
        src={art}
        alt={alt}
        draggable={false}
        className={cn("absolute max-w-none object-contain object-bottom [image-rendering:pixelated]", className)}
        style={{ left: cx - height / 2, top: feetY - height, width: height, height }}
      />
    );
  const t = tr.trim;
  const k = height / t.h;
  return (
    <img
      src={art}
      alt={alt}
      draggable={false}
      className={cn("absolute max-w-none [image-rendering:pixelated]", className)}
      style={{
        left: cx - (t.x + t.w / 2) * k,
        top: feetY - (t.y + t.h) * k,
        width: tr.img.naturalWidth * k,
        height: tr.img.naturalHeight * k,
      }}
    />
  );
}

// ------------------------------------------------------------------ 3.1w a wild Pokémon (Paul, 2026-11-28)
/** A patch of tall grass as pixel art, 48 x 18 px drawn 4 pt to the pixel: blades in three greens. */
function GrassPatch() {
  const blades: Array<[number, number, string, string]> = [];
  for (let x = 0; x < 48; x += 2) {
    const h = 8 + ((x * 7 + 3) % 11); // fixed, so the patch looks the same every time
    blades.push([x, h, x % 6 === 0 ? "#2e7d32" : x % 6 === 2 ? "#43a047" : "#388e3c", (x / 2) % 3 === 0 ? "#9ccc65" : "#66bb6a"]);
  }
  return (
    <svg viewBox="0 0 48 18" width={192} height={72} shapeRendering="crispEdges" aria-hidden>
      <rect x="0" y="14" width="48" height="4" fill="#1b5e20" />
      {blades.map(([x, h, c, tip]) => (
        <g key={x}>
          <rect x={x} y={18 - h} width="2" height={h} fill={c} />
          <rect x={x} y={18 - h} width="1" height="2" fill={tip} />
        </g>
      ))}
    </svg>
  );
}

/** 3.1 for a wild Pokémon: no trainer; the tall grass rustles, then the Pokémon springs out of it (inside the stage). */
/** 3.1w (Paul 2026-11-30): it peeks over the tall grass while the grass rustles, then jumps out and
 *  lands in front of it, so the whole Pokémon is seen. Fits the 2.2 s wild intro. */
const WILD_JUMP_MS = 1150;
export function NaIntroWild({ id, shiny }: { id: number; shiny?: boolean }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOut(true), WILD_JUMP_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute rounded-[50%] bg-night-deep/35" style={{ left: 120, top: 398, width: 150, height: 18 }} />
      {/* hidden below the grass line (its bottom, y 400) until it jumps */}
      <div className="absolute inset-0" style={{ zIndex: out ? 2 : 0, clipPath: out ? undefined : "polygon(0 0, 100% 0, 100% 400px, 0 400px)" }}>
        <motion.div
          className="absolute inset-0"
          initial={{ y: 80, opacity: 0 }}
          animate={out ? { y: [44, -84, 10], opacity: 1 } : { y: 44, opacity: 1 }}
          transition={out ? { duration: 0.6, times: [0, 0.45, 1], ease: "easeOut" } : { delay: 0.35, duration: 0.35, ease: "easeOut" }}
        >
          <FieldSprite id={id} shiny={shiny} k={2.5} cx={195} feetY={404} />
        </motion.div>
      </div>
      <motion.div
        className="absolute"
        style={{ left: 99, top: 340, transformOrigin: "50% 100%", zIndex: 1 }}
        animate={{ rotate: [0, -4, 4, -3, 3, 0, 0, -6, 5, 0], x: [0, -4, 4, -3, 3, 0, 0, -5, 4, 0] }}
        transition={{ duration: 1.6, times: [0, 0.1, 0.2, 0.3, 0.4, 0.45, 0.68, 0.76, 0.86, 1] }}
      >
        <GrassPatch />
      </motion.div>
    </div>
  );
}

// ------------------------------------------------------------------ the Pokédex scan (Paul, 2026-11-28)
import { SEEN_TO_CATCH } from "@/lib/pokedex";
/** The Pokédex, held up beside the opponent (it is the one being scanned, Paul 2026-11-28): its lens
 *  faces the Pokémon, a short beam covers it and a scan line sweeps it top to bottom (inside the stage). */
export function NaPokedexScan() {
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <motion.svg
        className="absolute left-0 top-0"
        width={390}
        height={504}
        viewBox="0 0 390 504"
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.9, 0.6, 0.9] }}
        transition={{ delay: 0.45, duration: 1.4 }}
      >
        <defs>
          <linearGradient id="scan-beam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7fe8ff" stopOpacity="0.8" />
            <stop offset="1" stopColor="#7fe8ff" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <polygon points="188,132 216,56 364,56 364,228 216,228 188,150" fill="url(#scan-beam)" />
      </motion.svg>
      {/* the scan line, top to bottom of the opponent, three passes */}
      <motion.div
        className="absolute h-[3px] rounded-full bg-[#b8f3ff] shadow-[0_0_12px_#7fe8ff]"
        style={{ left: 216, width: 148, top: 56 }}
        initial={{ y: 0, opacity: 0 }}
        animate={{ y: [0, 170, 0, 170], opacity: [0, 1, 1, 0] }}
        transition={{ delay: 0.55, duration: 1.6, ease: "easeInOut" }}
      />
      {/* the device: red, three lights, a dark screen, and the big blue lens on the side facing the Pokémon */}
      <motion.svg
        className="absolute"
        style={{ left: 100, top: 112 }}
        width={104}
        height={78}
        viewBox="0 0 104 78"
        aria-hidden
        initial={{ x: -120, opacity: 0, rotate: -6 }}
        animate={{ x: 0, opacity: 1, rotate: -6 }}
        transition={{ type: "spring", stiffness: 220, damping: 20 }}
      >
        <rect x="2" y="6" width="100" height="70" rx="12" fill="#a3142c" />
        <rect x="2" y="2" width="100" height="68" rx="12" fill="#e3233b" stroke="#0b1026" strokeWidth="3" />
        <circle cx="80" cy="22" r="13" fill="#f4f6ff" stroke="#0b1026" strokeWidth="3" />
        <circle cx="80" cy="22" r="9" fill="#4c7dff" />
        <circle cx="77" cy="19" r="3" fill="#cfe0ff" />
        <circle cx="14" cy="12" r="3.5" fill="#ff7a85" stroke="#0b1026" strokeWidth="1.5" />
        <circle cx="24" cy="12" r="3.5" fill="#ffc83d" stroke="#0b1026" strokeWidth="1.5" />
        <circle cx="34" cy="12" r="3.5" fill="#2ee59d" stroke="#0b1026" strokeWidth="1.5" />
        <rect x="8" y="24" width="56" height="36" rx="5" fill="#0b2a2e" stroke="#0b1026" strokeWidth="2.5" />
        <rect x="13" y="30" width="30" height="3" rx="1.5" fill="#7fe8ff" />
        <rect x="13" y="37" width="44" height="3" rx="1.5" fill="#7fe8ff" opacity="0.6" />
        <rect x="13" y="44" width="22" height="3" rx="1.5" fill="#7fe8ff" opacity="0.6" />
      </motion.svg>
    </div>
  );
}

/** REGISTERED!, what was added and the region's seen count, under the field (in place of the catch, 3.7). */
export function NaScanPanel({
  name,
  isNew,
  region,
  seen,
  total,
  caughtNow = false,
  toCatch = 0,
  onContinue,
  wordmark,
}: {
  name: string;
  isNew: boolean;
  region: string;
  seen: number;
  total: number;
  /** This meeting made it caught (seen 4 times, Paul 2026-12-01). */
  caughtNow?: boolean;
  /** Meetings still needed before it counts as caught. */
  toCatch?: number;
  onContinue: () => void;
  wordmark: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onContinue}
      data-testid="scan-continue"
      className="absolute inset-x-0 top-[470px] bottom-[34px] flex flex-col items-center gap-2.5 px-5 pb-6 pt-2 text-center"
    >
      {wordmark}
      <span className="na-display-m self-stretch text-foreground">
        {caughtNow ? `You've seen ${name} enough to catch it!` : `${name} is in your Pokédex!`}
      </span>
      {isNew && <span className="na-label rounded-md bg-info px-[7px] py-0.5 uppercase text-foreground">New</span>}
      <span className="flex w-[260px] flex-col items-center gap-1.5">
        <span className="na-caption self-stretch text-text-secondary">
          {region}: {seen} of {total} seen
        </span>
        {!caughtNow && toCatch > 0 && (
          <span className="na-caption self-stretch text-text-secondary">
            Meet it {toCatch} more {toCatch === 1 ? "time" : "times"} to catch it!
          </span>
        )}
        {/* The meetings toward a catch, one dot each (Paul 2026-12-01). */}
        {(caughtNow || toCatch > 0) && (
          <span className="flex gap-1.5" role="img" aria-label={`Met ${SEEN_TO_CATCH - (caughtNow ? 0 : toCatch)} of ${SEEN_TO_CATCH} times`}>
            {Array.from({ length: SEEN_TO_CATCH }, (_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full ${i < SEEN_TO_CATCH - (caughtNow ? 0 : toCatch) ? (caughtNow ? "bg-reward-gold" : "bg-info") : "bg-white/20"}`}
              />
            ))}
          </span>
        )}
        <span className="relative h-2 self-stretch overflow-hidden rounded bg-night-deep">
          <span className="absolute inset-y-0 left-0 rounded bg-info" style={{ width: `max(4px, ${(seen / Math.max(1, total)) * 100}%)` }} />
        </span>
      </span>
      <span className="flex-1" />
      <span className="na-label self-stretch uppercase text-text-secondary [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">Tap to continue</span>
    </button>
  );
}

/**
 * "PICNICKER JANINE wants to battle!", the round pill and TAP TO SKIP (screen coordinates).
 * 10.1, a gym leader: his line and the badge at stake instead of the round pill, and TAP TO START.
 */
export function NaIntroText({
  name,
  round,
  rounds,
  leaving,
  gym,
  wild,
  sub,
  legend,
}: {
  name: string;
  round: number;
  rounds: number;
  leaving: boolean;
  gym?: { quote: string; badge: string; badgeUrl: string };
  /** A wild Pokémon: "WILD PIDGEY / appeared from the tall grass!" */
  wild?: boolean;
  /** Overrides the line under the name ("wants a rematch!"). */
  sub?: string;
  /** A wild Legendary or Mythical (Paul 2026-12-02): a gold headline over the name. */
  legend?: "legendary" | "mythical";
}) {
  return (
    <div className="pointer-events-none absolute inset-0 transition-opacity duration-300" style={{ opacity: leaving ? 0 : 1 }}>
      <div className="absolute left-4 top-[488px] flex w-[358px] flex-col items-center gap-2.5">
        {legend && (
          <span className="na-label flex items-center gap-1.5 rounded-full bg-brand-red px-3.5 py-1.5 uppercase text-foreground shadow-[0_4px_0_#99122a]">
            <NaGlossIcon kind="crown" size={16} />A {legend} Pokémon appeared!
          </span>
        )}
        <span className="na-display-l self-stretch text-center uppercase text-foreground">{name}</span>
        <span className="na-title self-stretch text-center text-text-secondary">{sub ?? (wild ? "appeared from the tall grass!" : "wants to battle!")}</span>
        {gym ? (
          <>
            <span className="na-body self-stretch text-center text-foreground">“{gym.quote}”</span>
            <span className="flex items-center gap-1.5 rounded-full border border-reward-gold/50 bg-white/[0.12] py-[5px] pl-2 pr-3">
              <img src={gym.badgeUrl} alt="" className="h-[18px] w-[18px] object-contain" />
              <span className="na-label uppercase text-reward-gold">{gym.badge}</span>
            </span>
          </>
        ) : round > 0 && (
          <span className="flex items-center gap-2.5 rounded-full bg-white/[0.12] px-3.5 py-1.5">
            <span className="na-label uppercase text-reward-gold">
              Round {round} of {rounds}
            </span>
            <NaGlossIcon kind="pokeball" size={16} />
            <span className="na-label uppercase text-text-secondary">1 Pokémon</span>
          </span>
        )}
      </div>
      <span className="na-label absolute inset-x-0 bottom-[64px] text-center uppercase text-text-secondary [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">{gym ? "Tap to start" : "Tap to skip"}</span>
    </div>
  );
}

// ------------------------------------------------------------------ 3.7 the catch
/** GOTCHA!, the new Pokédex entry and the region's progress, under the field (Figma 3.7 "Content"). */
export function NaCatchPanel({
  name,
  isNew,
  region,
  caught,
  total,
  onContinue,
  wordmark,
}: {
  name: string;
  isNew: boolean;
  region: string;
  caught: number;
  total: number;
  onContinue: () => void;
  wordmark: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onContinue}
      data-testid="catch-continue"
      className="absolute inset-x-0 top-[470px] bottom-[34px] flex flex-col items-center gap-2.5 px-5 pb-6 pt-2 text-center"
    >
      {wordmark}
      <span className="na-display-m self-stretch text-foreground">You caught {name}!</span>
      <span className="flex items-center gap-2">
        {isNew && <span className="na-fill-gold na-label rounded-md px-[7px] py-0.5 uppercase text-on-gold">New</span>}
        <span className="na-body-strong text-foreground">Added to your Pokédex</span>
      </span>
      <span className="flex w-[260px] flex-col items-center gap-1.5">
        <span className="na-caption self-stretch text-text-secondary">
          {region}: {caught} of {total} caught
        </span>
        <span className="relative h-2 self-stretch overflow-hidden rounded bg-night-deep">
          <span className="na-fill-gold absolute inset-y-0 left-0 rounded" style={{ width: `max(4px, ${(caught / Math.max(1, total)) * 100}%)` }} />
        </span>
      </span>
      <span className="flex-1" />
      <span className="na-label self-stretch uppercase text-text-secondary [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">Tap to continue</span>
    </button>
  );
}
// ------------------------------------------------------------------ 1.3 / 1.4 Professor Oak's hints
/** Figma "Coach bubble": Professor Oak as on the overworld, and one line in a white bubble with a pointer. */
export function NaCoachBubble({
  text,
  pointer,
  width,
  style,
}: {
  text: string;
  pointer: "down" | "up";
  /** The text box width (Figma: 290 for the answers hint, 236 by default). */
  width?: number;
  style?: React.CSSProperties;
}) {
  const tip = (
    <span className="flex h-2.5 pl-7" aria-hidden>
      <svg width="18" height="10" viewBox="0 0 18 10" className={pointer === "up" ? "rotate-180" : ""}>
        <path d="M0 0h18L9 10z" fill="#f4f6ff" />
      </svg>
    </span>
  );
  return (
    <div role="status" className="pointer-events-none absolute z-30 flex items-end gap-2" style={style}>
      <img src="/battle/oak-overworld.png" alt="Professor Oak" draggable={false} className="h-[62px] w-[39px] max-w-none shrink-0 [image-rendering:pixelated]" />
      <span className="flex flex-col items-start">
        {pointer === "up" && tip}
        <span
          className="na-body-strong rounded-2xl bg-[#f4f6ff] px-3.5 py-2.5 text-[#0b1026]"
          style={{ width: (width ?? 236) + 28, boxShadow: "0 10px 28px rgb(0 0 0 / 0.4), inset 0 1px 0 rgb(255 255 255 / 0.08)" }}
        >
          {text}
        </span>
        {pointer === "down" && tip}
      </span>
    </div>
  );
}