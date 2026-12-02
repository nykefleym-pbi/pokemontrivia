/**
 * Pokédle (Paul 2026-12-02): one guess-the-Pokémon puzzle per route, between the
 * trainer battles and the Daily Quest. Six guesses from all 1,025 Pokémon; each
 * guess shows six clue tiles against the mystery Pokémon, which is a non-legendary
 * from the route's region and the same for everyone on that route.
 */
import { ALL_POKEMON, type PokeEntry, type PokeType } from "@/lib/pokemon-data";
import { POKEMON_SIZE } from "@/lib/pokemon-size.generated";
import { GENERATIONS } from "@/lib/dex-rewards";
import { isLegendaryOrMythical } from "@/lib/legendary-data";
import { levelMultiplier } from "@/lib/rewards";
import { ROUTE_REGIONS, routeNumber, type RouteState } from "@/lib/route";

export const POKEDLE_GUESSES = 6;

/** The mystery Pokémon for a route: fixed per route, so reopening never rerolls it. */
export function pokedleAnswer(r: Pick<RouteState, "region" | "gym">): PokeEntry {
  const g = GENERATIONS.find((x) => x.region === ROUTE_REGIONS[r.region]) ?? GENERATIONS[0];
  const pool = ALL_POKEMON.filter((p) => p.id >= g.from && p.id <= g.to && !isLegendaryOrMythical(p.id));
  // A fixed scramble of the route number, so consecutive routes don't walk the Pokédex in order.
  let x = (routeNumber({ ...r, beaten: 0 }) * 2654435761) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  return pool[x % pool.length];
}

/** hit = same, near = the type is there in the other slot, up/down = the answer is higher/lower. */
export type ClueStatus = "hit" | "near" | "miss" | "up" | "down";
export interface Clue {
  label: string;
  value: string;
  status: ClueStatus;
}

const cmp = (guess: number, answer: number): ClueStatus => (guess === answer ? "hit" : answer > guess ? "up" : "down");
const typeName = (t: PokeType | undefined) => (t ? t[0].toUpperCase() + t.slice(1) : "None");

export function pokemonSize(id: number): { m: number; kg: number } {
  const s = POKEMON_SIZE[id];
  return { m: s ? s[0] / 10 : 0, kg: s ? s[1] / 10 : 0 };
}

/** The six clue tiles for one guess. */
export function compareGuess(guess: PokeEntry, answer: PokeEntry): Clue[] {
  const typeClue = (t: PokeType | undefined, slot: 0 | 1): ClueStatus =>
    t === answer.types[slot] ? "hit" : t && answer.types.includes(t) ? "near" : "miss";
  const g = pokemonSize(guess.id);
  const a = pokemonSize(answer.id);
  return [
    { label: "Type 1", value: typeName(guess.types[0]), status: typeClue(guess.types[0], 0) },
    { label: "Type 2", value: typeName(guess.types[1]), status: typeClue(guess.types[1], 1) },
    { label: "Stage", value: String(guess.evolutionStage), status: cmp(guess.evolutionStage, answer.evolutionStage) },
    { label: "Height", value: `${g.m.toFixed(1)} m`, status: cmp(g.m, a.m) },
    { label: "Weight", value: `${g.kg >= 100 ? Math.round(g.kg) : g.kg.toFixed(1)} kg`, status: cmp(g.kg, a.kg) },
    { label: "No.", value: `#${guess.id}`, status: cmp(guess.id, answer.id) },
  ];
}

/** Base XP by the guess it was solved on (1st to 6th); a miss pays FAIL_XP. */
const SOLVE_XP = [200, 160, 130, 100, 80, 60] as const;
const FAIL_XP = 20;

/** XP scales with level like every other mode; coins are 25% of it and Training Points 10%. */
export function pokedleReward(solvedOn: number | null, level: number): { xp: number; coins: number; tp: number } {
  const base = solvedOn ? SOLVE_XP[Math.min(SOLVE_XP.length, Math.max(1, solvedOn)) - 1] : FAIL_XP;
  const xp = Math.round(base * levelMultiplier(level));
  return solvedOn ? { xp, coins: Math.round(xp * 0.25), tp: Math.round(xp * 0.1) } : { xp, coins: 0, tp: 0 };
}

/** The shareable grid: one emoji per tile, never the answer. */
export function pokedleShareText(route: string, rows: Clue[][], solved: boolean): string {
  const e: Record<ClueStatus, string> = { hit: "🟩", near: "🟨", miss: "⬛", up: "⬆️", down: "⬇️" };
  return [`Pokédle · ${route} · ${solved ? rows.length : "X"}/${POKEDLE_GUESSES}`, ...rows.map((r) => r.map((c) => e[c.status]).join(""))].join("\n");
}
