/**
 * The Home route (Figma 2.3 / 2.4, owner rulings 2026-11-27).
 *
 * Each route leads to the next gym of a region, in the region's own order
 * (Kanto first: Brock, Misty, Lt. Surge…). A region's first gym needs 4 battle
 * stops beaten, each gym after it one more (the 8th needs 11); the count starts
 * again in every region.
 *
 * Paul, 2026-11-28: the first half of the stops (rounded down) are wild Pokémon
 * in the tall grass (base forms of the region, caught after the win); then one
 * Who's That round; then the trainer half (any non-legendary of the region,
 * registered by a Pokédex scan, never caught); then today's Daily Quest; then
 * the gym, open as soon as you reach it. Paul, 2026-12-02: a Pokédle sits between the trainers and the Daily Quest. Lose to the Gym Leader and one trainer
 * battle reopens it. Winning moves the player to the next route straight away.
 */
import { GYM_LEADERS, type GymLeader } from "@/lib/gym-leaders";
import { GENERATIONS } from "@/lib/dex-rewards";
import { ALL_POKEMON } from "@/lib/pokemon-data";
import { ALL_LEGENDARY_MYTHICAL_IDS, isLegendaryOrMythical, isMythical } from "@/lib/legendary-data";
import type { EnemyTrainer } from "@/lib/game-data";

export const ROUTE_REGIONS = ["Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"] as const;

export interface RouteState {
  /** Index into ROUTE_REGIONS. */
  region: number;
  /** Index of the gym within that region. */
  gym: number;
  /** Battle stops (wild and trainer) beaten on this route. */
  beaten: number;
  /** This route's Who's That round is played (caught or fled both count). */
  whos?: boolean;
  /** Lost to this route's Gym Leader: one trainer win reopens the gym. */
  gymLost?: boolean;
  /** This route's Pokédle is finished (solved or not). */
  dle?: boolean;
  /** Pokédle guesses so far (Pokédex ids), so leaving mid-puzzle keeps them. */
  dleGuesses?: number[];
  /** Gym Rematch (Paul 2026-12-02): after a region's last badge its route runs again at ★, ★★, ★★★. */
  rematch?: RematchTier;
  /** Every gym of the region beaten at ★★★: the route has ended (End Credits). */
  mastered?: boolean;
}

export type RematchTier = 1 | 2 | 3;

/** Each rematch level (approved 2026-12-02): the leader's HP, the answer timer, the question
 *  tiers (a normal gym asks "hard"), and the first-clear rewards. ★★★ sends out the fully
 *  evolved ace. Each gym is beaten once per level, so every clear is a first clear. */
export const REMATCH: Record<RematchTier, { hp: number; timerSec: number; tiers: string[]; xpMult: number; coins: number; premiumItem: boolean; evolvedAce: boolean }> = {
  1: { hp: 300, timerSec: 20, tiers: ["hard", "expert"], xpMult: 1.5, coins: 300, premiumItem: false, evolvedAce: false },
  2: { hp: 375, timerSec: 15, tiers: ["expert"], xpMult: 2, coins: 0, premiumItem: true, evolvedAce: false },
  3: { hp: 500, timerSec: 12, tiers: ["expert"], xpMult: 3, coins: 0, premiumItem: false, evolvedAce: true },
};

export const stars = (t: number) => "★".repeat(t);

export const ROUTE_START: RouteState = { region: 0, gym: 0, beaten: 0 };

/** Each gym's town, for "Pewter Gym". */
const GYM_TOWN: Record<string, string> = {
  brock: "Pewter", misty: "Cerulean", "lt-surge": "Vermilion", erika: "Celadon",
  koga: "Fuchsia", sabrina: "Saffron", blaine: "Cinnabar", giovanni: "Viridian",
  falkner: "Violet", bugsy: "Azalea", whitney: "Goldenrod", morty: "Ecruteak",
  chuck: "Cianwood", jasmine: "Olivine", pryce: "Mahogany", clair: "Blackthorn",
  roxanne: "Rustboro", brawly: "Dewford", wattson: "Mauville", flannery: "Lavaridge",
  norman: "Petalburg", winona: "Fortree", "tate-liza": "Mossdeep", wallace: "Sootopolis",
  roark: "Oreburgh", gardenia: "Eterna", maylene: "Veilstone", "crasher-wake": "Pastoria",
  fantina: "Hearthome", byron: "Canalave", candice: "Snowpoint", volkner: "Sunyshore",
  cilan: "Striaton", lenora: "Nacrene", burgh: "Castelia", elesa: "Nimbasa",
  clay: "Driftveil", skyla: "Mistralton", brycen: "Icirrus", drayden: "Opelucid",
  roxie: "Virbank", marlon: "Humilau",
  viola: "Santalune", grant: "Cyllage", korrina: "Shalour", ramos: "Coumarine",
  clemont: "Lumiose", valerie: "Laverre", olympia: "Anistar", wulfric: "Snowbelle",
  ilima: "Hau'oli", lana: "Brooklet Hill", kiawe: "Wela", mallow: "Lush Jungle",
  sophocles: "Hokulani", acerola: "Aether", mina: "Seafolk", hapu: "Poni",
  milo: "Turffield", nessa: "Hulbury", kabu: "Motostoke", bea: "Stow-on-Side",
  opal: "Ballonlea", gordie: "Circhester", piers: "Spikemuth", raihan: "Hammerlocke",
  katy: "Cortondo", brassius: "Artazon", iono: "Levincia", kofu: "Cascarrafa",
  larry: "Medali", ryme: "Montenevera", tulip: "Alfornada", grusha: "Glaseado",
};

export function regionGyms(region: number): GymLeader[] {
  return GYM_LEADERS.filter((g) => g.region === ROUTE_REGIONS[region]);
}

export function routeGym(r: RouteState): GymLeader {
  return regionGyms(r.region)[r.gym] ?? GYM_LEADERS[0];
}

export function gymTown(g: GymLeader): string {
  return `${GYM_TOWN[g.id] ?? g.name} Gym`;
}

/** Battle stops before a region's gym number `gym` (0-based): 4, 5, 6… */
export function stopsForGym(gym: number): number {
  return 4 + gym;
}

/** The wild half comes first; an odd count gives the extra stop to the trainers (Paul, 2026-11-28). */
export function wildStops(gym: number): number {
  return Math.floor(stopsForGym(gym) / 2);
}

export type RouteStep =
  | { kind: "wild" | "trainer"; stop: number | null }
  | { kind: "whos" }
  | { kind: "dle" }
  | { kind: "daily" }
  | { kind: "gym" }
  | { kind: "mastered" };

/** Whether a Who's That round can be played now (one per clock hour). */
export function whosReadyAt(hourKey: number, now: number = Date.now()): boolean {
  return Math.floor(now / 3_600_000) !== hourKey;
}

/** What the route asks for next. `stop` null is a battle that advances nothing but the gym rematch.
 *  Who's That blocks only while a round is ready (Paul 2026-12-01: a step still on its timer is
 *  skipped); once a trainer after it is beaten it is no longer asked for. Today's Daily Quest
 *  already done skips the Daily step the same way. */
export function nextStep(r: RouteState, dailyDone: boolean, whosReady = true): RouteStep {
  if (r.mastered) return { kind: "mastered" };
  const n = stopsForGym(r.gym);
  if (r.beaten < wildStops(r.gym)) return { kind: "wild", stop: r.beaten };
  if (!r.whos && whosReady && r.beaten === wildStops(r.gym)) return { kind: "whos" };
  if (r.beaten < n) return { kind: "trainer", stop: r.beaten };
  if (!r.dle) return { kind: "dle" };
  if (!dailyDone) return { kind: "daily" };
  if (r.gymLost) return { kind: "trainer", stop: null };
  return { kind: "gym" };
}

export function stopsLeft(r: RouteState): number {
  return Math.max(0, stopsForGym(r.gym) - r.beaten);
}

/** "Route 1" … "Route 42", counted across regions. */
export function routeNumber(r: RouteState): number {
  let n = 0;
  for (let i = 0; i < r.region; i++) n += regionGyms(i).length;
  return n + r.gym + 1;
}

/** The route after its gym is won. Each region has its own fixed route (owner
 *  ruling 2026-11-27). After the region's last gym it becomes the Gym Rematch
 *  route (★, then ★★, then ★★★, each from the first gym); after the last ★★★ the
 *  region is mastered and its route ends (Paul 2026-12-02: End Credits). */
export function nextRoute(r: RouteState): RouteState {
  const n = regionGyms(r.region).length;
  if (r.mastered) return r;
  if (r.gym + 1 < n) return { region: r.region, gym: r.gym + 1, beaten: 0, ...(r.rematch ? { rematch: r.rematch } : {}) };
  if (!r.rematch) return { region: r.region, gym: 0, beaten: 0, rematch: 1 };
  if (r.rematch < 3) return { region: r.region, gym: 0, beaten: 0, rematch: (r.rematch + 1) as RematchTier };
  return { region: r.region, gym: r.gym, beaten: 0, rematch: 3, mastered: true };
}

/** A save from before Gym Rematch whose region was finished was looping its gyms
 *  for nothing: it starts the ★ rematch from the first gym instead. */
export function upgradeFinishedRoute(r: RouteState, badges: readonly string[]): RouteState {
  if (r.rematch || r.mastered) return r;
  const gyms = regionGyms(r.region);
  return gyms.length > 0 && gyms.every((g) => badges.includes(g.id)) ? { region: r.region, gym: 0, beaten: 0, rematch: 1 } : r;
}

/** Where a region's route stands: the saved place, or its start. */
export function regionRoute(region: number, current: RouteState, saved: Record<number, Omit<RouteState, "region">>): RouteState {
  if (region === current.region) return current;
  const s = saved[region];
  return { ...(s ?? {}), region, gym: s?.gym ?? 0, beaten: s?.beaten ?? 0 };
}

// ---- Wild Legendaries (Paul 2026-12-02) ------------------------------------------------------
/** A wild battle on a region's route can be one of that region's Legendaries (1%, rising 0.1%
 *  per wild battle without one, to 3%) or Mythicals (0.25%). Box-art ones too, from Route 1.
 *  One you have caught never appears in the wild again; eggs can still hatch any of them. */
export const LEGEND_CHANCE = 0.01;
export const LEGEND_RADAR_STEP = 0.001;
export const LEGEND_CHANCE_MAX = 0.03;
export const MYTHIC_CHANCE = 0.0025;
/** A wild Legendary's HP bar (a regular wild Pokémon scales with your level). */
export const LEGEND_HP = 250;

export function legendChance(radar: number): number {
  return Math.min(LEGEND_CHANCE_MAX, LEGEND_CHANCE + Math.max(0, radar) * LEGEND_RADAR_STEP);
}

/** The Legendary or Mythical this wild battle turns into, or null for an ordinary one. */
export function rollWildLegend(region: number, caught: (id: number) => boolean, radar: number, rand: () => number = Math.random): number | null {
  const g = GENERATIONS.find((x) => x.region === ROUTE_REGIONS[region]) ?? GENERATIONS[0];
  const open = ALL_LEGENDARY_MYTHICAL_IDS.filter((id) => id >= g.from && id <= g.to && !caught(id));
  const myths = open.filter(isMythical);
  const legends = open.filter((id) => !isMythical(id));
  const r = rand();
  const pick = (ids: number[]) => ids[Math.floor(rand() * ids.length)];
  if (myths.length && r < MYTHIC_CHANCE) return pick(myths);
  if (legends.length && r < MYTHIC_CHANCE + legendChance(radar)) return pick(legends);
  return null;
}

const CLASSES: Array<[id: string, label: string]> = [
  ["youngster", "Youngster"], ["lass", "Lass"], ["bug-catcher", "Bug Catcher"], ["hiker", "Hiker"],
  ["camper", "Camper"], ["picnicker", "Picnicker"], ["fisherman", "Fisherman"], ["beauty", "Beauty"],
  ["sailor", "Sailor"], ["super-nerd", "Super Nerd"], ["gentleman", "Gentleman"], ["black-belt", "Black Belt"],
  ["bird-keeper", "Bird Keeper"], ["swimmer-f", "Swimmer"], ["ace-trainer-m", "Ace Trainer"], ["ace-trainer-f", "Ace Trainer"],
];
const NAMES = [
  "Ben", "Ivy", "Tim", "Tom", "Liam", "Ana", "Joey", "Mia", "Sam", "Leo", "Zoe", "Max", "Kai", "Lily",
  "Finn", "Nora", "Eli", "Ruby", "Owen", "Ella", "Ray", "Jade", "Ned", "Rose", "Cody", "Iris", "Gus", "Tess",
];
// Route 1 is the one in the design (2.3 / 2.4).
const ROUTE_ONE = ["Youngster Ben", "Lass Ivy", "Bug Catcher Tim", "Hiker Tom"];

function hash(n: number): number {
  let x = (n + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** The trainer standing on stop `stop` (0-based) of route `r`. Same name every time. */
export function stopTrainer(r: RouteState, stop: number): string {
  const t = stop - wildStops(r.gym); // Route 1's named trainers start with the trainer half
  if (r.region === 0 && r.gym === 0 && t >= 0 && ROUTE_ONE[t]) return ROUTE_ONE[t];
  const seed = routeNumber(r) * 100 + stop;
  const cls = CLASSES[hash(seed) % CLASSES.length][1];
  const name = NAMES[hash(seed * 7 + 3) % NAMES.length];
  return `${cls} ${name}`;
}

/** A random non-legendary Pokémon from the region's own Pokédex. */
export function regionPokemon(region: number, rand: () => number = Math.random) {
  const g = GENERATIONS.find((x) => x.region === ROUTE_REGIONS[region]) ?? GENERATIONS[0];
  const pool = ALL_POKEMON.filter((p) => p.id >= g.from && p.id <= g.to && !isLegendaryOrMythical(p.id));
  return pool[Math.floor(rand() * pool.length)];
}

/** Which kind of battle the route's next fight is: wild until the wild half and its Who's That are done. */
export function battleKind(r: RouteState, whosReady = true): "wild" | "trainer" {
  const s = nextStep(r, true, whosReady);
  return s.kind === "wild" || s.kind === "whos" ? "wild" : "trainer";
}

/** A base form from the region: no pre-evolution, or one first found in a later region
 *  (Pikachu stays wild in Kanto although Pichu is Johto's). Never legendary. */
export function regionWildPokemon(region: number, rand: () => number = Math.random) {
  const g = GENERATIONS.find((x) => x.region === ROUTE_REGIONS[region]) ?? GENERATIONS[0];
  const pool = ALL_POKEMON.filter(
    (p) => p.id >= g.from && p.id <= g.to && !isLegendaryOrMythical(p.id) && (p.evolvesFromId == null || p.evolvesFromId < g.from || p.evolvesFromId > g.to),
  );
  return pool[Math.floor(rand() * pool.length)];
}

/** The opponent for the next battle on the route: the START stop's wild Pokémon or
 *  trainer. While a Who's That or Daily step waits, or after the last stop, a battle
 *  is an extra (`stop` null): wild until the wild half is done, a passing trainer
 *  after it (that one is the gym rematch's trainer win). */
export function routeOpponent(
  r: RouteState,
  shinyChance: number,
  rand: () => number = Math.random,
  whosReady = true,
): { enemy: EnemyTrainer; stop: number | null; kind: "wild" | "trainer" } {
  const step = nextStep(r, true, whosReady);
  const stop = step.kind === "wild" || step.kind === "trainer" ? step.stop : null;
  const kind = battleKind(r, whosReady);
  if (kind === "wild") {
    const p = regionWildPokemon(r.region, rand);
    return { enemy: { name: `Wild ${p.name}`, title: "", pokemon: p, isShiny: rand() < shinyChance, wild: true }, stop, kind };
  }
  const name = stop !== null ? stopTrainer(r, stop) : `${CLASSES[Math.floor(rand() * CLASSES.length)][1]} ${NAMES[Math.floor(rand() * NAMES.length)]}`;
  return { enemy: { name, title: "", pokemon: regionPokemon(r.region, rand), isShiny: rand() < shinyChance }, stop, kind };
}
