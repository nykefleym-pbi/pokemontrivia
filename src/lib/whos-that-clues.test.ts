import { describe, expect, it } from "vitest";
import { fiveClues, CLUE_COUNT } from "./whos-that-clues";
import { findPokemon } from "./pokemon-data";
import { makeRound } from "./whos-that";

const clues = (id: number) => fiveClues(findPokemon(id)!);

describe("5 Clues", () => {
  it("builds the five clues Paul specified, in order", () => {
    expect(clues(1)).toEqual([
      "Dual type, mainly Grass",
      "First found in Kanto",
      "A basic Pokémon that evolves",
      "Known as the Seed Pokémon",
      "Mostly green, walks on four legs, lives in grasslands.",
    ]);
    expect(clues(6)[2]).toBe("Has a Mega Evolution · Can Gigantamax · A 2nd evolution");
    expect(clues(172)[2]).toContain("A baby Pokémon");
    expect(clues(37)[2]).toContain("Has a regional variant");
    expect(clues(4)[0]).toBe("Single type: Fire");
  });

  it("never names the Pokémon and always has five", () => {
    for (let id = 1; id <= 1025; id++) {
      const p = findPokemon(id)!;
      const c = fiveClues(p);
      expect(c).toHaveLength(CLUE_COUNT);
      for (const line of c) expect(line.toLowerCase()).not.toContain(` ${p.name.toLowerCase()} `);
    }
  });

  it("is one of Who's That's variations", () => {
    const seen = new Set(Array.from({ length: 400 }, () => makeRound().mode));
    expect(seen.has("6")).toBe(true);
  });
});
