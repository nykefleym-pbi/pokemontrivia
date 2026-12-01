import type { ItemDef } from "./item-def";
import { spriteIconUrl } from "./icon";

export const liechiberry: ItemDef = {
  id: "liechiberry",
  category: "BERRY",
  name: "Liechi Berry",
  iconUrl: spriteIconUrl("liechi-berry"),
  desc: "Raises Attack by 1 stage for 3 questions.",
  cost: 0,
  isBerry: true,
  pvpOnly: true,
  berry: { target: "self", effect: { type: "statStage", stat: "attack", delta: 1, questions: 3 } },
};
