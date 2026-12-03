/**
 * Memory Match (Paul 2026-12-03): an optional bonus coin on the Home route. Flip two cards,
 * match every pair before the clock runs out. Each board is either Pokémon only or a mix of
 * Pokémon and trainers, at random. Rewards pay on the first game of the day; after that it's
 * practice.
 */
import { ALL_POKEMON } from "@/lib/pokemon-data";
import { GENERATIONS } from "@/lib/dex-rewards";
import { isLegendaryOrMythical } from "@/lib/legendary-data";
import { TRAINER_SPRITES } from "@/lib/game-data";
import { levelMultiplier } from "@/lib/rewards";

export type MemoryLevel = "easy" | "normal" | "hard";

export const MEMORY_LEVELS: Record<MemoryLevel, { label: string; pairs: number; cols: number; seconds: number; xp: number }> = {
  easy: { label: "Easy", pairs: 6, cols: 4, seconds: 60, xp: 40 },
  normal: { label: "Normal", pairs: 8, cols: 4, seconds: 75, xp: 60 },
  hard: { label: "Hard", pairs: 10, cols: 4, seconds: 90, xp: 90 },
};

/** One card. Two cards share a `face`; `key` is unique on the board. */
export interface MemoryCard {
  key: string;
  face: string;
  pokemonId?: number;
  trainerUrl?: string;
  label: string;
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A shuffled board for `level`: Pokémon from the route's region, plus trainers on a mixed board. */
export function dealBoard(level: MemoryLevel, region: string, rand: () => number = Math.random): { cards: MemoryCard[]; mixed: boolean } {
  const { pairs } = MEMORY_LEVELS[level];
  const mixed = rand() < 0.5;
  const trainers = mixed ? Math.floor(pairs / 2) : 0;
  const g = GENERATIONS.find((x) => x.region === region) ?? GENERATIONS[0];
  const pool = ALL_POKEMON.filter((p) => p.id >= g.from && p.id <= g.to && !isLegendaryOrMythical(p.id));
  const faces: Omit<MemoryCard, "key">[] = [
    ...shuffle(pool, rand)
      .slice(0, pairs - trainers)
      .map((p) => ({ face: `p${p.id}`, pokemonId: p.id, label: p.name })),
    ...shuffle(TRAINER_SPRITES, rand)
      .slice(0, trainers)
      .map((t) => ({ face: `t${t.id}`, trainerUrl: t.url, label: t.name })),
  ];
  const cards = shuffle(
    faces.flatMap((f) => [
      { ...f, key: `${f.face}-a` },
      { ...f, key: `${f.face}-b` },
    ]),
    rand,
  );
  return { cards, mixed };
}

/** A clear pays the level's XP plus 1 per second left; running out pays 10. Coins are 25% of
 *  the XP on a clear. Both scale with the player's level like every other mode. */
export function memoryReward(level: MemoryLevel, cleared: boolean, secondsLeft: number, playerLevel: number): { xp: number; coins: number } {
  const lvl = levelMultiplier(playerLevel);
  if (!cleared) return { xp: Math.round(10 * lvl), coins: 0 };
  const xp = Math.round((MEMORY_LEVELS[level].xp + Math.max(0, Math.floor(secondsLeft))) * lvl);
  return { xp, coins: Math.round(xp * 0.25) };
}
