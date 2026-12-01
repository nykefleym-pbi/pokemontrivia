import type { StatusDef } from "./status-def";

export const freeze: StatusDef = {
  id: "freeze",
  emoji: "❄️", label: "Frozen", major: true, defaultCures: 2,
  describe: () => "Skips your current question. Has a 30% chance to thaw each question and always thaws after 2 questions.",
};
