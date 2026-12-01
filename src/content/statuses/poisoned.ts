import type { StatusDef } from "./status-def";

export const poisoned: StatusDef = {
  id: "poisoned",
  emoji: "☠️", label: "Poisoned", major: true, defaultCures: 3,
  describe: () => "Takes damage every 2 seconds equal to 2% of max HP (minimum 1).",
};
