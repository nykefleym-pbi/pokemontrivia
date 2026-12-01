import type { StatusDef } from "./status-def";

export const paralysis: StatusDef = {
  id: "paralysis",
  emoji: "⚡", label: "Paralysis", major: true, defaultCures: 3,
  describe: () => "Shortens the question timer and may interrupt your input.",
};
