import { useGameStore } from "@/lib/store";
import { battleFieldIdFor } from "@/lib/battle-field";
import { battleFieldOf } from "@/lib/versus-backdrops";

/** The field a regular battle is fought on: the player's unlocked battlefield, else Morning / Evening by the clock. */
export function useBattleFieldMode(): string {
  const id = useGameStore((s) => s.versusBackdropId);
  const owned = useGameStore((s) => s.ownedBackdropIds);
  return battleFieldOf(id, owned) ?? battleFieldIdFor();
}
