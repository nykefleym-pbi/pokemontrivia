import type { StatusDef } from "./status-def";

export const badlyPoisoned: StatusDef = {
  id: "badly-poisoned",
  emoji: "☠️☠️", label: "Badly Poisoned", major: true, defaultCures: 5,
  describe: () => "Toxic damage that increases over time. Only a cure item can remove it.",
};
