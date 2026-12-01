import { findPokemon } from "@/lib/pokemon-data";
import { GYM_LEADERS } from "@/lib/gym-leaders";
import { gymTown } from "@/lib/route";
import { useGameStore } from "@/lib/store";
import { badgeHero, dailyHero, evolutionHero, levelHero, renderStory, standSprite, trainerHero, type StorySpec } from "@/components/story-card";

export interface BattleShareData {
  type: "elite" | "weekly" | "daily-perfect" | "battle";
  trainerName: string;
  trainerSpriteUrl: string;
  partnerName: string;
  partnerPokemonId: number;
  partnerShiny: boolean;
  opponentName: string;
  opponentTitle: string;
  opponentSpriteUrl: string | null;
  signaturePokemonId: number | null;
  finalPlayerHp: number;
  maxPlayerHp: number;
  topStreak: number;
  topDamage: number;
  dateISO: string;
  badgeName?: string;
  correctCount?: number;
  totalQuestions?: number;
  xpEarned?: number;
  avgTimeMs?: number;
  level?: number;
  rank?: string;
  /** Days in a row with a Daily Quest win, for the perfect-Daily story. */
  dayStreak?: number;
  /** The Daily run, answer by answer: the card's Poké Balls show which were right (Paul 2026-11-30). */
  dailyPattern?: Array<"correct" | "wrong" | "timeout">;
}

export interface LevelUpShareData {
  type: "level-up";
  trainerName: string;
  trainerSpriteUrl: string;
  level: number;
  coins: number;
  item?: { name: string; iconUrl: string; qty: number };
  dateISO: string;
}

export interface MegaShareData {
  type: "mega";
  trainerName: string;
  trainerSpriteUrl: string;
  level: number;
  bossName: string;
  megaId: number;
  shiny: boolean;
  correct: number;
  total: number;
  rank: number | null;
  timeMs: number;
  dateISO: string;
}

export interface EvolutionShareData {
  type: "evolution";
  trainerName: string;
  trainerSpriteUrl: string;
  fromPokemonId: number;
  fromName: string;
  toPokemonId: number;
  toName: string;
  toShiny: boolean;
  level: number;
  rank: string;
  statBattles: number;
  statWins: number;
  statLosses: number;
  statBestStreak: number;
  statCorrect: number;
  statAnswered: number;
  statTotalAnswerTime: number;
  dateISO: string;
}

export interface TrainerCardShareData {
  type: "trainer-card";
  trainerName: string;
  trainerSpriteUrl: string;
  level: number;
  rank: string;
  friendCode: string;
  pokedexCount: number;
  wins: number;
  bestStreak: number;
  acePokemonId: number;
  aceShiny: boolean;
  dateISO: string;
}

export type ShareData = BattleShareData | EvolutionShareData | TrainerCardShareData | LevelUpShareData | MegaShareData;



export async function buildShareCard(data: ShareData): Promise<string> {
  return renderStory(storySpec(data));
}

const accuracyStat = (correct: number, total: number) =>
  ({ value: `${total > 0 ? Math.round((correct / total) * 100) : 0}%`, label: "ACCURACY", kind: "right" as const });

const fmtTime = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Which Figma row-9 story a share is, and what it says. */
export function storySpec(data: ShareData): StorySpec {
  const who = { trainerName: data.trainerName || "Trainer", trainerArt: data.trainerSpriteUrl };
  if (data.type === "trainer-card") {
    return {
      ...who,
      level: data.level,
      bg: ["#8F82FF", "#3B2FC9"],
      confetti: ["#FFFFFF", "#FFD23F", "#9FD0FF"],
      headline: "TRAINER CARD",
      line: `${data.rank} · Level ${data.level}`,
      stats: [
        { value: String(data.pokedexCount), label: "POKÉDEX", kind: "stage" },
        { value: String(data.wins), label: "BATTLES WON", kind: "rank" },
        { value: String(data.bestStreak), label: "BEST STREAK", kind: "streak" },
      ],
      // no code yet (offline, or a guest): the usual dare instead of "------"
      cta: /^[0-9A-Z]{6}$/.test(data.friendCode) ? `Add me! Friend code ${data.friendCode}` : undefined,
      hero: (g) => trainerHero(g, data.trainerSpriteUrl, data.acePokemonId),
    };
  }
  if (data.type === "evolution") {
    let stages = findPokemon(data.toPokemonId)?.evolutionStage ?? 2;
    const here = stages;
    for (let p = findPokemon(data.toPokemonId); p?.evolvesToIds[0]; p = findPokemon(p.evolvesToIds[0])) stages++;
    return {
      ...who,
      level: data.level,
      bg: ["#FF8AD0", "#DB3E98"],
      confetti: ["#FFFFFF", "#FFD23F", "#7CF0B0"],
      headline: "EVOLVED!",
      line: `${data.fromName} evolved into ${data.toName}`,
      // shortcut: battles with this partner are not counted, so this is every battle; count per partner when the log records it
      stats: [
        { value: `${here}/${stages}`, label: "STAGE", kind: "stage" },
        { value: String(data.statBattles), label: "BATTLES TOGETHER", kind: "heart" },
      ],
      hero: (g) => evolutionHero(g, data.fromPokemonId, data.toPokemonId, data.toShiny),
    };
  }
  if (data.type === "mega") {
    const stats: StorySpec["stats"] = [accuracyStat(data.correct, data.total)];
    if (data.rank) stats.push({ value: `#${data.rank}`, label: "SO FAR", kind: "rank" });
    stats.push({ value: fmtTime(data.timeMs), label: "TIME", kind: "time" });
    return {
      ...who,
      level: data.level,
      bg: ["#2FD3C1", "#0E8F88"],
      confetti: ["#FFFFFF", "#FFD23F", "#FF7A2F"],
      headline: "RAID WON!",
      line: `Took down ${data.bossName}`,
      stats,
      hero: (g) => standSprite(g, data.megaId, data.shiny, 3),
    };
  }
  if (data.type === "level-up") {
    const stats: StorySpec["stats"] = [{ value: String(data.level), label: "LEVEL", kind: "level" }];
    if (data.coins > 0) stats.push({ value: `+${data.coins}`, label: "COINS", kind: "coin" });
    if (data.item) stats.push({ value: `+${data.item.qty}`, label: data.item.name.toUpperCase(), kind: "item", iconUrl: data.item.iconUrl });
    return {
      ...who,
      level: data.level,
      bg: ["#FF5A6A", "#D11F48"],
      confetti: ["#FFFFFF", "#FFD23F", "#FFB3C0"],
      headline: "LEVEL UP!",
      line: `Reached level ${data.level}`,
      stats,
      hero: (g) => levelHero(g, data.trainerSpriteUrl, data.level),
    };
  }
  // The result screen's three tiles (Paul 2026-11-30): Total XP, Accuracy and Time, not "x/y right".
  const right = accuracyStat(data.correctCount ?? 0, data.totalQuestions ?? 0);
  const time = { value: fmtTime((data.avgTimeMs ?? 0) * (data.totalQuestions ?? 0)), label: "TIME", kind: "time" as const };
  const xp = { value: `+${data.xpEarned ?? 0}`, label: "TOTAL XP", kind: "xp" as const };
  const level = data.level ?? 1;
  if (data.type === "daily-perfect") {
    return {
      ...who,
      level,
      bg: ["#6CDB3A", "#2E9E1A"],
      confetti: ["#FFFFFF", "#FFD23F", "#FF3B4E"],
      headline: `${data.correctCount ?? 0} OUT OF ${data.totalQuestions}!`,
      line: data.correctCount === data.totalQuestions ? "Aced today's Daily Quest" : "Finished today's Daily Quest",
      stats: [xp, right, time],
      cta: `Same ${data.totalQuestions} questions. Your turn?`,
      hero: (g) => dailyHero(g, data.signaturePokemonId ?? 479, data.dailyPattern ?? Array.from({ length: data.totalQuestions ?? 10 }, (_, i) => (i < (data.correctCount ?? 0) ? "correct" : "wrong"))),
    };
  }
  const gym = data.type === "weekly" ? GYM_LEADERS.find((g) => g.badge === data.badgeName) : undefined;
  if (gym) {
    const owned = new Set(useGameStore.getState().gymBadges);
    const region = GYM_LEADERS.filter((g) => g.region === gym.region);
    return {
      ...who,
      level,
      bg: ["#4DA3FF", "#2459E0"],
      confetti: ["#FFFFFF", "#FFD23F", "#9FD0FF"],
      headline: "BADGE WON!",
      line: `Beat the ${gymTown(gym)}`,
      stats: [{ value: `${region.filter((g) => owned.has(g.id)).length}/${region.length}`, label: `${gym.region.toUpperCase()} BADGES`, kind: "badge" }, right, xp],
      hero: (g) => badgeHero(g, gym.badgeIconUrl),
    };
  }
  return {
    ...who,
    level,
    bg: ["#FFD23F", "#FF9F1C"],
    inkDark: true,
    confetti: ["#FFFFFF", "#FF3B4E", "#2B6BFF"],
    headline: "VICTORY!",
    line: `Beat ${data.opponentTitle === "Elite Four" ? "Elite Four " : ""}${data.opponentName}`,
    stats: [xp, right, time],
    hero: (g) => standSprite(g, data.partnerPokemonId, data.partnerShiny, 4),
  };
}
