import type { ItemDef } from "./item-def";
import { spriteIconUrl } from "./icon";

export const kasibberry: ItemDef = {
  id: "kasibberry",
  category: "BERRY",
  name: "Kasib Berry",
  iconUrl: spriteIconUrl("kasib-berry"),
  desc: "Lowers the opponent's Defense by 1 stage for 3 questions.",
  cost: 0,
  isBerry: true,
  pvpOnly: true,
  berry: {
    target: "opponent",
    effect: { type: "statStage", stat: "defense", delta: -1, questions: 3 },
  },
};
