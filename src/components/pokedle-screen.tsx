import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { NaIcon } from "@/components/na/icon";
import { NaButton } from "@/components/na/button";
import { NaSearchField } from "@/components/na/screen-dialog";
import { NaRewardTile } from "@/components/na/celebration";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { NaTypeChip } from "@/components/na/type-chip";
import { FitSprite } from "@/components/na/battle";
import { ALL_POKEMON, type PokeEntry } from "@/lib/pokemon-data";
import { POKEDLE_GUESSES, caseFile, compareGuess, pokedleAnswer, pokedleReward, pokedleShareText, type CaseFact, type Clue, type ClueStatus } from "@/lib/pokedle";
import { ROUTE_REGIONS, routeNumber } from "@/lib/route";
import { maskSpeciesName, normalizeName } from "@/lib/whos-that";
import { useSpeciesDetail } from "@/lib/species-detail";
import { useGameStore } from "@/lib/store";
import { useBackLayer } from "@/lib/back-stack";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { answerHaptic, haptic } from "@/lib/haptics";
import { grantXp } from "@/lib/grant-xp";
import { playBattleResult, playBgm, playSfx } from "@/lib/audio";

const BY_ID = new Map(ALL_POKEMON.map((p) => [p.id, p]));
const NAMES = ALL_POKEMON.map((p) => ({ p, n: normalizeName(p.name) }));
/** Officer Jenny gives the hints (Paul 2026-12-02), overworld pixel art at Oak's size. */
const JENNY = "/battle/jenny-overworld.png";

/** The case file's paper and ink (one warm surface in the Night Arena look, Case File design). */
const PAPER = "#f3e7c9";
const PAPER_EDGE = "#b59d63";
const INK = "#2b2410";
const INK_SOFT = "#6b5a2c";

/** Each guess's tile colour AND icon, so it never rests on colour alone (WCAG 1.4.1). */
const MINI: Record<ClueStatus, { cls: string; icon: string; turn?: string; say: string }> = {
  hit: { cls: "bg-success text-[#05261a]", icon: "check", say: "right" },
  near: { cls: "bg-reward-gold text-[#3a2400]", icon: "shuffle", say: "in the other slot" },
  miss: { cls: "bg-white/[0.1] text-text-secondary", icon: "x", say: "not it" },
  up: { cls: "bg-white/[0.1] text-foreground", icon: "chevron-right", turn: "-rotate-90", say: "it is higher" },
  down: { cls: "bg-white/[0.1] text-foreground", icon: "chevron-right", turn: "rotate-90", say: "it is lower" },
};

/**
 * Pokédle as a Case File (Paul 2026-12-02): six guesses from all 1,025 to name the route's
 * mystery Pokémon. The file adds up what every guess has proved; past guesses shrink to chips.
 * Officer Jenny radios a witness report (its masked Pokédex entry) after guess 3 and a
 * sketch (its shadow) after guess 5. Solving it closes the case; the Pokémon is registered as seen.
 */
export function PokedleScreen({ onClose }: { onClose: () => void }) {
  const route = useGameStore((s) => s.route);
  const reduce = useReducedMotion();
  useBackLayer(true, onClose);
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    // The Pokédle had no music (Paul 2026-12-03): the battle track while it's open, Home's after.
    playBgm("battle_regular");
    return () => {
      setBattleScreenActive(false);
      playBgm("home", { level: useGameStore.getState().level });
    };
  }, [setBattleScreenActive]);

  const answer = useMemo(() => pokedleAnswer(route), [route.region, route.gym]); // eslint-disable-line react-hooks/exhaustive-deps
  const guesses = (route.dleGuesses ?? []).map((id) => BY_ID.get(id)).filter((p): p is PokeEntry => !!p);
  const rows = guesses.map((g) => compareGuess(g, answer));
  const facts = caseFile(guesses, answer);
  const solved = guesses.some((g) => g.id === answer.id);
  const over = solved || guesses.length >= POKEDLE_GUESSES;
  const routeLabel = `Route ${routeNumber(route)}`;

  const [query, setQuery] = useState("");
  const suggestions = useMemo(() => {
    const q = normalizeName(query);
    if (!q) return [];
    const taken = new Set(guesses.map((g) => g.id));
    const starts = NAMES.filter((x) => x.n.startsWith(q) && !taken.has(x.p.id));
    const has = NAMES.filter((x) => !x.n.startsWith(q) && x.n.includes(q) && !taken.has(x.p.id));
    return [...starts, ...has].slice(0, 6).map((x) => x.p);
  }, [query, guesses]);

  // Jenny's witness report: the Pokédex entry with the name hidden (after guess 3).
  const detail = useSpeciesDetail(guesses.length >= 3 && !over ? answer.id : null);
  const report = detail.flavor ? maskSpeciesName(detail.flavor, answer.name) : null;

  // Rewards land once, the moment the puzzle ends.
  const [reward, setReward] = useState<ReturnType<typeof pokedleReward> | null>(null);
  const paidRef = useRef(false);
  useEffect(() => {
    if (!over || route.dle || paidRef.current) return;
    paidRef.current = true;
    const st = useGameStore.getState();
    const r = pokedleReward(solved ? guesses.length : null, st.level);
    setReward(r);
    answerHaptic(solved);
    playBattleResult("regular", solved);
    playSfx(solved ? "victory" : "defeat");
    grantXp(r.xp);
    if (r.coins) st.addCoins(r.coins);
    if (r.tp && st.pokemon) st.addTrainingPoints(st.pokemon.id, r.tp);
    // Seen only, solved or not (Paul 2026-12-03): puzzles register a Pokémon, battles catch it.
    st.recordPokedexSeen(answer.id);
    st.pushBattleLog({ opponent: "Pokédle", won: solved, xpGained: r.xp, bestStreak: 0, timestamp: Date.now(), mode: "pokedle", pokemonId: answer.id });
    st.markRouteDle();
  }, [over, solved, route.dle, guesses.length, answer.id]);

  function guess(p: PokeEntry) {
    if (over) return;
    haptic(15);
    // The battle's answer sounds: a hit for the right Pokémon, a miss for any other guess.
    playSfx(p.id === answer.id ? "correct" : "wrong");
    useGameStore.getState().addPokedleGuess(p.id);
    setQuery("");
  }

  async function share() {
    const text = pokedleShareText(routeLabel, rows, solved);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("Copied! Paste it anywhere.");
      }
    } catch {
      /* the player closed the share sheet */
    }
  }

  const jennySays = over
    ? null
    : guesses.length === 0
      ? { title: "Officer Jenny", text: "A mystery Pokémon is on the loose on this route! Guess it in 6 tries. Every guess fills in your case file." }
      : guesses.length < 3
        ? { title: "Officer Jenny", text: `Good work! I'll radio in a witness report after your ${3 - guesses.length === 1 ? "next guess" : "3rd guess"}.` }
        : { title: "Officer Jenny's tip", text: report ? `A witness says: “${report}”` : detail.status === "loading" ? null : "The witness ran off! Trust your case file." };

  return (
    <div role="dialog" aria-label="Pokédle" className="na-bg-night fixed inset-0 z-50 flex flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex h-[52px] shrink-0 items-center gap-3 px-4">
        <button type="button" aria-label="Back" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/10 text-foreground">
          <NaIcon name="arrow-left" size={20} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="na-display-s uppercase text-foreground">Pokédle</h1>
          <span className="na-caption text-text-secondary">
            {routeLabel} · {ROUTE_REGIONS[route.region]}
          </span>
        </div>
        <GuessBalls used={guesses.length} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
        {over && <Solved answer={answer} solved={solved} tries={guesses.length} reward={reward} />}

        {!over && <span className="na-label uppercase text-text-secondary">What we know</span>}
        <CaseFileCard facts={facts} routeLabel={routeLabel} closed={solved} reduce={reduce} silhouetteId={!over && guesses.length >= 5 ? answer.id : null} />

        {guesses.length > 0 && (
          <>
            <span className="na-label uppercase text-text-secondary">Your guesses</span>
            <ul className="flex flex-wrap gap-2" aria-label="Your guesses">
              {guesses.map((g, i) => (
                <GuessChip key={g.id} p={g} clues={rows[i]} />
              ))}
            </ul>
          </>
        )}

        {jennySays && <JennyCard title={jennySays.title} text={jennySays.text} />}

        {over ? (
          <div className="mt-auto flex flex-col gap-2 pt-2">
            <NaButton block onClick={onClose}>
              Continue
            </NaButton>
            <NaButton kind="secondary" size="M" block onClick={() => void share()}>
              Share
            </NaButton>
          </div>
        ) : (
          <div className="mt-auto flex flex-col gap-2 pt-2">
            {query.trim() && suggestions.length === 0 && (
              <p className="na-caption text-center text-text-secondary">No Pokémon left by that name. Try another!</p>
            )}
            {suggestions.length > 0 && (
              <ul className="na-glass flex flex-col rounded-[16px] p-1" aria-label="Matching Pokémon">
                {suggestions.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => guess(p)} className="flex min-h-11 w-full items-center gap-3 rounded-[12px] px-2 text-left active:bg-white/10">
                      <FitSprite id={p.id} size={32} />
                      <span className="na-body-strong flex-1 text-foreground">{p.name}</span>
                      <span className="na-caption text-text-secondary">#{p.id}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <NaSearchField value={query} onChange={setQuery} placeholder="Type a Pokémon…" />
          </div>
        )}
      </div>
    </div>
  );
}

/** Six Poké Balls: one greys out per guess. */
function GuessBalls({ used }: { used: number }) {
  const left = Math.max(0, POKEDLE_GUESSES - used);
  return (
    <span className="flex gap-[3px]" role="img" aria-label={`${left} ${left === 1 ? "guess" : "guesses"} left`}>
      {Array.from({ length: POKEDLE_GUESSES }, (_, i) => (
        <span
          key={i}
          className={`relative h-[15px] w-[15px] rounded-full border-[1.5px] border-[#111] ${i < used ? "brightness-[0.45] grayscale" : ""}`}
          style={{ background: "linear-gradient(#ee2f45 0 46%, #111 46% 54%, #f4f6ff 54%)" }}
        >
          <span className="absolute left-1/2 top-1/2 h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#111] bg-[#f4f6ff]" />
        </span>
      ))}
    </span>
  );
}

function CaseFileCard({ facts, routeLabel, closed, reduce, silhouetteId }: { facts: CaseFact[]; routeLabel: string; closed: boolean; reduce: boolean; silhouetteId: number | null }) {
  return (
    <div className="relative mt-3 rounded-[6px_16px_16px_16px] px-3 pb-3 pt-2.5" style={{ background: PAPER, color: INK, boxShadow: `0 6px 0 ${PAPER_EDGE}` }}>
      <span className="font-pixel absolute -top-[15px] left-0 rounded-t-[8px] px-2.5 pt-[3px] text-[7px] uppercase" style={{ background: PAPER }}>
        Case file · {routeLabel}
      </span>
      {silhouetteId != null && (
        // Jenny's sketch of the suspect: its shadow after guess 5.
        <span className="float-right ml-2 flex flex-col items-center" aria-label="The suspect's shadow">
          <FitSprite id={silhouetteId} size={64} className="sprite-silhouette" />
          <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: INK_SOFT }}>
            Sketch
          </span>
        </span>
      )}
      {facts.map((f) => (
        <FactRow key={f.label} f={f} />
      ))}
      {closed && (
        <motion.span
          className="na-display-m pointer-events-none absolute right-3 top-10 rounded-[8px] border-[3px] border-[#c0272d] px-2.5 uppercase text-[#c0272d]"
          style={{ background: `${PAPER}cc` }}
          initial={reduce ? { opacity: 0, rotate: -12 } : { opacity: 0, scale: 2.2, rotate: -12 }}
          animate={{ opacity: 1, scale: 1, rotate: -12 }}
          transition={{ duration: reduce ? 0.2 : 0.35, delay: 0.3, ease: "easeOut" }}
        >
          Case closed
        </motion.span>
      )}
    </div>
  );
}

function FactRow({ f }: { f: CaseFact }) {
  const isType = f.label.startsWith("Type");
  let body: React.ReactNode;
  if (f.known) {
    body =
      isType && f.known !== "None" ? (
        // The chip is made for night backgrounds, so it sits on a night pill on the paper.
        <span className="inline-flex rounded-full bg-night-card p-[2px]">
          <NaTypeChip type={f.known.toLowerCase()} />
        </span>
      ) : (
        <span className="font-semibold">{f.known === "None" ? "No second type" : f.known}</span>
      );
  } else if (isType) {
    body = f.ruledOut.length ? (
      <span className="text-[12.5px]">
        Not{" "}
        {f.ruledOut.map((t, i) => (
          <span key={t}>
            {i > 0 && " · "}
            <s className="opacity-60">{t === "None" ? "none" : t}</s>
          </span>
        ))}
      </span>
    ) : (
      <span className="text-[12.5px]" style={{ color: INK_SOFT }}>No clues yet</span>
    );
  } else {
    const text =
      f.above != null && f.below != null
        ? `Between ${f.fmt(f.above)} and ${f.fmt(f.below)}`
        : f.above != null
          ? `More than ${f.fmt(f.above)}`
          : f.below != null
            ? `Less than ${f.fmt(f.below)}`
            : null;
    body = text ? (
      <span className="flex flex-col gap-[3px]">
        <span className="text-[12.5px] font-semibold">{text}</span>
        {f.scale && <RangeBar lo={f.above ?? f.scale[0]} hi={f.below ?? f.scale[1]} scale={f.scale} />}
      </span>
    ) : (
      <span className="text-[12.5px]" style={{ color: INK_SOFT }}>No clues yet</span>
    );
  }
  return (
    <div className="grid grid-cols-[62px_minmax(0,1fr)_18px] items-center gap-2 border-b border-dashed py-[5px] last:border-b-0" style={{ borderColor: "rgb(43 36 16 / 0.25)" }}>
      <span className="text-[9px] font-bold uppercase tracking-[0.08em]" style={{ color: INK_SOFT }}>
        {f.label}
      </span>
      <span className="min-w-0">{body}</span>
      <span
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-full ${f.known ? "bg-[#1fa35c] text-white" : ""}`}
        style={f.known ? undefined : { background: "rgb(43 36 16 / 0.14)", color: INK_SOFT }}
        aria-label={f.known ? "Proved" : "Not proved yet"}
      >
        {f.known ? <NaIcon name="check" size={11} /> : <span className="h-1 w-1 rounded-full bg-current" />}
      </span>
    </div>
  );
}

function RangeBar({ lo, hi, scale }: { lo: number; hi: number; scale: [number, number] }) {
  const span = scale[1] - scale[0] || 1;
  const pct = (n: number) => Math.min(100, Math.max(0, ((n - scale[0]) / span) * 100));
  return (
    <span className="relative block h-2 rounded-[4px]" style={{ background: "rgb(43 36 16 / 0.14)" }} aria-hidden>
      <span className="absolute inset-y-0 rounded-[4px] bg-[#c28a12]" style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%`, minWidth: 4 }} />
    </span>
  );
}

function GuessChip({ p, clues }: { p: PokeEntry; clues: Clue[] }) {
  return (
    <li className="flex items-center gap-1.5 rounded-[12px] bg-night-card py-1 pl-1 pr-2">
      <FitSprite id={p.id} size={28} />
      <span className="na-caption text-foreground">{p.name}</span>
      <span className="flex gap-[2px]">
        {clues.map((c) => {
          const m = MINI[c.status];
          return (
            <span key={c.label} role="img" aria-label={`${c.label}: ${c.value}, ${m.say}`} className={`flex h-4 w-4 items-center justify-center rounded-[4px] ${m.cls}`}>
              <NaIcon name={m.icon} size={10} className={m.turn} />
            </span>
          );
        })}
      </span>
    </li>
  );
}

function JennyCard({ title, text }: { title: string; text: string | null }) {
  return (
    <div className="flex items-end gap-2.5 rounded-[16px] bg-night-card pl-2 pr-3 pt-2">
      <img src={JENNY} alt="" className="h-[64px] w-auto shrink-0 [image-rendering:pixelated]" draggable={false} />
      <div className="flex min-w-0 flex-col gap-0.5 self-center pb-2">
        <span className="na-label uppercase text-reward-gold">{title}</span>
        {text ? (
          <p className="na-body text-foreground">{text}</p>
        ) : (
          <span className="flex flex-col gap-1.5 py-1" aria-label="Loading">
            <span className="h-3.5 w-full animate-pulse rounded bg-white/10" />
            <span className="h-3.5 w-2/3 animate-pulse rounded bg-white/10" />
          </span>
        )}
      </div>
    </div>
  );
}

function Solved({ answer, solved, tries, reward }: { answer: PokeEntry; solved: boolean; tries: number; reward: ReturnType<typeof pokedleReward> | null }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex items-center gap-3">
        <FitSprite id={answer.id} size={96} />
        <div className="flex flex-col text-left">
          <span className="na-display-m text-foreground">{solved ? `${answer.name}!` : `It was ${answer.name}!`}</span>
          <span className="na-caption text-text-secondary">
            {solved ? `Solved in ${tries}! It's in your Pokédex as seen.` : "Case unsolved this time. It's in your Pokédex as seen."}
          </span>
        </div>
      </div>
      {reward && (
        <div className="flex w-full justify-center gap-2">
          <NaRewardTile label="XP" value={`+${reward.xp}`} icon={<NaRewardIcon kind="XP" size={26} />} tone="xp" />
          {reward.coins > 0 && <NaRewardTile label="Coins" value={`+${reward.coins}`} icon={<NaRewardIcon kind="Coin" size={26} />} tone="gold" />}
          {reward.tp > 0 && <NaRewardTile label="Training" value={`+${reward.tp}`} icon={<NaRewardIcon kind="TP" size={26} />} tone="info" />}
        </div>
      )}
    </div>
  );
}
