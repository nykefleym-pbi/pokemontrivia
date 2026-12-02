/**
 * The battlefields a player can unlock (Profile 8.3), and the one they get if
 * they never do. Each id's art is public/battle/field/bg-<id>-tall.png (+ pads).
 * Hand-listed because each needs a label a player reads and a stable `id` a
 * saved preference can point at. Adding one is: drop the art in, add a row here.
 */
export interface VersusBackdrop {
  /** Stable key persisted in the save. Never reuse one for different art. */
  id: string;
  /** Shown under the thumbnail in the picker. */
  label: string;
}

export const VERSUS_BACKDROPS: readonly VersusBackdrop[] = [
  { id: "forest", label: "Forest" },
  { id: "blue-dome", label: "Blue Dome" },
  { id: "boulder-gym", label: "Boulder Gym" },
  { id: "charicific-valley", label: "Charicific Valley" },
  { id: "dark-colosseum", label: "Dark Colosseum" },
  { id: "dragons-nest", label: "Dragon's Nest" },
  { id: "dry-valleys", label: "Dry Valleys" },
  { id: "haunted-mansion", label: "Haunted Mansion" },
  { id: "into-the-gym", label: "Into the Gym" },
  { id: "kingdom-arena", label: "Kingdom Arena" },
  { id: "light-vs-dark", label: "Light vs Dark" },
  { id: "mega-evolution", label: "Mega Evolution" },
  { id: "stonehenge", label: "Stonehenge" },
  { id: "regi-ruins", label: "Regi Ruins" },
  { id: "ultra-moon", label: "Ultra Moon" },
  { id: "ultra-sun", label: "Ultra Sun" },
  { id: "ultra-wormhole", label: "Ultra Wormhole" },
  { id: "under-the-sea", label: "Under the Sea" },
];

/** What a player who has never opened the picker battles on, and the one
 *  backdrop that is never for sale. */
export const DEFAULT_VERSUS_BACKDROP_ID = "forest";

/** Price of any backdrop other than the default. Both halves are payable at
 *  once: coins alone would let a player buy the whole set the day a windfall
 *  lands, and battles alone would make them free to anyone patient. */
export const BACKDROP_COIN_COST = 2000;
/** Arena battles that must have been played SINCE THE LAST PURCHASE. The
 *  counter resets on every buy, so the set costs 18 x 5 battles end to end
 *  rather than five battles unlocking everything a big coin balance can reach. */
export const BACKDROP_BATTLE_COST = 5;

const BY_ID = new Map(VERSUS_BACKDROPS.map((b) => [b.id, b]));

/** Whether an id is in the catalogue at all — `versusBackdrop` deliberately
 *  cannot say, since it always resolves to something drawable. */
export function versusBackdropExists(id: string): boolean {
  return BY_ID.has(id) || id === "auto";
}

/** Morning / Evening by the clock (Paul 2026-11-29): the free default battlefield. Every themed one is unlocked. */
export const AUTO_FIELD_ID = "auto";

/** Free forever. Everything else has to be bought. */
export function isBackdropFree(id: string): boolean {
  return id === AUTO_FIELD_ID;
}

/** The themed battlefield to draw (its asset id under /battle/field/), or null for Morning / Evening.
 *  An old save's "forest" that was never bought falls back to Morning / Evening. */
export function battleFieldOf(id: string | null | undefined, owned: readonly string[] | undefined): string | null {
  return id && id !== AUTO_FIELD_ID && BY_ID.has(id) && ownsBackdrop(id, owned) ? id : null;
}

/** The battlefield's own art (scene/themes.js in the plugin), for the picker's thumbnails. */
export function battleFieldSrc(id: string): string {
  return `/battle/field/bg-${id}-tall.png`;
}

/** Owned = free, or previously bought. `owned` is the persisted id list. */
export function ownsBackdrop(id: string, owned: readonly string[] | undefined): boolean {
  return isBackdropFree(id) || (owned ?? []).includes(id);
}

/** The catalogue entry for an id, falling back to the default. Never null: an
 *  id from an older save whose art has since been removed still has to draw
 *  something, and a missing backdrop is more jarring than the wrong one. */
export function versusBackdrop(id?: string | null): VersusBackdrop {
  return (id ? BY_ID.get(id) : undefined) ?? BY_ID.get(DEFAULT_VERSUS_BACKDROP_ID)!;
}
