import type { StatusDef } from "./status-def";

export const confused: StatusDef = {
  id: "confused",
  emoji: "🌀", label: "Confused", major: false, defaultCures: 2,
  describe: () => "25% chance your correct answer misses in Solo mode.",
};
