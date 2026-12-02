import { describe, expect, it } from "vitest";
import { compareGuess, pokedleAnswer, pokedleReward, pokedleShareText } from "./pokedle";
import { ALL_POKEMON } from "./pokemon-data";
import { isLegendaryOrMythical } from "./legendary-data";
import { POKEMON_SIZE } from "./pokemon-size.generated";

const mon = (id: number) => ALL_POKEMON.find((p) => p.id === id)!;

describe("pokedleAnswer", () => {
  it("is a non-legendary from the route's region, fixed per route", () => {
    for (let gym = 0; gym < 8; gym++) {
      const a = pokedleAnswer({ region: 0, gym });
      expect(a.id).toBeGreaterThanOrEqual(1);
      expect(a.id).toBeLessThanOrEqual(151);
      expect(isLegendaryOrMythical(a.id)).toBe(false);
      expect(pokedleAnswer({ region: 0, gym }).id).toBe(a.id);
    }
    const j = pokedleAnswer({ region: 1, gym: 0 }).id;
    expect(j >= 152 && j <= 251).toBe(true);
  });
});

describe("compareGuess", () => {
  it("marks an exact guess all green", () => {
    expect(compareGuess(mon(25), mon(25)).every((c) => c.status === "hit")).toBe(true);
  });

  it("gives type hit / near / miss and the arrows", () => {
    // Charmander (fire, stage 1, 0.6 m, 8.5 kg) against Charizard (fire/flying, stage 3, 1.7 m, 90.5 kg)
    const c = compareGuess(mon(4), mon(6));
    expect(c.map((x) => x.status)).toEqual(["hit", "miss", "up", "up", "up", "up"]);
    // Pidgey (normal/flying) against Charizard: flying is Charizard's 2nd type, in slot 2 too
    expect(compareGuess(mon(16), mon(6))[1].status).toBe("hit");
    // Zubat (poison/flying) vs Bulbasaur (grass/poison): poison sits in the other slot
    expect(compareGuess(mon(41), mon(1))[0].status).toBe("near");
    // Charizard against Charmander: the answer is lower on every number
    expect(compareGuess(mon(6), mon(4)).slice(2).map((x) => x.status)).toEqual(["down", "down", "down", "down"]);
  });
});

describe("pokedleReward", () => {
  it("pays more for fewer guesses and a little for a miss", () => {
    expect(pokedleReward(1, 1)).toEqual({ xp: 200, coins: 50, tp: 20 });
    expect(pokedleReward(6, 1).xp).toBe(60);
    expect(pokedleReward(null, 1)).toEqual({ xp: 20, coins: 0, tp: 0 });
    expect(pokedleReward(3, 11).xp).toBe(195); // 130 x 1.5
  });
});

describe("data", () => {
  it("has a height and weight for every Pokémon", () => {
    expect(ALL_POKEMON.filter((p) => !POKEMON_SIZE[p.id]).map((p) => p.id)).toEqual([]);
  });

  it("shares a grid without the answer", () => {
    const t = pokedleShareText("Route 3", [compareGuess(mon(4), mon(6))], false);
    expect(t).toContain("X/6");
    expect(t).not.toContain("Charizard");
  });
});
