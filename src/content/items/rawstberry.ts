import type { ItemDef } from "./item-def";
import { spriteIconUrl } from "./icon";

export const rawstberry: ItemDef = {
  id: "rawstberry",
  category: "BERRY",
  name: "Rawst Berry",
  iconUrl: spriteIconUrl("rawst-berry"),
  desc: "Cures Burn and removes its damage and Attack penalties.",
  cost: 0,
  isBerry: true,
  pvpOnly: true,
  berry: { target: "self", effect: { type: "cureStatus", status: "burn" } },
};
