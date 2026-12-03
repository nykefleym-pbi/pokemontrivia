import { describe, expect, it } from "vitest";
import { MEMORY_LEVELS, dealBoard, memoryLevelFor, memoryReward, memoryRouteKey, type MemoryLevel } from "./memory-match";

describe("Memory Match", () => {
  it("deals every face exactly twice, Pokémon-only or mixed", () => {
    let sawMixed = false;
    let sawPure = false;
    for (let i = 0; i < 40; i++) {
      for (const level of Object.keys(MEMORY_LEVELS) as MemoryLevel[]) {
        const { cards, mixed } = dealBoard(level, "Kanto");
        expect(cards).toHaveLength(MEMORY_LEVELS[level].pairs * 2);
        const counts = new Map<string, number>();
        for (const c of cards) counts.set(c.face, (counts.get(c.face) ?? 0) + 1);
        expect([...counts.values()].every((n) => n === 2)).toBe(true);
        expect(new Set(cards.map((c) => c.key)).size).toBe(cards.length);
        const trainers = cards.filter((c) => c.trainerUrl).length;
        if (mixed) {
          sawMixed = true;
          expect(trainers).toBeGreaterThan(0);
        } else {
          sawPure = true;
          expect(trainers).toBe(0);
        }
        // Kanto's own Pokémon only
        expect(cards.every((c) => c.trainerUrl || (c.pokemonId! >= 1 && c.pokemonId! <= 151))).toBe(true);
      }
    }
    expect(sawMixed && sawPure).toBe(true);
  });

  it("pays a clear plus seconds left, a little for running out", () => {
    expect(memoryReward("easy", true, 20, 1)).toEqual({ xp: 60, coins: 15 });
    expect(memoryReward("hard", true, 0, 1).xp).toBe(90);
    expect(memoryReward("normal", false, 0, 1)).toEqual({ xp: 10, coins: 0 });
    expect(memoryReward("easy", true, 0, 11).xp).toBe(60); // 40 x 1.5
  });

  it("gives each route its own try and a level that varies between gyms", () => {
    expect(memoryRouteKey({ region: 0, gym: 2, beaten: 3 })).toBe("0-2-0");
    expect(memoryRouteKey({ region: 0, gym: 2, beaten: 0, rematch: 1 })).toBe("0-2-1");
    const levels = new Set([0, 1, 2].map((gym) => memoryLevelFor({ region: 0, gym, beaten: 0 })));
    expect(levels.size).toBe(3);
    // Same route, same level, however far along it you are.
    expect(memoryLevelFor({ region: 1, gym: 4, beaten: 0 })).toBe(memoryLevelFor({ region: 1, gym: 4, beaten: 5 }));
  });
});
