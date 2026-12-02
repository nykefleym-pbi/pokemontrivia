import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { NaIcon } from "@/components/na/icon";
import { NaButton } from "@/components/na/button";
import { NaSearchField } from "@/components/na/screen-dialog";
import { NaRewardTile } from "@/components/na/celebration";
import { NaRewardIcon } from "@/components/na/reward-icon";
import { FitSprite, NaCoachBubble } from "@/components/na/battle";
import { ALL_POKEMON, type PokeEntry } from "@/lib/pokemon-data";
import { POKEDLE_GUESSES, compareGuess, pokedleAnswer, pokedleReward, pokedleShareText, type Clue, type ClueStatus } from "@/lib/pokedle";
import { ROUTE_REGIONS, routeNumber } from "@/lib/route";
import { maskSpeciesName, normalizeName } from "@/lib/whos-that";
import { useSpeciesDetail } from "@/lib/species-detail";
import { useGameStore } from "@/lib/store";
import { useBackLayer } from "@/lib/back-stack";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { answerHaptic, haptic } from "@/lib/haptics";
import { grantXp } from "@/lib/grant-xp";
import { UI_ICON } from "@/lib/app-icons";

const BY_ID = new Map(ALL_POKEMON.map((p) => [p.id, p]));
const NAMES = ALL_POKEMON.map((p) => ({ p, n: normalizeName(p.name) }));

/** Tile look per status: colour AND an icon, so it never rests on colour alone (WCAG 1.4.1). */
const TILE: Record<ClueStatus, { cls: string; icon: string; turn?: string; say: string }> = {
  hit: { cls: "bg-success text-[#05261a]", icon: "check", say: "right" },
  near: { cls: "bg-reward-gold text-[#3a2400]", icon: "shuffle", say: "in the other slot" },
  miss: { cls: "bg-white/[0.08] text-text-secondary", icon: "x", say: "not it" },
  up: { cls: "bg-white/[0.08] text-foreground", icon: "chevron-right", turn: "-rotate-90", say: "it is higher" },
  down: { cls: "bg-white/[0.08] text-foreground", icon: "chevron-right", turn: "rotate-90", say: "it is lower" },
};
const LABELS = ["Type 1", "Type 2", "Stage", "Height", "Weight", "No."];

/**
 * Pokédle (Paul 2026-12-02): the route's guess-the-Pokémon puzzle. Six guesses from all
 * 1,025; each shows six clue tiles. Oak hints after guesses 3 and 5. Solving catches it.
 */
export function PokedleScreen({ onClose }: { onClose: () => void }) {
  const route = useGameStore((s) => s.route);
  const level = useGameStore((s) => s.level);
  const reduce = useReducedMotion();
  useBackLayer(true, onClose);
  const setBattleScreenActive = useGameStore((s) => s.setBattleScreenActive);
  useEffect(() => {
    setBattleScreenActive(true);
    return () => setBattleScreenActive(false);
  }, [setBattleScreenActive]);

  const answer = useMemo(() => pokedleAnswer(route), [route.region, route.gym]); // eslint-disable-line react-hooks/exhaustive-deps
  const guesses = (route.dleGuesses ?? []).map((id) => BY_ID.get(id)).filter((p): p is PokeEntry => !!p);
  const rows = guesses.map((g) => compareGuess(g, answer));
  const solved = guesses.some((g) => g.id === answer.id);
  const over = solved || guesses.length >= POKEDLE_GUESSES;
  const left = POKEDLE_GUESSES - guesses.length;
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

  // The hint: the Pokédex entry with the name hidden (after guess 3), then the silhouette (after guess 5).
  const detail = useSpeciesDetail(guesses.length >= 3 && !over ? answer.id : null);
  const hint = detail.flavor ? maskSpeciesName(detail.flavor, answer.name) : null;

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
    grantXp(r.xp);
    if (r.coins) st.addCoins(r.coins);
    if (r.tp && st.pokemon) st.addTrainingPoints(st.pokemon.id, r.tp);
    if (solved) st.recordPokedexCapture(answer.id, false);
    else st.recordPokedexSeen(answer.id);
    st.pushBattleLog({ opponent: "Pokédle", won: solved, xpGained: r.xp, bestStreak: 0, timestamp: Date.now(), mode: "pokedle", pokemonId: answer.id });
    st.markRouteDle();
  }, [over, solved, route.dle, guesses.length, answer.id]);

  function guess(p: PokeEntry) {
    if (over) return;
    haptic(15);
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
        {!over && (
          <span className="na-label rounded-full bg-white/10 px-3 py-1.5 uppercase text-foreground">
            {left} {left === 1 ? "guess" : "guesses"} left
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2">
        {over ? (
          <Result answer={answer} solved={solved} tries={guesses.length} reward={reward} onShare={() => void share()} onClose={onClose} />
        ) : (
          guesses.length === 0 && (
            <NaCoachBubble text="Guess the mystery Pokémon in 6 tries! Each guess shows how close you are." pointer="down" width={300} style={{ position: "relative", alignSelf: "center" }} />
          )
        )}

        {/* The board: one row per guess, the rest waiting. */}
        <div className="flex flex-col gap-1.5" role="table" aria-label="Your guesses">
          <div className="flex items-center gap-1" role="row">
            <span className="w-10 shrink-0" />
            {LABELS.map((l) => (
              <span key={l} role="columnheader" className="na-label flex-1 text-center text-[10px] uppercase text-text-secondary">
                {l}
              </span>
            ))}
          </div>
          {Array.from({ length: POKEDLE_GUESSES }, (_, i) => {
            const g = guesses[i];
            const row = rows[i];
            return (
              <div key={i} className="flex items-center gap-1" role="row">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white/[0.06]">
                  {g ? <FitSprite id={g.id} size={34} /> : <span className="na-label text-text-muted">{i + 1}</span>}
                </span>
                {row
                  ? row.map((c, k) => <ClueTile key={k} clue={c} name={g!.name} delay={reduce ? 0 : k * 0.12} reduce={reduce} />)
                  : LABELS.map((l) => <span key={l} className="h-12 flex-1 rounded-[12px] border border-dashed border-white/10" aria-hidden />)}
              </div>
            );
          })}
        </div>

        {!over && guesses.length >= 3 && (
          <div className="na-glass flex items-start gap-3 rounded-[18px] p-3">
            {guesses.length >= 5 ? (
              <FitSprite id={answer.id} size={56} className="sprite-silhouette shrink-0" />
            ) : (
              <NaIcon name="review" size={22} className="mt-0.5 shrink-0 text-reward-gold" />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <span className="na-label uppercase text-reward-gold">Professor Oak's hint</span>
              {hint ? (
                <p className="na-body text-foreground">“{hint}”</p>
              ) : detail.status === "loading" ? (
                <span className="flex flex-col gap-1.5 py-1" aria-label="Loading">
                  <span className="h-3.5 w-full animate-pulse rounded bg-white/10" />
                  <span className="h-3.5 w-2/3 animate-pulse rounded bg-white/10" />
                </span>
              ) : (
                <p className="na-body text-text-secondary">Its Pokédex entry is out of reach right now. Trust your tiles!</p>
              )}
              {guesses.length >= 5 && <span className="na-caption text-text-secondary">And here's its shadow!</span>}
            </div>
          </div>
        )}

        {!over && (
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

function ClueTile({ clue, name, delay, reduce }: { clue: Clue; name: string; delay: number; reduce: boolean }) {
  const t = TILE[clue.status];
  return (
    <motion.span
      role="cell"
      aria-label={`${name}, ${clue.label}: ${clue.value}, ${t.say}`}
      className={`flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] px-0.5 ${t.cls}`}
      initial={reduce ? { opacity: 0 } : { rotateX: 90, opacity: 0 }}
      animate={reduce ? { opacity: 1 } : { rotateX: 0, opacity: 1 }}
      transition={{ duration: reduce ? 0.15 : 0.3, delay }}
    >
      <NaIcon name={t.icon} size={14} className={t.turn} />
      <span className="w-full truncate text-center text-[10px] font-bold leading-3">{clue.value}</span>
    </motion.span>
  );
}

function Result({
  answer,
  solved,
  tries,
  reward,
  onShare,
  onClose,
}: {
  answer: PokeEntry;
  solved: boolean;
  tries: number;
  reward: ReturnType<typeof pokedleReward> | null;
  onShare: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="relative flex h-[150px] w-[150px] items-center justify-center">
        <img src={encodeURI(UI_ICON.lightBurst)} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain opacity-80" />
        <FitSprite id={answer.id} size={110} className="relative" />
      </div>
      <h2 className="na-display-m text-foreground">{solved ? `You got it in ${tries}!` : `It was ${answer.name}!`}</h2>
      <p className="na-body text-text-secondary">
        {solved ? `${answer.name} is now caught in your Pokédex!` : `${answer.name} is now in your Pokédex as seen. Next route, you've got this!`}
      </p>
      {reward && (
        <div className="flex w-full justify-center gap-2">
          <NaRewardTile label="XP" value={`+${reward.xp}`} icon={<NaRewardIcon kind="XP" size={26} />} tone="xp" />
          {reward.coins > 0 && <NaRewardTile label="Coins" value={`+${reward.coins}`} icon={<NaRewardIcon kind="Coin" size={26} />} tone="gold" />}
          {reward.tp > 0 && <NaRewardTile label="Training" value={`+${reward.tp}`} icon={<NaRewardIcon kind="TP" size={26} />} tone="info" />}
        </div>
      )}
      <div className="flex w-full flex-col gap-2 pt-1">
        <NaButton block onClick={onClose}>
          Continue
        </NaButton>
        <NaButton kind="secondary" size="M" block onClick={onShare}>
          Share
        </NaButton>
      </div>
    </div>
  );
}
