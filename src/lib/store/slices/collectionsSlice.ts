import type { GameState } from "@/lib/store/types";
import type { StoreSlice } from "@/lib/store/slice";
import { SEEN_TO_CATCH } from "@/lib/pokedex";

export const createCollectionsSlice: StoreSlice<
  Pick<
    GameState,
    | "pokedex"
    | "defeatedElites"
    | "defeatedEliteRegions"
    | "abilityCodex"
    | "recordPokedexCapture"
    | "recordPokedexSeen"
    | "markEliteDefeated"
    | "registerAbilityTriggered"
  >
> = (set, get) => ({
  pokedex: {},
  defeatedElites: [],
  defeatedEliteRegions: [],
  abilityCodex: [],

  recordPokedexCapture: (pokemonId, isShiny) => {
    const s = get();
    const existing = s.pokedex[pokemonId];
    set({
      pokedex: {
        ...s.pokedex,
        [pokemonId]: {
          pokemonId,
          firstSeenAt: existing?.firstSeenAt ?? Date.now(),
          shinyUnlocked: (existing?.shinyUnlocked ?? false) || isShiny,
          defeatCount: (existing?.defeatCount ?? 0) + 1,
          caught: true,
        },
      },
    });
  },

  recordPokedexSeen: (pokemonId) => {
    const s = get();
    const existing = s.pokedex[pokemonId];
    // A caught one is never touched (never downgraded). A seen-only one counts the
    // meeting (this fires once per battle) and becomes caught on the SEEN_TO_CATCH-th;
    // `firstSeenAt` never moves.
    if (existing && existing.caught !== false) return;
    if (existing) {
      const seenCount = (existing.seenCount ?? 1) + 1;
      set({
        pokedex: {
          ...s.pokedex,
          [pokemonId]: seenCount >= SEEN_TO_CATCH ? { ...existing, seenCount, caught: true } : { ...existing, seenCount },
        },
      });
      return;
    }
    set({
      pokedex: {
        ...s.pokedex,
        [pokemonId]: {
          pokemonId,
          firstSeenAt: Date.now(),
          shinyUnlocked: false,
          defeatCount: 0,
          caught: false,
          seenCount: 1,
        },
      },
    });
  },

  markEliteDefeated: (memberId, region, regionDone) => {
    const s = get();
    const elites = s.defeatedElites.includes(memberId)
      ? s.defeatedElites
      : [...s.defeatedElites, memberId];
    const regions =
      regionDone && !s.defeatedEliteRegions.includes(region)
        ? [...s.defeatedEliteRegions, region]
        : s.defeatedEliteRegions;
    set({ defeatedElites: elites, defeatedEliteRegions: regions });
  },

  registerAbilityTriggered: (abilityId) => {
    const s = get();
    if (s.abilityCodex.includes(abilityId)) return;
    set({ abilityCodex: [...s.abilityCodex, abilityId] });
  },
});
