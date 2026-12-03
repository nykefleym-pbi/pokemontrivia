/**
 * Who's That's 5 Clues variation (Paul 2026-12-03): the five clues about a Pokémon, easiest last.
 * App-only (never bundled into the whos-that Edge Function, which only needs the name to check).
 */
import { POKEMON_CLUES } from "@/lib/pokemon-clues.generated";
import { GENERATIONS } from "@/lib/dex-rewards";
import { maskSpeciesName } from "@/lib/whos-that";
import type { PokeEntry } from "@/lib/pokemon-data";

export const CLUE_COUNT = 5;

const SHAPE: Record<string, string> = {
  ball: "round, with no arms or legs",
  squiggle: "long and snake-like",
  fish: "fish-like, with fins",
  arms: "has arms but no legs",
  blob: "blob-shaped",
  upright: "stands upright, with a tail",
  legs: "mostly legs",
  quadruped: "walks on four legs",
  wings: "has a pair of wings",
  tentacles: "has tentacles",
  heads: "has more than one head",
  humanoid: "shaped like a person",
  "bug-wings": "insect-like, with wings",
  armor: "covered in armor",
};
const HABITAT: Record<string, string> = {
  cave: "lives in caves",
  forest: "lives in forests",
  grassland: "lives in grasslands",
  mountain: "lives in the mountains",
  "rough-terrain": "lives on rough terrain",
  sea: "lives in the sea",
  urban: "lives near people",
  "waters-edge": "lives by the water",
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The five clues for `mon`, in the order they are revealed. */
export function fiveClues(mon: PokeEntry): string[] {
  const [genus, color, shape, habitat, flags] = POKEMON_CLUES[mon.id] ?? ["", "", "", "", 0];
  const region = GENERATIONS.find((g) => mon.id >= g.from && mon.id <= g.to)?.region ?? "an unknown region";

  const typing = mon.types.length === 1 ? `Single type: ${cap(mon.types[0])}` : `Dual type, mainly ${cap(mon.types[0])}`;

  const facts: string[] = [];
  if (flags & 1) facts.push("Has a Mega Evolution");
  if (flags & 2) facts.push("Can Gigantamax");
  if (flags & 4) facts.push("Has a regional variant");
  if (flags & 8) facts.push("A baby Pokémon");
  facts.push(
    mon.evolutionStage === 2
      ? "A 1st evolution"
      : mon.evolutionStage === 3
        ? "A 2nd evolution"
        : mon.evolvesToIds.length > 0
          ? "A basic Pokémon that evolves"
          : "Doesn't evolve",
  );

  const looks = [color && `Mostly ${color}`, SHAPE[shape], HABITAT[habitat]].filter(Boolean).join(", ");

  return [
    typing,
    `First found in ${region}`,
    facts.join(" · "),
    // A few categories carry the name itself; hide it like every other hint.
    genus ? `Known as the ${maskSpeciesName(genus, mon.name)} Pokémon` : "Its category is a mystery!",
    looks ? `${looks}.` : "Hard to describe!",
  ];
}
