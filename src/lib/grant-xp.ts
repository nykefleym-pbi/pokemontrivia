import { useGameStore } from "@/lib/store";
import { rollLevelUpRewards } from "@/lib/level-rewards";

/** Adds XP and pays any level-up it causes (the same steps Daily and Who's That run inline). */
export function grantXp(xp: number) {
  if (xp <= 0) return;
  const st = useGameStore.getState();
  const prevLevel = st.level;
  st.addXp(xp);
  const newLevel = useGameStore.getState().level;
  if (newLevel <= prevLevel) return;
  const rewards = rollLevelUpRewards(prevLevel, newLevel);
  if (!rewards) return;
  st.mergePendingLevelUp(rewards);
  if (rewards.coins > 0) st.addCoins(rewards.coins);
  for (const it of rewards.items) st.grantItem(it.id, it.qty);
  if (rewards.eggs > 0) st.grantPokeEgg(rewards.eggs, "level");
}
