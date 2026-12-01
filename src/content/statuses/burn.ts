import type { StatusDef } from "./status-def";

export const burn: StatusDef = {
  id: "burn",
  emoji: "🔥", label: "Burn", major: true, defaultCures: 3,
  describe: () => "Reduces correct-answer damage by 15%. In PvP, also lowers Attack by 1 stage.",
};
