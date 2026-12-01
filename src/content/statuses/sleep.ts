import type { StatusDef } from "./status-def";

export const sleep: StatusDef = {
  id: "sleep",
  emoji: "😴", label: "Asleep", major: true, defaultCures: 2,
  describe: () => "Locks answer buttons for the first 40% of the timer. Lasts 1–2 questions or until it clears.",
};
