import type { GameState } from "./store";
import { findGymLeader, GYM_LEADERS } from "./gym-leaders";

// The route's regions, inlined: importing route.ts here would pull the Pokédex data into every trophy check's bundle.
const ROUTE_REGIONS = ["Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"] as const;

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  /** Trophy art (webp) — the only visual representation of a trophy. */
  art: string;
  check: (s: GameState) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first_win",
    name: "First Win",
    desc: "Win your first battle.",
    art: "/trophies/Trophy - First Win.webp",
    check: (s) => s.stats.wins >= 1,
  },
  {
    id: "battles_25",
    name: "Veteran",
    desc: "Complete 25 battles.",
    art: "/trophies/Trophy - Veteran.webp",
    check: (s) => s.stats.battles >= 25,
  },
  {
    id: "correct_100",
    name: "Centurion",
    desc: "Answer 100 questions correctly.",
    art: "/trophies/Trophy - Centurion.webp",
    check: (s) => s.stats.correct >= 100,
  },
  {
    id: "streak_5",
    name: "Hot Hand",
    desc: "Reach a 5-answer streak.",
    art: "/trophies/Trophy - Hot Hand.webp",
    check: (s) => s.stats.bestStreak >= 5,
  },
  {
    id: "streak_10",
    name: "Unstoppable",
    desc: "Reach a 10-answer streak.",
    art: "/trophies/Trophy - Unstoppable.webp",
    check: (s) => s.stats.bestStreak >= 10,
  },
  {
    id: "lvl_6",
    name: "Great League",
    desc: "Reach Level 6.",
    art: "/trophies/Trophy - Great League.webp",
    check: (s) => s.peakLevel >= 6,
  },
  {
    id: "lvl_16",
    name: "Ultra League",
    desc: "Reach Level 16.",
    art: "/trophies/Trophy - Ultra League.webp",
    check: (s) => s.peakLevel >= 16,
  },
  {
    id: "lvl_26",
    name: "Master League",
    desc: "Reach Level 26.",
    art: "/trophies/Trophy - Master League.webp",
    check: (s) => s.peakLevel >= 26,
  },
  {
    id: "lvl_51",
    name: "Monarch",
    desc: "Reach Level 51 and become World Champion.",
    art: "/trophies/Trophy - Monarch.webp",
    check: (s) => s.peakLevel >= 51,
  },
  {
    id: "speedrunner",
    name: "Speedrunner",
    desc: "Average under 5 seconds per answer across 20 or more answers.",
    art: "/trophies/Trophy - Speedrunner.webp",
    check: (s) => s.stats.answered >= 20 && s.stats.totalAnswerTime / s.stats.answered < 5000,
  },
  {
    id: "scholar",
    name: "Scholar",
    desc: "Achieve at least 90% accuracy across 50 or more answers.",
    art: "/trophies/Trophy - Scholar.webp",
    check: (s) => s.stats.answered >= 50 && s.stats.correct / s.stats.answered >= 0.9,
  },
  {
    id: "comeback",
    name: "Comeback Kid",
    desc: "Win a battle with 10 HP or less remaining.",
    art: "/trophies/Trophy - Comeback Kid.webp",
    check: (s) => s.flags?.includes("comeback") ?? false,
  },
  {
    id: "pokedex_50",
    name: "Pokémaniac",
    desc: "Capture 50 Pokémon.",
    art: "/trophies/Trophy - Pokemaniac.webp",
    check: (s) => Object.keys(s.pokedex ?? {}).length >= 50,
  },
  {
    id: "pokedex_151",
    name: "Kanto Complete",
    desc: "Capture all 151 Pokémon from Generation I.",
    art: "/trophies/Trophy - Kanto Complete.webp",
    check: (s) => Object.keys(s.pokedex ?? {}).filter((k) => Number(k) <= 151).length >= 151,
  },
  {
    id: "shiny_first",
    name: "Sparkle!",
    desc: "Capture your first Shiny Pokémon.",
    art: "/trophies/Trophy - Sparkle!.webp",
    check: (s) => Object.values(s.pokedex ?? {}).some((e) => e.shinyUnlocked),
  },
  {
    id: "elite_first",
    name: "Elite Slayer",
    desc: "Defeat your first Elite Four member.",
    art: "/trophies/Trophy - Elite Slayer.webp",
    check: (s) => (s.defeatedElites?.length ?? 0) >= 1,
  },
  {
    id: "elite_kanto",
    name: "Indigo Champion",
    desc: "Defeat all four Kanto Elite Four members and Lance.",
    art: "/trophies/Trophy - Indigo Champion.webp",
    check: (s) => (s.defeatedEliteRegions ?? []).includes("Kanto"),
  },
  {
    id: "elite_all",
    name: "Hall of Fame",
    desc: "Defeat every Elite Four member.",
    art: "/trophies/Trophy - Hall of Fame.webp",
    check: (s) => (s.defeatedElites?.length ?? 0) >= 20,
  },
  {
    id: "rising_star",
    name: "Rising Star",
    desc: "Earn your first Gym Badge.",
    art: "/trophies/Trophy - Rising Star.webp",
    check: (s) => (s.gymBadges?.length ?? 0) >= 1,
  },
  {
    id: "type_master",
    name: "Type Master",
    desc: "Defeat a Gym Leader of every type.",
    art: "/trophies/Trophy - Type Master.webp",
    check: (s) => {
      const beatenTypes = new Set(
        (s.gymBadges ?? []).map((id) => findGymLeader(id)?.type).filter(Boolean),
      );
      return beatenTypes.size >= 18;
    },
  },
  {
    id: "hall_of_champions",
    name: "Hall of Champions",
    desc: "Defeat all 41 Gym Leaders.",
    art: "/trophies/Trophy - Hall of Champions.webp",
    check: (s) => (s.gymBadges?.length ?? 0) >= GYM_LEADERS.length,
  },
  // Gym Rematch (Paul 2026-12-02): one Gym Master trophy per region, for every gym at ★★★.
  ...ROUTE_REGIONS.map(
    (region): Achievement => ({
      id: gymMasterId(region),
      name: `${region} Gym Master`,
      desc: `Beat every ${region} Gym Leader in a ★★★ rematch.`,
      art: "/trophies/Trophy - Hall of Champions.webp",
      check: (s) => {
        const gyms = GYM_LEADERS.filter((g) => g.region === region);
        return gyms.length > 0 && gyms.every((g) => (s.rematchStars?.[g.id] ?? 0) >= 3);
      },
    }),
  ),
];

export function gymMasterId(region: string): string {
  return `gym_master_${region.toLowerCase()}`;
}

export function unlockedAchievements(s: GameState): string[] {
  return ACHIEVEMENTS.filter((a) => a.check(s)).map((a) => a.id);
}
